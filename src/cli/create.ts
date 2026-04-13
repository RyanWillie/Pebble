import { type Command, Option } from "commander";
import { createIssue } from "../services/issue";
import type { Priority, IssueType } from "../models/enums";
import { PRIORITIES, ISSUE_TYPES } from "../models/enums";
import { isJson, output, getContext } from "./helpers";

export function registerCreate(program: Command): void {
  program
    .command("create")
    .description("Create a new issue")
    .argument("<title>", "Issue title")
    .option("-d, --desc <description>", "Issue description")
    .addOption(new Option("-p, --priority <priority>", "Priority").choices(PRIORITIES).default("medium"))
    .addOption(new Option("-t, --type <type>", "Type").choices(ISSUE_TYPES).default("task"))
    .option("-a, --assignee <name>", "Assign to someone")
    .option("--parent <id>", "Parent issue ID")
    .option("-l, --label <labels...>", "Labels to add")
    .action((title: string, opts) => {
      const { db, projectId } = getContext(program);
      try {
        if (!projectId) {
          console.error("Cannot create an issue in global mode. Use --project <name> or run from a registered project.");
          process.exit(1);
        }

        const issue = createIssue(db, {
          title,
          description: opts.desc,
          priority: opts.priority as Priority,
          type: opts.type as IssueType,
          assignee: opts.assignee,
          parentId: opts.parent,
          labels: opts.label,
          projectId,
        });

        if (isJson(program)) {
          output(issue, true);
        } else {
          console.log(`Created ${issue.id} — ${issue.title}`);
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
