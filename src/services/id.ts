import type { Database } from "bun:sqlite";

export function generateId(title: string): string {
  const data = `${Date.now()}-${title}-${crypto.getRandomValues(new Uint8Array(4)).join("")}`;
  const hash = new Bun.CryptoHasher("sha256").update(data).digest("hex");
  return hash.slice(0, 8);
}

/**
 * Resolve an issue ID prefix to a full ID.
 * When projectId is provided, only matches within that project.
 * When projectId is null (global mode), matches across all projects.
 */
export function resolveId(db: Database, prefix: string, projectId?: string | null): string {
  let rows: { id: string }[];

  if (projectId !== undefined && projectId !== null) {
    rows = db
      .query("SELECT id FROM issues WHERE id LIKE ? || '%' AND project_id = ?")
      .all(prefix, projectId) as { id: string }[];
  } else {
    rows = db
      .query("SELECT id FROM issues WHERE id LIKE ? || '%'")
      .all(prefix) as { id: string }[];
  }

  if (rows.length === 0) {
    throw new Error(`No issue found matching '${prefix}'.`);
  }
  if (rows.length > 1) {
    throw new Error(`Ambiguous ID '${prefix}'. Matches: ${rows.map((r) => r.id).join(", ")}`);
  }
  return rows[0].id;
}
