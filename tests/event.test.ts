import { describe, test, expect, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { createTestDb, seedIssue } from "./helpers";
import { getEvents, recordEvent } from "../src/services/event";
import { createIssue, updateIssue } from "../src/services/issue";

let db: Database;

beforeEach(() => {
  db = createTestDb();
});

// ─── getEvents ──────────────────────────────────────────────

describe("getEvents", () => {
  test("returns events for an issue", () => {
    const issue = createIssue(db, { title: "Event test" });
    const events = getEvents(db, issue.id);
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events.some((e) => e.field === "created")).toBe(true);
  });

  test("returns events in descending timestamp order", () => {
    const issue = createIssue(db, { title: "Order test" });
    updateIssue(db, issue.id, { title: "Updated once" });
    updateIssue(db, issue.id, { priority: "high" });

    const events = getEvents(db, issue.id);
    for (let i = 0; i < events.length - 1; i++) {
      expect(events[i].timestamp >= events[i + 1].timestamp).toBe(true);
    }
  });

  test("respects limit parameter", () => {
    const issue = createIssue(db, { title: "Limit test" });
    updateIssue(db, issue.id, { title: "Changed title" });
    updateIssue(db, issue.id, { priority: "high" });
    updateIssue(db, issue.id, { assignee: "alice" });

    const events = getEvents(db, issue.id, 2);
    expect(events).toHaveLength(2);
  });

  test("returns empty array for issue with no events", () => {
    const id = seedIssue(db);
    const events = getEvents(db, id);
    expect(events).toEqual([]);
  });

  test("returns empty array for nonexistent issue ID", () => {
    const events = getEvents(db, "nonexistent");
    expect(events).toEqual([]);
  });
});

// ─── recordEvent ────────────────────────────────────────────

describe("recordEvent", () => {
  test("records an event with all fields", () => {
    const id = seedIssue(db);
    recordEvent(db, id, "status", "open", "in_progress");

    const events = getEvents(db, id);
    expect(events).toHaveLength(1);
    expect(events[0].issue_id).toBe(id);
    expect(events[0].field).toBe("status");
    expect(events[0].old_value).toBe("open");
    expect(events[0].new_value).toBe("in_progress");
  });

  test("records events with null old/new values", () => {
    const id = seedIssue(db);
    recordEvent(db, id, "created", null, null);

    const events = getEvents(db, id);
    expect(events).toHaveLength(1);
    expect(events[0].old_value).toBeNull();
    expect(events[0].new_value).toBeNull();
  });

  test("event timestamps are valid ISO strings", () => {
    const id = seedIssue(db);
    recordEvent(db, id, "status", "open", "closed");

    const events = getEvents(db, id);
    expect(events).toHaveLength(1);
    const parsed = new Date(events[0].timestamp);
    expect(parsed.toISOString()).toBe(events[0].timestamp);
  });
});
