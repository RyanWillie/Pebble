import type { Database } from "bun:sqlite";
import { up as migration001, version as v1 } from "./migrations/001_initial";
import { up as migration002, version as v2 } from "./migrations/002_projects";

interface Migration {
  version: number;
  up: (db: Database) => void;
}

const migrations: Migration[] = [
  { version: v1, up: migration001 },
  { version: v2, up: migration002 },
];

function getCurrentVersion(db: Database): number {
  try {
    const row = db.query("SELECT value FROM metadata WHERE key = 'schema_version'").get() as
      | { value: string }
      | null;
    return row ? parseInt(row.value, 10) : 0;
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("no such table")) return 0;
    throw e;
  }
}

export function runMigrations(db: Database): void {
  const current = getCurrentVersion(db);

  for (const migration of migrations) {
    if (migration.version > current) {
      // Wrap each migration in a transaction for atomicity.
      // If any statement fails, the entire migration is rolled back,
      // preventing partial schema application.
      db.transaction(() => {
        migration.up(db);
        db.run("INSERT OR REPLACE INTO metadata (key, value) VALUES (?, ?)", [
          "schema_version",
          String(migration.version),
        ]);
      })();
    }
  }
}
