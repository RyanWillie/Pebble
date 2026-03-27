import type { Database } from "bun:sqlite";

export function generateId(title: string): string {
  const data = `${Date.now()}-${title}-${crypto.getRandomValues(new Uint8Array(4)).join("")}`;
  const hash = new Bun.CryptoHasher("sha256").update(data).digest("hex");
  return hash.slice(0, 8);
}

export function resolveId(db: Database, prefix: string): string {
  const rows = db.query("SELECT id FROM issues WHERE id LIKE ? || '%'").all(prefix) as {
    id: string;
  }[];

  if (rows.length === 0) {
    throw new Error(`No issue found matching '${prefix}'.`);
  }
  if (rows.length > 1) {
    throw new Error(`Ambiguous ID '${prefix}'. Matches: ${rows.map((r) => r.id).join(", ")}`);
  }
  return rows[0].id;
}
