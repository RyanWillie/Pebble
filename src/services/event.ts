import type { Database } from "bun:sqlite";
import type { Event } from "../models/event";

export function recordEvent(
  db: Database,
  issueId: string,
  field: string,
  oldValue: string | null,
  newValue: string | null
): void {
  db.run(
    "INSERT INTO events (issue_id, field, old_value, new_value, timestamp) VALUES (?, ?, ?, ?, ?)",
    [issueId, field, oldValue, newValue, new Date().toISOString()]
  );
}

export function getEvents(db: Database, issueId: string, limit = 20): Event[] {
  return db
    .query("SELECT * FROM events WHERE issue_id = ? ORDER BY timestamp DESC LIMIT ?")
    .all(issueId, limit) as Event[];
}
