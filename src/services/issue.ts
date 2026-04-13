import type { Database } from "bun:sqlite";
import type { Issue, IssueCreateInput, IssueListFilter, IssueUpdateInput } from "../models/issue";
import { generateId, resolveId } from "./id";
import { recordEvent } from "./event";

const ALLOWED_UPDATE_FIELDS = new Set<string>([
  "title",
  "description",
  "status",
  "priority",
  "type",
  "assignee",
]);

export function createIssue(db: Database, input: IssueCreateInput): Issue {
  const now = new Date().toISOString();
  let id = generateId(input.title);

  // Collision check — regenerate if needed
  let attempts = 0;
  while (db.query("SELECT 1 FROM issues WHERE id = ?").get(id)) {
    if (++attempts > 10) throw new Error("Failed to generate unique ID after 10 attempts");
    id = generateId(input.title);
  }

  const parentId = input.parentId ? resolveId(db, input.parentId, input.projectId) : null;

  const issue: Issue = {
    id,
    parent_id: parentId,
    project_id: input.projectId ?? null,
    title: input.title,
    description: input.description ?? "",
    status: "open",
    priority: input.priority ?? "medium",
    type: input.type ?? "task",
    assignee: input.assignee ?? null,
    created_at: now,
    updated_at: now,
    closed_at: null,
  };

  // Wrap all writes in a transaction for atomicity
  db.transaction(() => {
    db.run(
      `INSERT INTO issues (id, parent_id, project_id, title, description, status, priority, type, assignee, created_at, updated_at, closed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        issue.id,
        issue.parent_id,
        issue.project_id,
        issue.title,
        issue.description,
        issue.status,
        issue.priority,
        issue.type,
        issue.assignee,
        issue.created_at,
        issue.updated_at,
        issue.closed_at,
      ]
    );

    recordEvent(db, id, "created", null, null);

    // Add labels if provided
    if (input.labels?.length) {
      const stmt = db.prepare("INSERT INTO labels (issue_id, label, created_at) VALUES (?, ?, ?)");
      for (const label of input.labels) {
        stmt.run(id, label, now);
      }
    }
  })();

  return issue;
}

export function getIssue(db: Database, idPrefix: string, projectId?: string | null): Issue {
  const id = resolveId(db, idPrefix, projectId);
  const issue = db.query("SELECT * FROM issues WHERE id = ?").get(id) as Issue | null;
  if (!issue) {
    throw new Error(`Issue '${id}' not found.`);
  }
  return issue;
}

export function updateIssue(db: Database, idPrefix: string, updates: IssueUpdateInput, projectId?: string | null): Issue {
  const id = resolveId(db, idPrefix, projectId);
  const current = getIssue(db, id);
  const now = new Date().toISOString();

  const fields: string[] = ["updated_at = ?"];
  const values: (string | null)[] = [now];
  const events: { field: string; oldVal: string; newVal: string | null }[] = [];

  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined) continue;

    // Validate column name against whitelist to prevent SQL injection
    if (!ALLOWED_UPDATE_FIELDS.has(key)) {
      throw new Error(`Invalid update field: '${key}'. Allowed: ${[...ALLOWED_UPDATE_FIELDS].join(", ")}`);
    }

    if (key === "status" && String(value) === "closed") {
      throw new Error("Use 'pb close' to close an issue (sets closed_at and records proper events).");
    }

    const dbKey = key as keyof IssueUpdateInput;
    const oldVal = String(current[dbKey] ?? "");
    const newVal = value === null ? null : String(value);

    fields.push(`${dbKey} = ?`);
    values.push(newVal);
    events.push({ field: dbKey, oldVal, newVal });
  }

  values.push(id);

  // Wrap update + events in a transaction for atomicity
  db.transaction(() => {
    db.run(`UPDATE issues SET ${fields.join(", ")} WHERE id = ?`, values);
    for (const evt of events) {
      recordEvent(db, id, evt.field, evt.oldVal, evt.newVal);
    }
  })();

  return getIssue(db, id);
}

export function closeIssue(db: Database, idPrefix: string, reason?: string, projectId?: string | null): Issue {
  const id = resolveId(db, idPrefix, projectId);
  const current = getIssue(db, id);

  if (current.status === "closed") {
    throw new Error(`Issue '${id}' is already closed.`);
  }

  const now = new Date().toISOString();

  // Wrap close + events in a transaction for atomicity
  db.transaction(() => {
    db.run("UPDATE issues SET status = 'closed', closed_at = ?, updated_at = ? WHERE id = ?", [
      now,
      now,
      id,
    ]);

    recordEvent(db, id, "status", current.status, "closed");
    if (reason) {
      recordEvent(db, id, "close_reason", null, reason);
    }
  })();

  return getIssue(db, id);
}

export function listIssues(db: Database, filter: IssueListFilter): Issue[] {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  // Project scoping: when projectId is explicitly set, filter by it
  // When projectId is null (global mode), show all
  // When projectId is undefined, show all (backward compat)
  if (filter.projectId !== undefined && filter.projectId !== null) {
    conditions.push("project_id = ?");
    params.push(filter.projectId);
  }

  if (!filter.all) {
    conditions.push("status != 'closed'");
  }
  if (filter.status) {
    conditions.push("status = ?");
    params.push(filter.status);
  }
  if (filter.priority) {
    conditions.push("priority = ?");
    params.push(filter.priority);
  }
  if (filter.type) {
    conditions.push("type = ?");
    params.push(filter.type);
  }
  if (filter.assignee) {
    conditions.push("assignee = ?");
    params.push(filter.assignee);
  }
  if (filter.parentId) {
    const parentId = resolveId(db, filter.parentId, filter.projectId);
    conditions.push("parent_id = ?");
    params.push(parentId);
  }
  if (filter.label) {
    conditions.push("id IN (SELECT issue_id FROM labels WHERE label = ?)");
    params.push(filter.label);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  // Parameterize LIMIT to prevent SQL injection
  const limitValue = filter.limit ?? 50;
  params.push(limitValue);

  return db
    .query(
      `SELECT * FROM issues ${where}
       ORDER BY CASE priority
         WHEN 'critical' THEN 0 WHEN 'high' THEN 1
         WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4
       END, updated_at DESC
       LIMIT ?`
    )
    .all(...params) as Issue[];
}

export function getReadyIssues(db: Database, limit = 20, projectId?: string | null): Issue[] {
  const conditions = [
    "i.status = 'open'",
    `NOT EXISTS (
       SELECT 1 FROM dependencies d
       JOIN issues blocker ON d.target_id = blocker.id
       WHERE d.source_id = i.id
       AND d.kind = 'blocks'
       AND blocker.status NOT IN ('closed', 'deferred')
     )`,
  ];
  const params: (string | number)[] = [];

  if (projectId !== undefined && projectId !== null) {
    conditions.push("i.project_id = ?");
    params.push(projectId);
  }

  params.push(limit);

  return db
    .query(
      `SELECT i.* FROM issues i
       WHERE ${conditions.join(" AND ")}
       ORDER BY CASE i.priority
         WHEN 'critical' THEN 0 WHEN 'high' THEN 1
         WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4
       END, i.updated_at DESC
       LIMIT ?`
    )
    .all(...params) as Issue[];
}

export function addLabel(db: Database, idPrefix: string, label: string, projectId?: string | null): void {
  const id = resolveId(db, idPrefix, projectId);
  const now = new Date().toISOString();
  try {
    db.run("INSERT INTO labels (issue_id, label, created_at) VALUES (?, ?, ?)", [id, label, now]);
  } catch {
    throw new Error(`Label '${label}' already exists on ${id}.`);
  }
  recordEvent(db, id, "label_added", null, label);
}

export function removeLabel(db: Database, idPrefix: string, label: string, projectId?: string | null): void {
  const id = resolveId(db, idPrefix, projectId);
  const result = db.run("DELETE FROM labels WHERE issue_id = ? AND label = ?", [id, label]);
  if (result.changes === 0) {
    throw new Error(`Label '${label}' not found on ${id}.`);
  }
  recordEvent(db, id, "label_removed", label, null);
}

export function getLabels(db: Database, issueId: string): string[] {
  const rows = db.query("SELECT label FROM labels WHERE issue_id = ?").all(issueId) as {
    label: string;
  }[];
  return rows.map((r) => r.label);
}
