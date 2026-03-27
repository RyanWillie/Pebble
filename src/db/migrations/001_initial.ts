import type { Database } from "bun:sqlite";

export const version = 1;

export function up(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS metadata (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS issues (
      id          TEXT PRIMARY KEY,
      parent_id   TEXT,
      title       TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status      TEXT NOT NULL DEFAULT 'open',
      priority    TEXT NOT NULL DEFAULT 'medium',
      type        TEXT NOT NULL DEFAULT 'task',
      assignee    TEXT,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL,
      closed_at   TEXT,
      FOREIGN KEY (parent_id) REFERENCES issues(id) ON DELETE SET NULL
    )
  `);

  db.run("CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status)");
  db.run("CREATE INDEX IF NOT EXISTS idx_issues_parent ON issues(parent_id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_issues_assignee ON issues(assignee)");

  db.run(`
    CREATE TABLE IF NOT EXISTS dependencies (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id   TEXT NOT NULL,
      target_id   TEXT NOT NULL,
      kind        TEXT NOT NULL DEFAULT 'blocks',
      created_at  TEXT NOT NULL,
      FOREIGN KEY (source_id) REFERENCES issues(id) ON DELETE CASCADE,
      FOREIGN KEY (target_id) REFERENCES issues(id) ON DELETE CASCADE,
      UNIQUE(source_id, target_id, kind)
    )
  `);

  db.run("CREATE INDEX IF NOT EXISTS idx_deps_source ON dependencies(source_id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_deps_target ON dependencies(target_id)");

  db.run(`
    CREATE TABLE IF NOT EXISTS labels (
      issue_id   TEXT NOT NULL,
      label      TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (issue_id, label),
      FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE
    )
  `);

  db.run("CREATE INDEX IF NOT EXISTS idx_labels_label ON labels(label)");

  db.run(`
    CREATE TABLE IF NOT EXISTS events (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id  TEXT NOT NULL,
      field     TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      timestamp TEXT NOT NULL,
      FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE
    )
  `);

  db.run("CREATE INDEX IF NOT EXISTS idx_events_issue ON events(issue_id)");

  db.run(`
    CREATE VIRTUAL TABLE IF NOT EXISTS issues_fts USING fts5(
      id, title, description,
      content=issues,
      content_rowid=rowid
    )
  `);

  // Triggers to keep FTS index in sync with issues table
  db.run(`
    CREATE TRIGGER IF NOT EXISTS issues_ai AFTER INSERT ON issues BEGIN
      INSERT INTO issues_fts(rowid, id, title, description)
      VALUES (NEW.rowid, NEW.id, NEW.title, NEW.description);
    END
  `);

  db.run(`
    CREATE TRIGGER IF NOT EXISTS issues_ad AFTER DELETE ON issues BEGIN
      INSERT INTO issues_fts(issues_fts, rowid, id, title, description)
      VALUES ('delete', OLD.rowid, OLD.id, OLD.title, OLD.description);
    END
  `);

  db.run(`
    CREATE TRIGGER IF NOT EXISTS issues_au AFTER UPDATE ON issues BEGIN
      INSERT INTO issues_fts(issues_fts, rowid, id, title, description)
      VALUES ('delete', OLD.rowid, OLD.id, OLD.title, OLD.description);
      INSERT INTO issues_fts(rowid, id, title, description)
      VALUES (NEW.rowid, NEW.id, NEW.title, NEW.description);
    END
  `);
}
