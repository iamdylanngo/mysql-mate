export interface DbConfig {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
    connectionLimit: number;
}
export declare const dbConfig: DbConfig;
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
export declare const safetyConfig: SafetyConfig;
//# sourceMappingURL=config.d.ts.map