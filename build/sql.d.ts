/**
 * Statement classification used to decide which tool may run a statement
 * and whether it needs human approval.
 *
 * This is a guard, not a full SQL parser. The `query` tool additionally runs
 * inside a READ ONLY transaction, so MySQL itself rejects writes that slip past.
 */
export type SqlKind = "read" | "dml" | "ddl" | "other";
export interface SqlClassification {
    kind: SqlKind;
    /** Leading keyword in upper case, e.g. "SELECT", "UPDATE". */
    keyword: string;
    /** Set when the statement must be rejected regardless of tool. */
    rejectReason?: string;
}
export declare function classifySql(sql: string): SqlClassification;
//# sourceMappingURL=sql.d.ts.map