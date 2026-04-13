import type { Database } from "bun:sqlite";

export const version = 2;

export function up(db: Database): void {
  // Create projects table
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      path       TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    )
  `);

  db.run("CREATE INDEX IF NOT EXISTS idx_projects_path ON projects(path)");
  db.run("CREATE INDEX IF NOT EXISTS idx_projects_name ON projects(name)");

  // Add project_id column to issues (nullable for backward compat with imported data)
  // SQLite doesn't support IF NOT EXISTS for ALTER TABLE, so check first
  const cols = db.query("PRAGMA table_info(issues)").all() as { name: string }[];
  const hasProjectId = cols.some((c) => c.name === "project_id");

  if (!hasProjectId) {
    db.run(`ALTER TABLE issues ADD COLUMN project_id TEXT REFERENCES projects(id)`);
    db.run("CREATE INDEX IF NOT EXISTS idx_issues_project ON issues(project_id)");
  }
}
