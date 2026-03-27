import { describe, test, expect, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { createTestDb, seedIssue } from "./helpers";
import { searchIssues } from "../src/services/search";
import { createIssue } from "../src/services/issue";

let db: Database;

beforeEach(() => {
  db = createTestDb();
});

describe("searchIssues", () => {
  test("finds issues by title keyword", () => {
    createIssue(db, { title: "Fix authentication bug" });
    createIssue(db, { title: "Add dark mode" });

    const results = searchIssues(db, "authentication");
    expect(results.length).toBe(1);
    expect(results[0].title).toBe("Fix authentication bug");
  });

  test("finds issues by description keyword", () => {
    createIssue(db, {
      title: "Login page",
      description: "The OAuth flow is broken for Google accounts",
    });
    createIssue(db, { title: "Dashboard" });

    const results = searchIssues(db, "OAuth");
    expect(results.length).toBe(1);
    expect(results[0].title).toBe("Login page");
  });

  test("returns multiple matches", () => {
    createIssue(db, { title: "Fix button styling" });
    createIssue(db, { title: "Button component refactor" });
    createIssue(db, { title: "Add dark mode" });

    const results = searchIssues(db, "button");
    expect(results.length).toBe(2);
  });

  test("returns empty array for no matches", () => {
    createIssue(db, { title: "Something else" });
    const results = searchIssues(db, "nonexistent");
    expect(results).toEqual([]);
  });

  test("respects limit parameter", () => {
    for (let i = 0; i < 10; i++) {
      createIssue(db, { title: `Widget issue ${i}` });
    }

    const results = searchIssues(db, "widget", 3);
    expect(results.length).toBe(3);
  });

  test("finds issues after updates to title", () => {
    const issue = createIssue(db, { title: "Original title" });
    // Update via direct SQL to simulate the update trigger
    db.run("UPDATE issues SET title = ? WHERE id = ?", ["Updated searchable title", issue.id]);

    const results = searchIssues(db, "searchable");
    expect(results.length).toBe(1);
    expect(results[0].id).toBe(issue.id);
  });

  test("returns full issue data (not just FTS columns)", () => {
    createIssue(db, {
      title: "Complete issue",
      description: "Full data test",
      priority: "high",
      type: "bug",
      assignee: "alice",
    });

    const results = searchIssues(db, "complete");
    expect(results.length).toBe(1);
    expect(results[0].priority).toBe("high");
    expect(results[0].type).toBe("bug");
    expect(results[0].assignee).toBe("alice");
    expect(results[0].status).toBe("open");
  });

  // --- Edge case tests for sanitization and special inputs ---

  test("handles FTS5 special characters without crashing", () => {
    createIssue(db, { title: "Fix C++ bug" });

    const results = searchIssues(db, "C++");
    expect(results.length).toBe(1);
    expect(results[0].title).toBe("Fix C++ bug");
  });

  test("handles search with double quotes", () => {
    createIssue(db, { title: "fix this problem" });

    // Quotes are stripped, then tokens re-quoted as literals
    const results = searchIssues(db, '"fix this"');
    expect(results.length).toBe(1);
  });

  test("handles search with parentheses", () => {
    createIssue(db, { title: "Fix (urgent) bug" });

    // Parentheses are FTS5 grouping operators; sanitization quotes them as literals
    const results = searchIssues(db, "(urgent)");
    expect(results).toBeDefined();
    // Should not crash — parentheses become the literal token "(urgent)"
  });

  test("handles FTS5 operators as literals", () => {
    createIssue(db, { title: "AND OR NOT" });

    const results = searchIssues(db, "AND");
    expect(results.length).toBe(1);
    expect(results[0].title).toBe("AND OR NOT");
  });

  test("handles search with asterisk", () => {
    createIssue(db, { title: "some issue" });

    // After sanitization, * becomes "*" which is a literal token search
    const results = searchIssues(db, "*");
    expect(results).toBeDefined();
    // Should not crash
  });

  test("returns empty array for empty string", () => {
    const results = searchIssues(db, "");
    expect(results).toEqual([]);
  });

  test("returns empty array for whitespace-only string", () => {
    const results = searchIssues(db, "   ");
    expect(results).toEqual([]);
  });

  test("returns empty array for quotes-only string", () => {
    // All quotes are stripped, leaving empty string after sanitization
    const results = searchIssues(db, '"""');
    expect(results).toEqual([]);
  });

  test("search is case-insensitive", () => {
    createIssue(db, { title: "Fix Login Bug" });

    // FTS5 default tokenizer is case-insensitive
    const results = searchIssues(db, "fix login");
    expect(results.length).toBe(1);
    expect(results[0].title).toBe("Fix Login Bug");
  });

  test("returns empty array on empty database", () => {
    // No issues created — db is fresh from beforeEach
    const results = searchIssues(db, "anything");
    expect(results).toEqual([]);
  });
});
