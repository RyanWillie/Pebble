import { describe, test, expect, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { createTestDb, seedIssue } from "./helpers";
import { addDependency, removeDependency, getDependencies } from "../src/services/dependency";

let db: Database;

beforeEach(() => {
  db = createTestDb();
});

// ─── addDependency ──────────────────────────────────────────

describe("addDependency", () => {
  test("creates a blocking dependency between two issues", () => {
    const id1 = seedIssue(db, { id: "aaaaaaaa", title: "Issue A" });
    const id2 = seedIssue(db, { id: "bbbbbbbb", title: "Issue B" });

    const dep = addDependency(db, id1, id2, "blocks");
    expect(dep.source_id).toBe(id1);
    expect(dep.target_id).toBe(id2);
    expect(dep.kind).toBe("blocks");
  });

  test("creates a 'related' dependency", () => {
    const id1 = seedIssue(db, { id: "cccccccc", title: "Issue C" });
    const id2 = seedIssue(db, { id: "dddddddd", title: "Issue D" });

    const dep = addDependency(db, id1, id2, "related");
    expect(dep.kind).toBe("related");
  });

  test("defaults to 'blocks' kind", () => {
    const id1 = seedIssue(db, { id: "eeeeeeee", title: "Issue E" });
    const id2 = seedIssue(db, { id: "ffffffff", title: "Issue F" });

    const dep = addDependency(db, id1, id2);
    expect(dep.kind).toBe("blocks");
  });

  test("throws on self-dependency", () => {
    const id = seedIssue(db, { id: "11111111", title: "Self" });
    expect(() => addDependency(db, id, id)).toThrow();
  });

  test("throws on duplicate dependency", () => {
    const id1 = seedIssue(db, { id: "22222222", title: "Dup A" });
    const id2 = seedIssue(db, { id: "33333333", title: "Dup B" });

    addDependency(db, id1, id2);
    expect(() => addDependency(db, id1, id2)).toThrow();
  });

  test("records a dep_added event", () => {
    const id1 = seedIssue(db, { id: "44444444", title: "Evt A" });
    const id2 = seedIssue(db, { id: "55555555", title: "Evt B" });

    addDependency(db, id1, id2);

    const events = db
      .query("SELECT * FROM events WHERE issue_id = ? AND field = 'dep_added'")
      .all(id1) as { new_value: string }[];
    expect(events.length).toBe(1);
    expect(events[0].new_value).toContain(id2);
  });
});

// ─── Cycle detection ────────────────────────────────────────

describe("cycle detection", () => {
  test("detects direct cycle (A→B, B→A)", () => {
    const a = seedIssue(db, { id: "aaaaaa01", title: "A" });
    const b = seedIssue(db, { id: "bbbbbb01", title: "B" });

    addDependency(db, a, b, "blocks");
    expect(() => addDependency(db, b, a, "blocks")).toThrow();
  });

  test("detects indirect cycle (A→B→C, C→A)", () => {
    const a = seedIssue(db, { id: "aaaaaa02", title: "A" });
    const b = seedIssue(db, { id: "bbbbbb02", title: "B" });
    const c = seedIssue(db, { id: "cccccc02", title: "C" });

    addDependency(db, a, b, "blocks");
    addDependency(db, b, c, "blocks");
    expect(() => addDependency(db, c, a, "blocks")).toThrow();
  });

  test("allows non-cyclic dependency", () => {
    const a = seedIssue(db, { id: "aaaaaa03", title: "A" });
    const b = seedIssue(db, { id: "bbbbbb03", title: "B" });
    const c = seedIssue(db, { id: "cccccc03", title: "C" });

    addDependency(db, a, b, "blocks");
    addDependency(db, b, c, "blocks");
    // A→B→C, A→C should be fine (no cycle)
    const dep = addDependency(db, a, c, "blocks");
    expect(dep.source_id).toBe(a);
  });

  test("only checks cycles for 'blocks' kind", () => {
    const a = seedIssue(db, { id: "aaaaaa04", title: "A" });
    const b = seedIssue(db, { id: "bbbbbb04", title: "B" });

    addDependency(db, a, b, "blocks");
    // 'related' in opposite direction should be fine
    const dep = addDependency(db, b, a, "related");
    expect(dep.kind).toBe("related");
  });
});

// ─── removeDependency ───────────────────────────────────────

describe("removeDependency", () => {
  test("removes a dependency by kind", () => {
    const id1 = seedIssue(db, { id: "66666666", title: "Rem A" });
    const id2 = seedIssue(db, { id: "77777777", title: "Rem B" });

    addDependency(db, id1, id2, "blocks");
    removeDependency(db, id1, id2, "blocks");

    const deps = getDependencies(db, id1);
    expect(deps.length).toBe(0);
  });

  test("removes all kinds when kind not specified", () => {
    const id1 = seedIssue(db, { id: "88888888", title: "All A" });
    const id2 = seedIssue(db, { id: "99999999", title: "All B" });

    addDependency(db, id1, id2, "blocks");
    addDependency(db, id1, id2, "related");
    removeDependency(db, id1, id2);

    const deps = getDependencies(db, id1);
    expect(deps.length).toBe(0);
  });

  test("throws when no matching dependency found", () => {
    const id1 = seedIssue(db, { id: "aabbcc01", title: "No dep A" });
    const id2 = seedIssue(db, { id: "aabbcc02", title: "No dep B" });

    expect(() => removeDependency(db, id1, id2)).toThrow();
  });
});

// ─── getDependencies ────────────────────────────────────────

describe("getDependencies", () => {
  test("returns dependencies where issue is source or target", () => {
    const a = seedIssue(db, { id: "dd000001", title: "Dep A" });
    const b = seedIssue(db, { id: "dd000002", title: "Dep B" });
    const c = seedIssue(db, { id: "dd000003", title: "Dep C" });

    addDependency(db, a, b, "blocks");
    addDependency(db, c, a, "related");

    const deps = getDependencies(db, a);
    expect(deps.length).toBe(2);
  });

  test("returns empty array when no dependencies exist", () => {
    const id = seedIssue(db, { id: "dd000004", title: "Lonely" });
    const deps = getDependencies(db, id);
    expect(deps).toEqual([]);
  });
});
