import type { Command } from "commander";
import type { Database } from "bun:sqlite";
import type { Issue } from "../models/issue";
import type { Event } from "../models/event";
import type { Dependency } from "../models/dependency";
import { getDb, resolveProjectId } from "../db/connection";

export function isJson(cmd: Command): boolean {
  return cmd.optsWithGlobals().json === true;
}

/**
 * Open the global DB and resolve the current project ID based on CLI options.
 * Returns { db, projectId } where projectId is null in global mode.
 * On failure, prints error and exits.
 */
export function getContext(program: Command): { db: Database; projectId: string | null } {
  const opts = program.optsWithGlobals();
  const db = getDb();
  try {
    const projectId = resolveProjectId(db, { global: opts.global, project: opts.project });
    return { db, projectId };
  } catch (e) {
    db.close();
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}

export function output(data: unknown, json: boolean): void {
  if (json) {
    console.log(JSON.stringify(data, null, 2));
  } else if (Array.isArray(data)) {
    printIssueTable(data as Issue[]);
  } else {
    printIssueDetail(data as Issue & { labels?: string[]; events?: Event[]; dependencies?: Dependency[] });
  }
}

function printIssueTable(issues: Issue[]): void {
  if (issues.length === 0) {
    console.log("No issues found.");
    return;
  }

  const header = `${"ID".padEnd(14)} ${"Status".padEnd(13)} ${"Pri".padEnd(9)} ${"Type".padEnd(8)} ${"Title"}`;
  console.log(header);
  console.log("─".repeat(74));

  for (const issue of issues) {
    const displayId = issue.parent_id ? `${issue.parent_id.slice(0, 4)}.${issue.id}` : issue.id;
    const line = `${displayId.padEnd(14)} ${issue.status.padEnd(13)} ${issue.priority.padEnd(9)} ${issue.type.padEnd(8)} ${issue.title}`;
    console.log(line);
  }

  console.log(`\n${issues.length} issue(s)`);
}

function printIssueDetail(
  issue: Issue & { labels?: string[]; events?: Event[]; dependencies?: Dependency[] }
): void {
  const displayId = issue.parent_id ? `${issue.parent_id.slice(0, 4)}.${issue.id}` : issue.id;
  console.log(`ID:          ${displayId}`);
  console.log(`Title:       ${issue.title}`);
  console.log(`Status:      ${issue.status}`);
  console.log(`Priority:    ${issue.priority}`);
  console.log(`Type:        ${issue.type}`);
  if (issue.assignee) console.log(`Assignee:    ${issue.assignee}`);
  if (issue.parent_id) console.log(`Parent:      ${issue.parent_id}`);
  if (issue.description) {
    const lines = issue.description.split("\n");
    console.log(`Description: ${lines[0]}`);
    for (let i = 1; i < lines.length; i++) {
      console.log(`             ${lines[i]}`);
    }
  }
  console.log(`Created:     ${issue.created_at.slice(0, 19).replace("T", " ")}`);
  console.log(`Updated:     ${issue.updated_at.slice(0, 19).replace("T", " ")}`);
  if (issue.closed_at) console.log(`Closed:      ${issue.closed_at.slice(0, 19).replace("T", " ")}`);

  if (issue.labels?.length) {
    console.log(`Labels:      ${issue.labels.join(", ")}`);
  }

  if (issue.dependencies?.length) {
    console.log(`\nDependencies:`);
    for (const dep of issue.dependencies) {
      const direction = dep.source_id === issue.id ? `→ ${dep.target_id}` : `← ${dep.source_id}`;
      console.log(`  ${dep.kind} ${direction}`);
    }
  }

  if (issue.events?.length) {
    console.log(`\nHistory:`);
    for (const event of issue.events) {
      const ts = event.timestamp.slice(0, 19).replace("T", " ");
      if (event.field === "created") {
        console.log(`  ${ts}  created`);
      } else if (event.old_value && event.new_value) {
        console.log(`  ${ts}  ${event.field}: ${event.old_value} → ${event.new_value}`);
      } else if (event.new_value) {
        console.log(`  ${ts}  ${event.field}: ${event.new_value}`);
      }
    }
  }
}
