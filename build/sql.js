/**
 * Statement classification used to decide which tool may run a statement
 * and whether it needs human approval.
 *
 * This is a guard, not a full SQL parser. The `query` tool additionally runs
 * inside a READ ONLY transaction, so MySQL itself rejects writes that slip past.
 */
const READ_KEYWORDS = new Set(["SELECT", "SHOW", "DESCRIBE", "DESC", "EXPLAIN", "WITH", "TABLE", "VALUES"]);
const DML_KEYWORDS = new Set(["INSERT", "UPDATE", "DELETE", "REPLACE"]);
const DDL_KEYWORDS = new Set(["CREATE", "ALTER", "DROP", "TRUNCATE", "RENAME", "GRANT", "REVOKE"]);
/**
 * Replace comments and string/identifier literals with spaces so keyword and
 * semicolon checks only see real SQL tokens. Returns null when the statement
 * contains a MySQL executable comment (`/*! ... *\/`), which MySQL runs as code.
 */
function stripCommentsAndLiterals(sql) {
    let out = "";
    let i = 0;
    while (i < sql.length) {
        const c = sql[i];
        const next = sql[i + 1];
        // Block comment
        if (c === "/" && next === "*") {
            if (sql[i + 2] === "!" || sql[i + 2] === "+")
                return null;
            const end = sql.indexOf("*/", i + 2);
            i = end === -1 ? sql.length : end + 2;
            out += " ";
            continue;
        }
        // Line comments: "-- " (MySQL requires whitespace after --) and "#"
        if ((c === "-" && next === "-" && /\s/.test(sql[i + 2] ?? " ")) || c === "#") {
            const end = sql.indexOf("\n", i);
            i = end === -1 ? sql.length : end + 1;
            out += " ";
            continue;
        }
        // Quoted strings / identifiers
        if (c === "'" || c === '"' || c === "`") {
            const quote = c;
            i++;
            while (i < sql.length) {
                if (sql[i] === "\\" && quote !== "`") {
                    i += 2;
                    continue;
                }
                if (sql[i] === quote) {
                    if (sql[i + 1] === quote) {
                        i += 2; // doubled quote escape
                        continue;
                    }
                    break;
                }
                i++;
            }
            i++;
            out += " x ";
            continue;
        }
        out += c;
        i++;
    }
    return out;
}
export function classifySql(sql) {
    const cleaned = stripCommentsAndLiterals(sql);
    if (cleaned === null) {
        return { kind: "other", keyword: "", rejectReason: "Executable comments (/*! ... */) are not allowed." };
    }
    // Allow one trailing semicolon, reject anything after it.
    const body = cleaned.trim().replace(/;\s*$/, "");
    if (body.includes(";")) {
        return { kind: "other", keyword: "", rejectReason: "Only one statement per call is allowed." };
    }
    const tokens = body.toUpperCase().match(/[A-Z_]+/g) ?? [];
    const keyword = tokens[0] ?? "";
    if (!keyword) {
        return { kind: "other", keyword: "", rejectReason: "Empty statement." };
    }
    if (READ_KEYWORDS.has(keyword)) {
        // WITH ... UPDATE/DELETE and EXPLAIN [ANALYZE] <dml> are writes in disguise.
        // Ignore "FOR UPDATE" (row locking) and the REPLACE() string function.
        if (keyword === "WITH" || keyword === "EXPLAIN" || keyword === "DESC" || keyword === "DESCRIBE") {
            const m = body.match(/\b(INSERT|DELETE)\b|(?<!\bFOR\s+)\bUPDATE\b|\bREPLACE\b(?!\s*\()/i);
            if (m)
                return { kind: "dml", keyword: m[0].toUpperCase() };
        }
        // SELECT ... INTO OUTFILE/DUMPFILE writes to the server's filesystem.
        if (/\bINTO\s+(OUTFILE|DUMPFILE)\b/i.test(body)) {
            return { kind: "other", keyword, rejectReason: "SELECT ... INTO OUTFILE/DUMPFILE is not allowed." };
        }
        return { kind: "read", keyword };
    }
    if (DML_KEYWORDS.has(keyword))
        return { kind: "dml", keyword };
    if (DDL_KEYWORDS.has(keyword))
        return { kind: "ddl", keyword };
    // SET, CALL, LOAD, LOCK, HANDLER, DO, PREPARE, etc.
    return {
        kind: "other",
        keyword,
        rejectReason: `${keyword} statements are not supported by this server.`,
    };
}
//# sourceMappingURL=sql.js.map