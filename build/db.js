import mysql from "mysql2/promise";
import { dbConfig } from "./config.js";
var pool = null;
export function getPool() {
    if (!pool) {
        const options = {
            host: dbConfig.host,
            port: dbConfig.port,
            user: dbConfig.user,
            password: dbConfig.password,
            database: dbConfig.database,
            connectionLimit: dbConfig.connectionLimit,
            waitForConnections: true,
            queueLimit: 0,
            // Explicit: never allow stacked statements ("SELECT 1; DROP TABLE x").
            multipleStatements: false,
        };
        pool = mysql.createPool(options);
    }
    return pool;
}
export async function query(sql, params) {
    const [rows] = await getPool().query(sql, params);
    return rows;
}
/**
 * Run a statement inside a READ ONLY transaction so MySQL rejects any write
 * to a regular table, even if the statement classifier was fooled.
 */
export async function readOnlyQuery(sql, params) {
    const conn = await getPool().getConnection();
    try {
        await conn.query("START TRANSACTION READ ONLY");
        const [rows] = await conn.query(sql, params);
        await conn.query("COMMIT");
        return rows;
    }
    catch (err) {
        await conn.query("ROLLBACK").catch(() => { });
        throw err;
    }
    finally {
        conn.release();
    }
}
export async function execute(sql, params) {
    const [result] = await getPool().execute(sql, params);
    return result;
}
/**
 * Best-effort estimate of rows an UPDATE/DELETE would touch, via EXPLAIN.
 * EXPLAIN never executes the statement. Returns undefined if unavailable.
 */
export async function estimateAffectedRows(sql, params) {
    try {
        const rows = await query(`EXPLAIN ${sql}`, params);
        const total = rows.reduce((sum, r) => sum + (Number(r.rows) || 0), 0);
        return Number.isFinite(total) ? total : undefined;
    }
    catch {
        return undefined;
    }
}
export async function closePool() {
    if (pool) {
        await pool.end();
        pool = null;
    }
}
//# sourceMappingURL=db.js.map