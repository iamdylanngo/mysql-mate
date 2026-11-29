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
export declare function audit(record: AuditRecord): Promise<void>;
//# sourceMappingURL=audit.d.ts.map