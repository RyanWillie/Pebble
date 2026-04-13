import type { Database } from "bun:sqlite";
import type { Dependency } from "../models/dependency";
import type { DependencyKind } from "../models/enums";
import { resolveId } from "./id";
import { recordEvent } from "./event";

export function getDependencies(db: Database, issueId: string): Dependency[] {
  return db
    .query("SELECT * FROM dependencies WHERE source_id = ? OR target_id = ? ORDER BY created_at")
    .all(issueId, issueId) as Dependency[];
}

export function addDependency(
  db: Database,
  sourcePrefix: string,
  targetPrefix: string,
  kind: DependencyKind = "blocks",
  projectId?: string | null
): Dependency {
  const sourceId = resolveId(db, sourcePrefix, projectId);
  const targetId = resolveId(db, targetPrefix, projectId);

  if (sourceId === targetId) {
    throw new Error("Cannot create a dependency from an issue to itself.");
  }

  // Cycle detection for 'blocks' dependencies
  if (kind === "blocks" && hasCycle(db, sourceId, targetId)) {
    throw new Error("Adding this dependency would create a cycle.");
  }

  const now = new Date().toISOString();
  const result = db.run(
    "INSERT OR IGNORE INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
    [sourceId, targetId, kind, now]
  );

  if (result.changes === 0) {
    throw new Error(`Dependency already exists: ${sourceId} → ${targetId} (${kind})`);
  }

  recordEvent(db, sourceId, "dep_added", null, `${kind} ${targetId}`);

  return db
    .query("SELECT * FROM dependencies WHERE source_id = ? AND target_id = ? AND kind = ?")
    .get(sourceId, targetId, kind) as Dependency;
}

export function removeDependency(
  db: Database,
  sourcePrefix: string,
  targetPrefix: string,
  kind?: DependencyKind,
  projectId?: string | null
): void {
  const sourceId = resolveId(db, sourcePrefix, projectId);
  const targetId = resolveId(db, targetPrefix, projectId);

  let result;
  if (kind) {
    result = db.run(
      "DELETE FROM dependencies WHERE source_id = ? AND target_id = ? AND kind = ?",
      [sourceId, targetId, kind]
    );
  } else {
    result = db.run("DELETE FROM dependencies WHERE source_id = ? AND target_id = ?", [
      sourceId,
      targetId,
    ]);
  }

  if (result.changes === 0) {
    throw new Error("No matching dependency found.");
  }

  recordEvent(db, sourceId, "dep_removed", `${kind ?? "any"} ${targetId}`, null);
}

/**
 * BFS cycle detection: check if adding source→target (blocks) would create a cycle.
 * A cycle exists if we can reach source by following blocks edges from target.
 */
function hasCycle(db: Database, sourceId: string, targetId: string): boolean {
  const visited = new Set<string>();
  const queue = [targetId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === sourceId) return true;
    if (visited.has(current)) continue;
    visited.add(current);

    const deps = db
      .query("SELECT target_id FROM dependencies WHERE source_id = ? AND kind = 'blocks'")
      .all(current) as { target_id: string }[];

    for (const dep of deps) {
      queue.push(dep.target_id);
    }
  }

  return false;
}
