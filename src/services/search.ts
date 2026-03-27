import type { Database } from "bun:sqlite";
import type { Issue } from "../models/issue";

export function searchIssues(db: Database, query: string, limit = 20): Issue[] {
  // Sanitize input for FTS5: wrap each token in double quotes to treat as literals.
  // This prevents special FTS5 syntax (AND, OR, NOT, NEAR, *, etc.) from being
  // interpreted as operators and causing SQLite parse errors.
  const sanitized = query
    .replace(/"/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => `"${token}"`)
    .join(" ");

  if (!sanitized) return [];

  // Join on id column (stored in FTS5 index) rather than implicit rowid
  // for robustness. The id column is populated by the sync triggers.
  return db
    .query(
      `SELECT i.* FROM issues i
       INNER JOIN issues_fts fts ON i.id = fts.id
       WHERE issues_fts MATCH ?
       ORDER BY rank
       LIMIT ?`
    )
    .all(sanitized, limit) as Issue[];
}
