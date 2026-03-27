import { describe, test, expect, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { createTestDb, seedIssue } from "./helpers";
import { generateId, resolveId } from "../src/services/id";

let db: Database;

beforeEach(() => {
  db = createTestDb();
});

// ─── generateId ─────────────────────────────────────────────

describe("generateId", () => {
  test("generates an 8-character hex string", () => {
    const id = generateId("test title");
    expect(id).toHaveLength(8);
    expect(id).toMatch(/^[0-9a-f]{8}$/);
  });

  test("generates different IDs for same title (includes randomness)", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 50; i++) {
      ids.add(generateId("same title"));
    }
    // With randomness, all 50 should be unique
    expect(ids.size).toBe(50);
  });

  test("generates different IDs for different titles", () => {
    const id1 = generateId("first title");
    const id2 = generateId("second title");
    expect(id1).not.toBe(id2);
  });
});

// ─── resolveId ──────────────────────────────────────────────

describe("resolveId", () => {
  test("resolves full ID", () => {
    seedIssue(db, { id: "abcd1234", title: "Full ID" });
    const resolved = resolveId(db, "abcd1234");
    expect(resolved).toBe("abcd1234");
  });

  test("resolves unique prefix", () => {
    seedIssue(db, { id: "abcd1234", title: "Prefix test" });
    const resolved = resolveId(db, "abcd");
    expect(resolved).toBe("abcd1234");
  });

  test("resolves single-character prefix when unambiguous", () => {
    seedIssue(db, { id: "f1234567", title: "Single char" });
    // Only works if no other issues start with 'f'
    const resolved = resolveId(db, "f");
    expect(resolved).toBe("f1234567");
  });

  test("throws on no match", () => {
    seedIssue(db, { id: "abcd1234", title: "Exists" });
    expect(() => resolveId(db, "zzzz")).toThrow();
  });

  test("throws on ambiguous prefix", () => {
    seedIssue(db, { id: "abcd1111", title: "First" });
    seedIssue(db, { id: "abcd2222", title: "Second" });
    expect(() => resolveId(db, "abcd")).toThrow();
  });

  // ─── edge cases ───────────────────────────────────────────

  test("empty string prefix matches all issues (ambiguous)", () => {
    seedIssue(db, { id: "aaaa1111", title: "First" });
    seedIssue(db, { id: "bbbb2222", title: "Second" });
    expect(() => resolveId(db, "")).toThrow(/Ambiguous/);
  });

  test("prefix with SQL LIKE wildcard % matches all issues", () => {
    seedIssue(db, { id: "aaaa1111", title: "First" });
    seedIssue(db, { id: "bbbb2222", title: "Second" });
    // BUG: resolveId doesn't escape LIKE wildcards, so "%" becomes LIKE '%' || '%'
    // which is LIKE '%%' — matching all rows. This is a SQL injection-like issue.
    expect(() => resolveId(db, "%")).toThrow(/Ambiguous/);
  });

  test("prefix with SQL LIKE wildcard _ matches single-char patterns", () => {
    seedIssue(db, { id: "ab111111", title: "Target" });
    // "_b" with LIKE becomes "_b%" which matches any first char + "b" + anything.
    // BUG: resolveId doesn't escape LIKE wildcards, so "_" acts as a single-char
    // wildcard instead of a literal underscore. This means "_b" matches "ab111111".
    const resolved = resolveId(db, "_b");
    expect(resolved).toBe("ab111111");
  });

  test("very long prefix that doesn't match any ID", () => {
    seedIssue(db, { id: "abcd1234", title: "Short ID" });
    // IDs are 8 chars; a 13-char prefix can never match
    expect(() => resolveId(db, "aaaaaaaaaaaaa")).toThrow(/No issue found/);
  });

  test("prefix with non-hex characters", () => {
    seedIssue(db, { id: "abcd1234", title: "Hex ID" });
    // IDs are hex-only, so "xyz!" will never match
    expect(() => resolveId(db, "xyz!")).toThrow(/No issue found/);
  });

  test("full 8-character ID resolves exactly", () => {
    seedIssue(db, { id: "abcd1234", title: "Exact match" });
    seedIssue(db, { id: "abcd1235", title: "Near match" });
    // Even with a similar ID, the full 8-char ID should resolve uniquely
    const resolved = resolveId(db, "abcd1234");
    expect(resolved).toBe("abcd1234");
  });
});
