import type { Command } from "commander";
import { getDb } from "../db/connection";
import { updateIssue } from "../services/issue";
import { isJson, output } from "./helpers";

export function registerClaim(program: Command): void {
  program
    .command("claim")
    .description("Claim an issue (set status to in_progress)")
    .argument("<id>", "Issue ID (or unique prefix)")
    .option("-a, --assignee <name>", "Assign to someone")
    .action((idPrefix: string, opts) => {
      const db = getDb(program.opts().dir);
      try {
        const updates: Record<string, string> = { status: "in_progress" };
        if (opts.assignee) updates.assignee = opts.assignee;

        const issue = updateIssue(db, idPrefix, updates);

        if (isJson(program)) {
          output(issue, true);
        } else {
          const assigneeMsg = issue.assignee ? ` (${issue.assignee})` : "";
          console.log(`Claimed ${issue.id} — ${issue.title}${assigneeMsg}`);
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
