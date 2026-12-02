import { appendFile } from "node:fs/promises";
import { safetyConfig } from "./config.js";
/**
 * Log every mutation attempt. Writes to stderr (stdout is the MCP transport)
 * and, if AUDIT_LOG_FILE is set, appends a JSON line to that file.
 */
export async function audit(record) {
    const line = JSON.stringify({ ts: new Date().toISOString(), ...record });
    process.stderr.write(`[mysql-mate audit] ${line}\n`);
    if (safetyConfig.auditLogFile) {
        await appendFile(safetyConfig.auditLogFile, line + "\n").catch((err) => {
            process.stderr.write(`[mysql-mate audit] failed to write ${safetyConfig.auditLogFile}: ${err}\n`);
        });
    }
}
//# sourceMappingURL=audit.js.map