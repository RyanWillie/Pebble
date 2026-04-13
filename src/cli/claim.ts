import type { Command } from "commander";
import { updateIssue } from "../services/issue";
import { isJson, output, getContext } from "./helpers";

export function registerClaim(program: Command): void {
  program
    .command("claim")
    .description("Claim an issue (set status to in_progress)")
    .argument("<id>", "Issue ID (or unique prefix)")
    .option("-a, --assignee <name>", "Assign to someone")
    .action((idPrefix: string, opts) => {
      const { db, projectId } = getContext(program);
      try {
        const updates: Record<string, string> = { status: "in_progress" };
        const assignee = opts.assignee ?? process.env.AGENT_NAME;
        if (assignee) updates.assignee = assignee;

        const issue = updateIssue(db, idPrefix, updates, projectId);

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
