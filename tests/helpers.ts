import { Database } from "bun:sqlite";
import { runMigrations } from "../src/db/schema";

/**
 * Creates a fresh in-memory SQLite database with the full schema applied.
 * Use this in tests to get an isolated, clean database for each test.
 */
export function createTestDb(): Database {
  const db = new Database(":memory:");
  db.run("PRAGMA foreign_keys = ON");
  runMigrations(db);
  return db;
}

/**
 * Creates a test project in the database and returns its ID.
 */
export function seedProject(
  db: Database,
  overrides: Partial<{
    id: string;
    name: string;
    path: string;
    created_at: string;
  }> = {}
): string {
  const id = overrides.id ?? Math.random().toString(16).slice(2, 10);
  const now = new Date().toISOString();
  db.run(
    "INSERT INTO projects (id, name, path, created_at) VALUES (?, ?, ?, ?)",
    [
      id,
      overrides.name ?? `test-project-${id}`,
      overrides.path ?? `/tmp/test-project-${id}`,
      overrides.created_at ?? now,
    ]
  );
  return id;
}

/**
 * Inserts a minimal issue directly into the DB for test setup.
 * Returns the generated ID. Bypasses service layer for isolation.
 */
export function seedIssue(
  db: Database,
  overrides: Partial<{
    id: string;
    parent_id: string | null;
    project_id: string | null;
    title: string;
    description: string;
    status: string;
    priority: string;
    type: string;
    assignee: string | null;
    created_at: string;
    updated_at: string;
    closed_at: string | null;
  }> = {}
): string {
  const now = new Date().toISOString();
  const id = overrides.id ?? Math.random().toString(16).slice(2, 10);
  db.run(
    `INSERT INTO issues (id, parent_id, project_id, title, description, status, priority, type, assignee, created_at, updated_at, closed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      overrides.parent_id ?? null,
      overrides.project_id ?? null,
      overrides.title ?? `Test Issue ${id}`,
      overrides.description ?? "",
      overrides.status ?? "open",
      overrides.priority ?? "medium",
      overrides.type ?? "task",
      overrides.assignee ?? null,
      overrides.created_at ?? now,
      overrides.updated_at ?? now,
      overrides.closed_at ?? null,
    ]
  );
  return id;
}
