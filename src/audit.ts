import { appendFile } from "node:fs/promises";
import { safetyConfig } from "./config.js";

export type AuditOutcome = "executed" | "declined" | "cancelled" | "blocked" | "error";

export interface AuditRecord {
  tool: string;
  kind: string;
  sql: string;
  params: unknown[];
  outcome: AuditOutcome;
  detail?: string;
  affectedRows?: number;
}

/**
 * Log every mutation attempt. Writes to stderr (stdout is the MCP transport)
 * and, if AUDIT_LOG_FILE is set, appends a JSON line to that file.
 */
export async function audit(record: AuditRecord): Promise<void> {
  const line = JSON.stringify({ ts: new Date().toISOString(), ...record });
  process.stderr.write(`[mysql-mate audit] ${line}\n`);
  if (safetyConfig.auditLogFile) {
    await appendFile(safetyConfig.auditLogFile, line + "\n").catch((err) => {
      process.stderr.write(`[mysql-mate audit] failed to write ${safetyConfig.auditLogFile}: ${err}\n`);
    });
  }
}
