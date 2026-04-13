import { Database } from "bun:sqlite";
import { existsSync, mkdirSync } from "fs";
import { join, resolve, dirname, basename } from "path";
import { homedir } from "os";
import { runMigrations } from "./schema";

const GLOBAL_PEBBLE_DIR = join(homedir(), ".pebble");
const DB_FILE = "pebble.db";

// Legacy per-project directory name (for migration/import)
const LEGACY_PEBBLE_DIR = ".pebble";

/**
 * Get the global pebble directory (~/.pebble), creating it if needed.
 */
export function getGlobalPebbleDir(): string {
  if (!existsSync(GLOBAL_PEBBLE_DIR)) {
    mkdirSync(GLOBAL_PEBBLE_DIR, { recursive: true });
  }
  return GLOBAL_PEBBLE_DIR;
}

/**
 * Open a SQLite database at the given path with standard pragmas.
 */
export function openDb(dbDir: string): Database {
  const dbPath = join(dbDir, DB_FILE);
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

/**
 * Get the global database, auto-creating and migrating as needed.
 */
export function getDb(): Database {
  const dir = getGlobalPebbleDir();
  const db = openDb(dir);
  runMigrations(db);
  return db;
}

/**
 * Detect the canonical project path from the current directory using git.
 * Handles worktrees by resolving to the common git directory.
 * Falls back to walking up for a registered project directory.
 */
export function detectProjectPath(cwd?: string): string | null {
  const dir = resolve(cwd ?? process.cwd());

  // Try git-based detection (handles worktrees)
  try {
    const result = Bun.spawnSync(["git", "rev-parse", "--git-common-dir"], {
      cwd: dir,
      stderr: "pipe",
    });
    if (result.exitCode === 0) {
      const gitCommonDir = result.stdout.toString().trim();
      const resolved = resolve(dir, gitCommonDir);
      // The common dir is always the .git directory; parent is the project root
      return dirname(resolved);
    }
  } catch {
    // git not available or not a git repo
  }

  // Fallback: use cwd itself (for non-git projects)
  return dir;
}

/**
 * Look up a project in the database by its canonical path.
 */
export function lookupProjectByPath(db: Database, projectPath: string): { id: string; name: string; path: string } | null {
  return db.query("SELECT id, name, path FROM projects WHERE path = ?").get(projectPath) as { id: string; name: string; path: string } | null;
}

/**
 * Look up a project by name or ID prefix.
 */
export function lookupProject(db: Database, nameOrId: string): { id: string; name: string; path: string } | null {
  // Try exact name match first
  const byName = db.query("SELECT id, name, path FROM projects WHERE name = ?").get(nameOrId) as { id: string; name: string; path: string } | null;
  if (byName) return byName;

  // Try ID prefix match
  const rows = db.query("SELECT id, name, path FROM projects WHERE id LIKE ? || '%'").all(nameOrId) as { id: string; name: string; path: string }[];
  if (rows.length === 1) return rows[0];
  if (rows.length > 1) throw new Error(`Ambiguous project '${nameOrId}'. Matches: ${rows.map(r => `${r.name} (${r.id})`).join(", ")}`);

  return null;
}

/**
 * Resolve the current project ID based on CLI options.
 * Returns null if --global is set (no project filtering).
 * Throws if project can't be detected and --global is not set.
 */
export function resolveProjectId(db: Database, opts: { global?: boolean; project?: string }): string | null {
  if (opts.global) return null;

  if (opts.project) {
    const project = lookupProject(db, opts.project);
    if (!project) {
      throw new Error(`Project '${opts.project}' not found. Run 'pb projects' to see registered projects.`);
    }
    return project.id;
  }

  // Auto-detect from cwd
  const projectPath = detectProjectPath();
  if (!projectPath) {
    throw new Error("Could not detect project. Use --global or --project <name>, or run 'pb init' in a git repository.");
  }

  const project = lookupProjectByPath(db, projectPath);
  if (!project) {
    throw new Error(`Project not registered. Run 'pb init' first, or use --global to see all issues.`);
  }

  return project.id;
}

/**
 * Find a legacy .pebble directory by walking up from the given path.
 * Used for importing existing per-project databases.
 */
export function findLegacyPebbleDir(from?: string): string | null {
  let dir = resolve(from ?? process.cwd());
  while (true) {
    const candidate = join(dir, LEGACY_PEBBLE_DIR);
    if (existsSync(candidate)) return candidate;
    const parent = resolve(dir, "..");
    if (parent === dir) return null;
    dir = parent;
  }
}
