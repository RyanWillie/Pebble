import { describe, test, expect, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { createTestDb, seedIssue } from "./helpers";
import { getReadyIssues } from "../src/services/issue";

let db: Database;

beforeEach(() => {
  db = createTestDb();
});

// ─── getReadyIssues ─────────────────────────────────────────

describe("getReadyIssues", () => {
  test("returns open issues with no dependencies", () => {
    const id1 = seedIssue(db, { id: "aa000001", title: "Issue A", status: "open" });
    const id2 = seedIssue(db, { id: "aa000002", title: "Issue B", status: "open" });

    const ready = getReadyIssues(db);
    const ids = ready.map((i) => i.id);
    expect(ids).toContain(id1);
    expect(ids).toContain(id2);
    expect(ready).toHaveLength(2);
  });

  test("excludes closed issues", () => {
    const openId = seedIssue(db, { id: "bb000001", title: "Open", status: "open" });
    seedIssue(db, { id: "bb000002", title: "Closed", status: "closed" });

    const ready = getReadyIssues(db);
    expect(ready).toHaveLength(1);
    expect(ready[0].id).toBe(openId);
  });

  test("excludes in_progress issues", () => {
    const openId = seedIssue(db, { id: "cc000001", title: "Open", status: "open" });
    seedIssue(db, { id: "cc000002", title: "In Progress", status: "in_progress" });

    const ready = getReadyIssues(db);
    expect(ready).toHaveLength(1);
    expect(ready[0].id).toBe(openId);
  });

  test("excludes issues blocked by an open issue", () => {
    const blockedId = seedIssue(db, { id: "dd000001", title: "Blocked", status: "open" });
    const blockerId = seedIssue(db, { id: "dd000002", title: "Blocker", status: "open" });

    // blockedId is blocked BY blockerId (source_id = blocked, target_id = blocker)
    const now = new Date().toISOString();
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [blockedId, blockerId, "blocks", now]
    );

    const ready = getReadyIssues(db);
    const ids = ready.map((i) => i.id);
    expect(ids).not.toContain(blockedId);
    expect(ids).toContain(blockerId);
  });

  test("includes issues blocked by a closed issue", () => {
    const blockedId = seedIssue(db, { id: "ee000001", title: "Was Blocked", status: "open" });
    const blockerId = seedIssue(db, {
      id: "ee000002",
      title: "Resolved Blocker",
      status: "closed",
    });

    const now = new Date().toISOString();
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [blockedId, blockerId, "blocks", now]
    );

    const ready = getReadyIssues(db);
    const ids = ready.map((i) => i.id);
    expect(ids).toContain(blockedId);
  });

  test("includes issues blocked by a deferred issue", () => {
    const blockedId = seedIssue(db, { id: "ff000001", title: "Was Blocked", status: "open" });
    const blockerId = seedIssue(db, {
      id: "ff000002",
      title: "Deferred Blocker",
      status: "deferred",
    });

    const now = new Date().toISOString();
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [blockedId, blockerId, "blocks", now]
    );

    const ready = getReadyIssues(db);
    const ids = ready.map((i) => i.id);
    expect(ids).toContain(blockedId);
  });

  test("excludes issues blocked by an in_progress issue", () => {
    const blockedId = seedIssue(db, { id: "11000001", title: "Blocked", status: "open" });
    const blockerId = seedIssue(db, {
      id: "11000002",
      title: "In Progress Blocker",
      status: "in_progress",
    });

    const now = new Date().toISOString();
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [blockedId, blockerId, "blocks", now]
    );

    const ready = getReadyIssues(db);
    const ids = ready.map((i) => i.id);
    expect(ids).not.toContain(blockedId);
  });

  test("handles multiple blockers - all resolved", () => {
    const blockedId = seedIssue(db, { id: "22000001", title: "Multi-blocked", status: "open" });
    const blocker1 = seedIssue(db, {
      id: "22000002",
      title: "Blocker 1",
      status: "closed",
    });
    const blocker2 = seedIssue(db, {
      id: "22000003",
      title: "Blocker 2",
      status: "closed",
    });

    const now = new Date().toISOString();
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [blockedId, blocker1, "blocks", now]
    );
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [blockedId, blocker2, "blocks", now]
    );

    const ready = getReadyIssues(db);
    const ids = ready.map((i) => i.id);
    expect(ids).toContain(blockedId);
  });

  test("handles multiple blockers - some unresolved", () => {
    const blockedId = seedIssue(db, { id: "33000001", title: "Partially blocked", status: "open" });
    const blocker1 = seedIssue(db, {
      id: "33000002",
      title: "Resolved Blocker",
      status: "closed",
    });
    const blocker2 = seedIssue(db, {
      id: "33000003",
      title: "Unresolved Blocker",
      status: "open",
    });

    const now = new Date().toISOString();
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [blockedId, blocker1, "blocks", now]
    );
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [blockedId, blocker2, "blocks", now]
    );

    const ready = getReadyIssues(db);
    const ids = ready.map((i) => i.id);
    expect(ids).not.toContain(blockedId);
  });

  test("orders by priority then recency", () => {
    // Use explicit timestamps to control recency within same priority
    seedIssue(db, {
      id: "44000001",
      title: "Low",
      status: "open",
      priority: "low",
      updated_at: "2025-01-03T00:00:00.000Z",
    });
    seedIssue(db, {
      id: "44000002",
      title: "Critical",
      status: "open",
      priority: "critical",
      updated_at: "2025-01-01T00:00:00.000Z",
    });
    seedIssue(db, {
      id: "44000003",
      title: "High",
      status: "open",
      priority: "high",
      updated_at: "2025-01-02T00:00:00.000Z",
    });

    const ready = getReadyIssues(db);
    expect(ready[0].title).toBe("Critical");
    expect(ready[1].title).toBe("High");
    expect(ready[2].title).toBe("Low");
  });

  test("respects limit parameter", () => {
    for (let i = 0; i < 5; i++) {
      seedIssue(db, {
        id: `5500000${i}`,
        title: `Issue ${i}`,
        status: "open",
      });
    }

    const ready = getReadyIssues(db, 2);
    expect(ready).toHaveLength(2);
  });

  test("returns empty list when no issues", () => {
    const ready = getReadyIssues(db);
    expect(ready).toEqual([]);
  });

  test("issue that blocks others but is not blocked itself is ready", () => {
    const blockerId = seedIssue(db, { id: "66000001", title: "I block others", status: "open" });
    const blockedId = seedIssue(db, { id: "66000002", title: "I am blocked", status: "open" });

    const now = new Date().toISOString();
    // blockedId is blocked BY blockerId
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [blockedId, blockerId, "blocks", now]
    );

    const ready = getReadyIssues(db);
    const ids = ready.map((i) => i.id);
    expect(ids).toContain(blockerId);
    expect(ids).not.toContain(blockedId);
  });

  test("'related' dependencies don't affect readiness", () => {
    const issueA = seedIssue(db, { id: "77000001", title: "Issue A", status: "open" });
    const issueB = seedIssue(db, { id: "77000002", title: "Issue B", status: "open" });

    const now = new Date().toISOString();
    // A has a 'related' dependency to B (not 'blocks')
    db.run(
      "INSERT INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)",
      [issueA, issueB, "related", now]
    );

    const ready = getReadyIssues(db);
    const ids = ready.map((i) => i.id);
    expect(ids).toContain(issueA);
    expect(ids).toContain(issueB);
  });
});
