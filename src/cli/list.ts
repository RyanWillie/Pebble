import { type Command, Option } from "commander";
import { getDb } from "../db/connection";
import { listIssues } from "../services/issue";
import type { Priority, IssueType, Status } from "../models/enums";
import { STATUSES, PRIORITIES, ISSUE_TYPES } from "../models/enums";
import { isJson, output } from "./helpers";

export function registerList(program: Command): void {
  program
    .command("list")
    .alias("ls")
    .description("List issues")
    .addOption(new Option("-s, --status <status>", "Filter by status").choices(STATUSES))
    .addOption(new Option("-p, --priority <priority>", "Filter by priority").choices(PRIORITIES))
    .addOption(new Option("-t, --type <type>", "Filter by type").choices(ISSUE_TYPES))
    .option("-a, --assignee <name>", "Filter by assignee")
    .option("-l, --label <label>", "Filter by label")
    .option("--parent <id>", "Filter by parent issue")
    .option("-n, --limit <n>", "Max results", "50")
    .option("--all", "Include closed issues")
    .action((opts) => {
      const limit = parseInt(opts.limit, 10);
      if (Number.isNaN(limit) || limit < 1) {
        console.error("Invalid --limit value. Must be a positive integer.");
        process.exit(1);
      }
      const db = getDb(program.opts().dir);
      try {
        const issues = listIssues(db, {
          status: opts.status as Status,
          priority: opts.priority as Priority,
          type: opts.type as IssueType,
          assignee: opts.assignee,
          label: opts.label,
          parentId: opts.parent,
          limit,
          all: opts.all,
        });
        output(issues, isJson(program));
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
