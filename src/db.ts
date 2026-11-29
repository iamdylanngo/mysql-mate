import mysql, { ResultSetHeader, RowDataPacket, ExecuteValues, Pool, PoolOptions } from "mysql2/promise";
import { dbConfig } from "./config.js";

var pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    const options: PoolOptions = {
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

export async function query<T extends RowDataPacket[]>(
  sql: string,
  params: ExecuteValues): Promise<T> {
  const [rows] = await getPool().query<T>(sql, params);
  return rows;
}

/**
 * Run a statement inside a READ ONLY transaction so MySQL rejects any write
 * to a regular table, even if the statement classifier was fooled.
 */
export async function readOnlyQuery<T extends RowDataPacket[]>(
  sql: string,
  params: ExecuteValues
): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.query("START TRANSACTION READ ONLY");
    const [rows] = await conn.query<T>(sql, params);
    await conn.query("COMMIT");
    return rows;
  } catch (err) {
    await conn.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function execute(
  sql: string,
  params: ExecuteValues
): Promise<ResultSetHeader> {
  const [result] = await getPool().execute<ResultSetHeader>(sql, params);
  return result;
}

/**
 * Best-effort estimate of rows an UPDATE/DELETE would touch, via EXPLAIN.
 * EXPLAIN never executes the statement. Returns undefined if unavailable.
 */
export async function estimateAffectedRows(
  sql: string,
  params: ExecuteValues
): Promise<number | undefined> {
  try {
    const rows = await query<RowDataPacket[]>(`EXPLAIN ${sql}`, params);
    const total = rows.reduce((sum, r) => sum + (Number(r.rows) || 0), 0);
    return Number.isFinite(total) ? total : undefined;
  } catch {
    return undefined;
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
