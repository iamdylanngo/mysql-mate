import { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import { estimateAffectedRows, execute, query, readOnlyQuery } from "./db.js";
import { z } from "zod/v4";
import { ExecuteValues, RowDataPacket } from "mysql2/promise";
import { classifySql, SqlClassification } from "./sql.js";
import { safetyConfig } from "./config.js";
import { audit } from "./audit.js";

/** How long to wait for the user to answer an approval prompt. */
const APPROVAL_TIMEOUT_MS = 5 * 60 * 1000;

const READ_ONLY_ANNOTATIONS = {
     readOnlyHint: true,
     destructiveHint: false,
     idempotentHint: true,
     openWorldHint: false,
};

function textResult(text: string, isError = false) {
     return { content: [{ type: "text" as const, text }], ...(isError ? { isError: true } : {}) };
}

type ApprovalResult = { approved: true } | { approved: false; outcome: "declined" | "cancelled" | "blocked"; reason: string };

/**
 * Ask the human, through the MCP client, to approve one mutation.
 * Fails closed: no elicitation support, a timeout or any error means "not approved".
 */
async function requestApproval(
     server: McpServer,
     cls: SqlClassification,
     sql: string,
     params: unknown[]
): Promise<ApprovalResult> {
     if (safetyConfig.mutationApproval === "client") {
          return { approved: true };
     }

     const caps = server.server.getClientCapabilities();
     if (!caps?.elicitation) {
          return {
               approved: false,
               outcome: "blocked",
               reason:
                    "Blocked: this MCP client cannot show an approval prompt (no elicitation support), " +
                    "and every mutation requires human approval. Set MUTATION_APPROVAL=client to rely on the client's own tool prompt instead.",
          };
     }

     const estimate =
          cls.keyword === "UPDATE" || cls.keyword === "DELETE"
               ? await estimateAffectedRows(sql, params as ExecuteValues)
               : undefined;

     const lines = [
          `The AI wants to run ${/^[AEIOU]/.test(cls.keyword) ? "an" : "a"} ${cls.keyword} statement${cls.kind === "ddl" ? " (schema change)" : ""}:`,
          "",
          sql.trim(),
     ];
     if (params.length) lines.push("", `Params: ${JSON.stringify(params)}`);
     if (estimate !== undefined) lines.push("", `Estimated rows affected: ~${estimate}`);
     lines.push("", "Tick the box and accept to run it. Anything else cancels it.");

     try {
          const res = await server.server.elicitInput(
               {
                    message: lines.join("\n"),
                    requestedSchema: {
                         type: "object",
                         properties: {
                              approve: {
                                   type: "boolean",
                                   title: "Approve this database change",
                                   description: "Run this statement against the database.",
                                   default: false,
                              },
                         },
                         required: ["approve"],
                    },
               },
               { timeout: APPROVAL_TIMEOUT_MS }
          );
          if (res.action === "accept" && res.content?.approve === true) {
               return { approved: true };
          }
          if (res.action === "accept") {
               return { approved: false, outcome: "declined", reason: "Not run: the user accepted without ticking approve." };
          }
          return {
               approved: false,
               outcome: res.action === "decline" ? "declined" : "cancelled",
               reason: `Not run: the user ${res.action === "decline" ? "declined" : "cancelled"} the change.`,
          };
     } catch (err) {
          return {
               approved: false,
               outcome: "cancelled",
               reason: `Not run: approval prompt failed or timed out (${err instanceof Error ? err.message : String(err)}).`,
          };
     }
}

export function registerTools(server: McpServer) {

     server.registerTool(
          "select_mysql_version",
          {
               description: "MySQL version.",
               annotations: READ_ONLY_ANNOTATIONS,
          },
          async () => {
               const rows = await query<RowDataPacket[]>("SELECT VERSION() AS version", "");
               return textResult(JSON.stringify(rows, null, 2));
          }
     );

     server.registerTool(
          "list_tables",
          {
               description: "Listing all table, that connected to the database.",
               annotations: READ_ONLY_ANNOTATIONS,
          },
          async () => {
               var rows = await query<RowDataPacket[]>("SHOW TABLES;", "");
               return textResult(JSON.stringify(rows, null, 2));
          }
     )

     server.registerTool(
          "describe_table",
          {
               description: "Show columns, types, and constraints for a table.",
               inputSchema: z.object({ tableName: z.string() }),
               annotations: READ_ONLY_ANNOTATIONS,
          },
          async ({ tableName }) => {
               var rows = await query<RowDataPacket[]>("DESCRIBE ??", [tableName]);
               return textResult(JSON.stringify(rows, null, 2));
          }
     )

     server.registerTool(
          "query",
          {
               description:
                    "Run a read-only statement (SELECT, SHOW, DESCRIBE, EXPLAIN, WITH ... SELECT) with optional params (? placeholders). " +
                    "Runs inside a READ ONLY transaction; writes are rejected. Use 'mutate' for changes.",
               inputSchema: z.object({ sql: z.string(), params: z.array(z.unknown()).optional() }),
               annotations: READ_ONLY_ANNOTATIONS,
          },
          async ({ sql, params }) => {
               const cls = classifySql(sql);
               if (cls.rejectReason) return textResult(cls.rejectReason, true);
               if (cls.kind !== "read") {
                    return textResult(
                         `'query' only runs read-only statements; got ${cls.keyword}. Use the 'mutate' tool, which asks the user for approval.`,
                         true
                    );
               }
               const rows = await readOnlyQuery<RowDataPacket[]>(sql, (params ?? []) as ExecuteValues);
               return textResult(JSON.stringify(rows, null, 2));
          }
     );

     if (safetyConfig.readOnly) {
          process.stderr.write("[mysql-mcp] READ_ONLY=true: the 'mutate' tool is disabled.\n");
          return;
     }

     server.registerTool(
          "mutate",
          {
               description:
                    "Run an INSERT, UPDATE, DELETE or REPLACE statement with optional params (? placeholders)" +
                    (safetyConfig.allowDdl ? ", or a schema change (CREATE/ALTER/DROP/TRUNCATE/RENAME/GRANT/REVOKE)" : "") +
                    ". Every call asks the user for approval before it runs.",
               inputSchema: z.object({ sql: z.string(), params: z.array(z.unknown()).optional() }),
               annotations: {
                    readOnlyHint: false,
                    destructiveHint: true,
                    idempotentHint: false,
                    openWorldHint: false,
               },
          },
          async ({ sql, params }) => {
               const p = params ?? [];
               const cls = classifySql(sql);
               const base = { tool: "mutate", kind: cls.kind, sql, params: p };

               if (cls.rejectReason) {
                    await audit({ ...base, outcome: "blocked", detail: cls.rejectReason });
                    return textResult(cls.rejectReason, true);
               }
               if (cls.kind === "read") {
                    return textResult("Use the 'query' tool for read-only statements.", true);
               }
               if (cls.kind === "ddl" && !safetyConfig.allowDdl) {
                    const reason = `${cls.keyword} is a schema change and is disabled (set ALLOW_DDL=true to enable).`;
                    await audit({ ...base, outcome: "blocked", detail: reason });
                    return textResult(reason, true);
               }

               const approval = await requestApproval(server, cls, sql, p);
               if (!approval.approved) {
                    await audit({ ...base, outcome: approval.outcome, detail: approval.reason });
                    return textResult(approval.reason, true);
               }

               try {
                    const result = await execute(sql, p as ExecuteValues);
                    await audit({ ...base, outcome: "executed", affectedRows: result.affectedRows });
                    return textResult(JSON.stringify(result, null, 2));
               } catch (err) {
                    const msg = err instanceof Error ? err.message : String(err);
                    await audit({ ...base, outcome: "error", detail: msg });
                    return textResult(`Error: ${msg}`, true);
               }
          }
     );

}
