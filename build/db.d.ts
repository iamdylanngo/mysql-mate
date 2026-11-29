import { ResultSetHeader, RowDataPacket, ExecuteValues, Pool } from "mysql2/promise";
export declare function getPool(): Pool;
export declare function query<T extends RowDataPacket[]>(sql: string, params: ExecuteValues): Promise<T>;
/**
 * Run a statement inside a READ ONLY transaction so MySQL rejects any write
 * to a regular table, even if the statement classifier was fooled.
 */
export declare function readOnlyQuery<T extends RowDataPacket[]>(sql: string, params: ExecuteValues): Promise<T>;
export declare function execute(sql: string, params: ExecuteValues): Promise<ResultSetHeader>;
/**
 * Best-effort estimate of rows an UPDATE/DELETE would touch, via EXPLAIN.
 * EXPLAIN never executes the statement. Returns undefined if unavailable.
 */
export declare function estimateAffectedRows(sql: string, params: ExecuteValues): Promise<number | undefined>;
export declare function closePool(): Promise<void>;
//# sourceMappingURL=db.d.ts.map