import { type Command, Option } from "commander";
import { getDb } from "../db/connection";
import { updateIssue } from "../services/issue";
import type { Priority, IssueType, Status } from "../models/enums";
import { STATUSES, PRIORITIES, ISSUE_TYPES } from "../models/enums";
import { isJson, output } from "./helpers";

export function registerUpdate(program: Command): void {
  program
    .command("update")
    .description("Update an issue")
    .argument("<id>", "Issue ID (or unique prefix)")
    .option("--title <title>", "New title")
    .option("-d, --desc <description>", "New description")
    .addOption(new Option("-s, --status <status>", "New status").choices(STATUSES))
    .addOption(new Option("-p, --priority <priority>", "New priority").choices(PRIORITIES))
    .addOption(new Option("-t, --type <type>", "New type").choices(ISSUE_TYPES))
    .option("-a, --assignee <name>", "New assignee")
    .action((idPrefix: string, opts) => {
      const updates: Record<string, string | undefined> = {};
      if (opts.title) updates.title = opts.title;
      if (opts.desc) updates.description = opts.desc;
      if (opts.status) updates.status = opts.status;
      if (opts.priority) updates.priority = opts.priority;
      if (opts.type) updates.type = opts.type;
      if (opts.assignee) updates.assignee = opts.assignee;

      if (Object.keys(updates).length === 0) {
        console.error("No updates specified. Use --title, --desc, --status, --priority, --type, or --assignee.");
        process.exit(1);
      }

      const db = getDb(program.opts().dir);
      try {
        const issue = updateIssue(db, idPrefix, updates);

        if (isJson(program)) {
          output(issue, true);
        } else {
          console.log(`Updated ${issue.id} — ${issue.title}`);
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
