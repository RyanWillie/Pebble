import { Database } from "bun:sqlite";
import { existsSync, mkdirSync } from "fs";
import { join, resolve } from "path";

const PEBBLE_DIR = ".pebble";
const DB_FILE = "pebble.db";

export function findPebbleDir(from?: string): string | null {
  let dir = resolve(from ?? process.cwd());
  while (true) {
    const candidate = join(dir, PEBBLE_DIR);
    if (existsSync(candidate)) return candidate;
    const parent = resolve(dir, "..");
    if (parent === dir) return null;
    dir = parent;
  }
}

export function initPebbleDir(at?: string): string {
  const dir = join(resolve(at ?? process.cwd()), PEBBLE_DIR);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function openDb(pebbleDir: string): Database {
  const dbPath = join(pebbleDir, DB_FILE);
  const db = new Database(dbPath);
  try {
    db.run("PRAGMA journal_mode = WAL");
    db.run("PRAGMA foreign_keys = ON");
  } catch (e) {
    db.close();
    throw e;
  }
  return db;
}

export function getDb(dir?: string): Database {
  const pebbleDir = findPebbleDir(dir);
  if (!pebbleDir) {
    throw new Error("Not a pebble project (no .pebble directory found). Run 'pb init' first.");
  }
  return openDb(pebbleDir);
}
