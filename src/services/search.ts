import type { Database } from "bun:sqlite";
import type { Issue } from "../models/issue";

export function searchIssues(db: Database, query: string, limit = 20, projectId?: string | null): Issue[] {
  // Sanitize input for FTS5: wrap each token in double quotes to treat as literals.
  const sanitized = query
    .replace(/"/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => `"${token}"`)
    .join(" ");

  if (!sanitized) return [];

  if (projectId !== undefined && projectId !== null) {
    return db
      .query(
        `SELECT i.* FROM issues i
         INNER JOIN issues_fts fts ON i.id = fts.id
         WHERE issues_fts MATCH ?
         AND i.project_id = ?
         ORDER BY rank
         LIMIT ?`
      )
      .all(sanitized, projectId, limit) as Issue[];
  }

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
