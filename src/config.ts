export interface DbConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit: number;
}

export const dbConfig: DbConfig = {
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "mydb",
  connectionLimit: Number(process.env.DB_POOL_LIMIT ?? 10),
};

function envBool(name: string, fallback: boolean): boolean {
  const v = process.env[name]?.trim().toLowerCase();
  if (v === undefined || v === "" || v.startsWith("${")) return fallback; // unset or unfilled mcpb placeholder
  return v === "true" || v === "1" || v === "yes";
}

export type MutationApproval = "elicit" | "client";

export interface SafetyConfig {
  /** When true the `mutate` tool is not registered at all. */
  readOnly: boolean;
  /** Allow CREATE/ALTER/DROP/TRUNCATE/RENAME/GRANT/REVOKE through `mutate`. */
  allowDdl: boolean;
  /**
   * "elicit" (default): every mutation asks the user through MCP elicitation and is
   * blocked if the client can't ask. "client": rely only on the client's tool prompt.
   */
  mutationApproval: MutationApproval;
  /** Optional file path; audit records are always written to stderr too. */
  auditLogFile: string | undefined;
}

const approvalEnv = process.env.MUTATION_APPROVAL?.trim().toLowerCase();

export const safetyConfig: SafetyConfig = {
  readOnly: envBool("READ_ONLY", false),
  allowDdl: envBool("ALLOW_DDL", false),
  mutationApproval: approvalEnv === "client" ? "client" : "elicit",
  auditLogFile:
    process.env.AUDIT_LOG_FILE && !process.env.AUDIT_LOG_FILE.startsWith("${")
      ? process.env.AUDIT_LOG_FILE
      : undefined,
};
