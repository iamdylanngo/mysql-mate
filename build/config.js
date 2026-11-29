export const dbConfig = {
    host: process.env.DB_HOST ?? "localhost",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME ?? "mydb",
    connectionLimit: Number(process.env.DB_POOL_LIMIT ?? 10),
};
function envBool(name, fallback) {
    const v = process.env[name]?.trim().toLowerCase();
    if (v === undefined || v === "" || v.startsWith("${"))
        return fallback; // unset or unfilled mcpb placeholder
    return v === "true" || v === "1" || v === "yes";
}
const approvalEnv = process.env.MUTATION_APPROVAL?.trim().toLowerCase();
export const safetyConfig = {
    readOnly: envBool("READ_ONLY", false),
    allowDdl: envBool("ALLOW_DDL", false),
    mutationApproval: approvalEnv === "client" ? "client" : "elicit",
    auditLogFile: process.env.AUDIT_LOG_FILE && !process.env.AUDIT_LOG_FILE.startsWith("${")
        ? process.env.AUDIT_LOG_FILE
        : undefined,
};
//# sourceMappingURL=config.js.map