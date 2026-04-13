import type { Command } from "commander";
import { closeIssue } from "../services/issue";
import { isJson, output, getContext } from "./helpers";

export function registerClose(program: Command): void {
  program
    .command("close")
    .description("Close an issue")
    .argument("<id>", "Issue ID (or unique prefix)")
    .option("-r, --reason <reason>", "Reason for closing")
    .action((idPrefix: string, opts) => {
      const { db, projectId } = getContext(program);
      try {
        const issue = closeIssue(db, idPrefix, opts.reason, projectId);

        if (isJson(program)) {
          output(issue, true);
        } else {
          console.log(`Closed ${issue.id} — ${issue.title}`);
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
