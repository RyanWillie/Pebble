import { describe, test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { runMigrations } from "../src/db/schema";

describe("runMigrations", () => {
  test("creates all tables on fresh database", () => {
    const db = new Database(":memory:");
    db.run("PRAGMA foreign_keys = ON");

    runMigrations(db);

    // Verify all tables exist
    const tables = db
      .query("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as { name: string }[];
    const tableNames = tables.map((t) => t.name);

    expect(tableNames).toContain("issues");
    expect(tableNames).toContain("dependencies");
    expect(tableNames).toContain("labels");
    expect(tableNames).toContain("events");
    expect(tableNames).toContain("metadata");
    expect(tableNames).toContain("projects");
  });

  test("creates FTS virtual table", () => {
    const db = new Database(":memory:");
    runMigrations(db);

    const tables = db
      .query("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'issues_fts%'")
      .all() as { name: string }[];
    expect(tables.length).toBeGreaterThan(0);
  });

  test("creates indexes", () => {
    const db = new Database(":memory:");
    runMigrations(db);

    const indexes = db
      .query("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'")
      .all() as { name: string }[];
    const indexNames = indexes.map((i) => i.name);

    expect(indexNames).toContain("idx_issues_status");
    expect(indexNames).toContain("idx_issues_parent");
    expect(indexNames).toContain("idx_issues_assignee");
    expect(indexNames).toContain("idx_deps_source");
    expect(indexNames).toContain("idx_deps_target");
    expect(indexNames).toContain("idx_labels_label");
    expect(indexNames).toContain("idx_events_issue");
  });

  test("creates triggers for FTS sync", () => {
    const db = new Database(":memory:");
    runMigrations(db);

    const triggers = db
      .query("SELECT name FROM sqlite_master WHERE type='trigger'")
      .all() as { name: string }[];
    const triggerNames = triggers.map((t) => t.name);

    expect(triggerNames).toContain("issues_ai");
    expect(triggerNames).toContain("issues_ad");
    expect(triggerNames).toContain("issues_au");
  });

  test("sets schema version in metadata", () => {
    const db = new Database(":memory:");
    runMigrations(db);

    const row = db.query("SELECT value FROM metadata WHERE key = 'schema_version'").get() as {
      value: string;
    };
    expect(row.value).toBe("2");
  });

  test("is idempotent (running twice does not error)", () => {
    const db = new Database(":memory:");
    runMigrations(db);
    // Running again should not throw
    expect(() => runMigrations(db)).not.toThrow();
  });

  test("skips already-applied migrations", () => {
    const db = new Database(":memory:");
    runMigrations(db);

    // Insert a row to verify table isn't recreated
    db.run(
      "INSERT INTO issues (id, title, status, priority, type, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ["test1234", "Persistent", "open", "medium", "task", new Date().toISOString(), new Date().toISOString()]
    );

    runMigrations(db);

    const row = db.query("SELECT * FROM issues WHERE id = 'test1234'").get();
    expect(row).not.toBeNull();
  });
});
