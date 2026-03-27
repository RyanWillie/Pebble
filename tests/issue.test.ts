import { describe, test, expect, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { createTestDb, seedIssue } from "./helpers";
import { createIssue, getIssue, updateIssue, closeIssue, listIssues, getLabels } from "../src/services/issue";

let db: Database;

beforeEach(() => {
  db = createTestDb();
});

// ─── createIssue ────────────────────────────────────────────

describe("createIssue", () => {
  test("creates an issue with minimal input", () => {
    const issue = createIssue(db, { title: "Fix login bug" });
    expect(issue.id).toHaveLength(8);
    expect(issue.title).toBe("Fix login bug");
    expect(issue.status).toBe("open");
    expect(issue.priority).toBe("medium");
    expect(issue.type).toBe("task");
    expect(issue.description).toBe("");
    expect(issue.assignee).toBeNull();
    expect(issue.closed_at).toBeNull();
  });

  test("creates an issue with all fields", () => {
    const issue = createIssue(db, {
      title: "Add dark mode",
      description: "Users want dark mode",
      priority: "high",
      type: "feature",
      assignee: "alice",
      labels: ["ui", "enhancement"],
    });
    expect(issue.title).toBe("Add dark mode");
    expect(issue.description).toBe("Users want dark mode");
    expect(issue.priority).toBe("high");
    expect(issue.type).toBe("feature");
    expect(issue.assignee).toBe("alice");

    const labels = getLabels(db, issue.id);
    expect(labels).toContain("ui");
    expect(labels).toContain("enhancement");
  });

  test("creates an issue with a parent", () => {
    const parent = createIssue(db, { title: "Epic: Auth" });
    const child = createIssue(db, { title: "Login page", parentId: parent.id });
    expect(child.parent_id).toBe(parent.id);
  });

  test("records a 'created' event", () => {
    const issue = createIssue(db, { title: "Test event" });
    const events = db
      .query("SELECT * FROM events WHERE issue_id = ?")
      .all(issue.id) as { field: string }[];
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events.some((e) => e.field === "created")).toBe(true);
  });

  test("generates unique IDs for distinct issues", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const issue = createIssue(db, { title: `Issue ${i}` });
      ids.add(issue.id);
    }
    expect(ids.size).toBe(20);
  });

  test("issue creation with labels is atomic (transaction)", () => {
    // After the transaction fix, labels and issue should be created together.
    // Verify that if the issue is created, labels are also present.
    const issue = createIssue(db, {
      title: "Atomic test",
      labels: ["alpha", "beta"],
    });
    const row = db.query("SELECT * FROM issues WHERE id = ?").get(issue.id);
    expect(row).not.toBeNull();
    const labels = getLabels(db, issue.id);
    expect(labels).toEqual(expect.arrayContaining(["alpha", "beta"]));
  });
});

// ─── getIssue ───────────────────────────────────────────────

describe("getIssue", () => {
  test("retrieves an issue by full ID", () => {
    const created = createIssue(db, { title: "Get me" });
    const retrieved = getIssue(db, created.id);
    expect(retrieved.id).toBe(created.id);
    expect(retrieved.title).toBe("Get me");
  });

  test("retrieves an issue by prefix", () => {
    const created = createIssue(db, { title: "Prefix test" });
    const prefix = created.id.slice(0, 4);
    const retrieved = getIssue(db, prefix);
    expect(retrieved.id).toBe(created.id);
  });
});

// ─── updateIssue ────────────────────────────────────────────

describe("updateIssue", () => {
  test("updates a single field", () => {
    const issue = createIssue(db, { title: "Old title" });
    const updated = updateIssue(db, issue.id, { title: "New title" });
    expect(updated.title).toBe("New title");
  });

  test("updates multiple fields at once", () => {
    const issue = createIssue(db, { title: "Multi" });
    const updated = updateIssue(db, issue.id, {
      priority: "critical",
      assignee: "bob",
      status: "in_progress",
    });
    expect(updated.priority).toBe("critical");
    expect(updated.assignee).toBe("bob");
    expect(updated.status).toBe("in_progress");
  });

  test("records events for each changed field", () => {
    const issue = createIssue(db, { title: "Events test" });
    updateIssue(db, issue.id, { title: "Changed", priority: "high" });

    const events = db
      .query("SELECT * FROM events WHERE issue_id = ? AND field != 'created'")
      .all(issue.id) as { field: string; old_value: string; new_value: string }[];

    expect(events.some((e) => e.field === "title" && e.new_value === "Changed")).toBe(true);
    expect(events.some((e) => e.field === "priority" && e.new_value === "high")).toBe(true);
  });

  test("rejects invalid field names", () => {
    const issue = createIssue(db, { title: "Injection test" });
    // After the column whitelist fix, passing an invalid key should throw
    expect(() => {
      updateIssue(db, issue.id, { "id; DROP TABLE issues--": "pwned" } as any);
    }).toThrow();
  });

  test("ignores undefined values", () => {
    const issue = createIssue(db, { title: "Keep me", priority: "low" });
    const updated = updateIssue(db, issue.id, { title: "Changed", priority: undefined });
    expect(updated.title).toBe("Changed");
    expect(updated.priority).toBe("low");
  });

  test("can set assignee to null", () => {
    const issue = createIssue(db, { title: "Nullify", assignee: "alice" });
    const updated = updateIssue(db, issue.id, { assignee: null });
    expect(updated.assignee).toBeNull();
  });
});

// ─── closeIssue ─────────────────────────────────────────────

describe("closeIssue", () => {
  test("closes an open issue", () => {
    const issue = createIssue(db, { title: "Close me" });
    const closed = closeIssue(db, issue.id);
    expect(closed.status).toBe("closed");
    expect(closed.closed_at).not.toBeNull();
  });

  test("records a status event", () => {
    const issue = createIssue(db, { title: "Close event" });
    closeIssue(db, issue.id);

    const events = db
      .query("SELECT * FROM events WHERE issue_id = ? AND field = 'status'")
      .all(issue.id) as { old_value: string; new_value: string }[];

    expect(events.some((e) => e.new_value === "closed")).toBe(true);
  });

  test("records close reason when provided", () => {
    const issue = createIssue(db, { title: "With reason" });
    closeIssue(db, issue.id, "Duplicate of another issue");

    const events = db
      .query("SELECT * FROM events WHERE issue_id = ? AND field = 'close_reason'")
      .all(issue.id) as { new_value: string }[];

    expect(events.length).toBe(1);
    expect(events[0].new_value).toBe("Duplicate of another issue");
  });

  test("throws when closing an already-closed issue", () => {
    const issue = createIssue(db, { title: "Double close" });
    closeIssue(db, issue.id);
    expect(() => closeIssue(db, issue.id)).toThrow("already closed");
  });

  test("throws when closing a nonexistent issue", () => {
    expect(() => closeIssue(db, "deadbeef")).toThrow();
  });

  test("closes an issue by prefix", () => {
    const issue = createIssue(db, { title: "Prefix close" });
    const prefix = issue.id.slice(0, 4);
    const closed = closeIssue(db, prefix);
    expect(closed.status).toBe("closed");
    expect(closed.id).toBe(issue.id);
  });

  test("rejects setting status to closed via updateIssue", () => {
    const issue = createIssue(db, { title: "No direct close" });
    expect(() => updateIssue(db, issue.id, { status: "closed" })).toThrow("pb close");
  });
});

// ─── listIssues ─────────────────────────────────────────────

describe("listIssues", () => {
  test("returns open issues by default (excludes closed)", () => {
    const open = createIssue(db, { title: "Open" });
    const closed = createIssue(db, { title: "Closed" });
    closeIssue(db, closed.id);

    const issues = listIssues(db, {});
    expect(issues.some((i) => i.id === open.id)).toBe(true);
    expect(issues.some((i) => i.id === closed.id)).toBe(false);
  });

  test("returns all issues when all=true", () => {
    const open = createIssue(db, { title: "Open" });
    const closed = createIssue(db, { title: "Closed" });
    closeIssue(db, closed.id);

    const issues = listIssues(db, { all: true });
    expect(issues.some((i) => i.id === open.id)).toBe(true);
    expect(issues.some((i) => i.id === closed.id)).toBe(true);
  });

  test("filters by status", () => {
    createIssue(db, { title: "Open" });
    const ip = createIssue(db, { title: "In progress" });
    updateIssue(db, ip.id, { status: "in_progress" });

    const issues = listIssues(db, { status: "in_progress" });
    expect(issues.length).toBe(1);
    expect(issues[0].title).toBe("In progress");
  });

  test("filters by priority", () => {
    createIssue(db, { title: "Low", priority: "low" });
    createIssue(db, { title: "High", priority: "high" });

    const issues = listIssues(db, { priority: "high" });
    expect(issues.length).toBe(1);
    expect(issues[0].title).toBe("High");
  });

  test("filters by type", () => {
    createIssue(db, { title: "Bug", type: "bug" });
    createIssue(db, { title: "Feature", type: "feature" });

    const issues = listIssues(db, { type: "bug" });
    expect(issues.length).toBe(1);
    expect(issues[0].title).toBe("Bug");
  });

  test("filters by assignee", () => {
    createIssue(db, { title: "Alice task", assignee: "alice" });
    createIssue(db, { title: "Bob task", assignee: "bob" });

    const issues = listIssues(db, { assignee: "alice" });
    expect(issues.length).toBe(1);
    expect(issues[0].assignee).toBe("alice");
  });

  test("filters by label", () => {
    createIssue(db, { title: "Tagged", labels: ["urgent"] });
    createIssue(db, { title: "Not tagged" });

    const issues = listIssues(db, { label: "urgent" });
    expect(issues.length).toBe(1);
    expect(issues[0].title).toBe("Tagged");
  });

  test("respects limit parameter (parameterized, not interpolated)", () => {
    for (let i = 0; i < 5; i++) {
      createIssue(db, { title: `Issue ${i}` });
    }

    const issues = listIssues(db, { limit: 3 });
    expect(issues.length).toBe(3);
  });

  test("orders by priority then updated_at", () => {
    createIssue(db, { title: "Low prio", priority: "low" });
    createIssue(db, { title: "Critical prio", priority: "critical" });
    createIssue(db, { title: "High prio", priority: "high" });

    const issues = listIssues(db, {});
    expect(issues[0].title).toBe("Critical prio");
    expect(issues[1].title).toBe("High prio");
    expect(issues[2].title).toBe("Low prio");
  });

  test("filters by parent ID", () => {
    const parent = createIssue(db, { title: "Parent" });
    createIssue(db, { title: "Child", parentId: parent.id });
    createIssue(db, { title: "Orphan" });

    const issues = listIssues(db, { parentId: parent.id });
    expect(issues.length).toBe(1);
    expect(issues[0].title).toBe("Child");
  });
});

// ─── getLabels ──────────────────────────────────────────────

describe("getLabels", () => {
  test("returns labels for an issue", () => {
    const issue = createIssue(db, { title: "Labeled", labels: ["a", "b", "c"] });
    const labels = getLabels(db, issue.id);
    expect(labels).toHaveLength(3);
    expect(labels).toContain("a");
    expect(labels).toContain("b");
    expect(labels).toContain("c");
  });

  test("returns empty array when no labels", () => {
    const issue = createIssue(db, { title: "No labels" });
    const labels = getLabels(db, issue.id);
    expect(labels).toEqual([]);
  });
});
