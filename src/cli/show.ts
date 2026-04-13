import type { Command } from "commander";
import { getIssue, getLabels } from "../services/issue";
import { getEvents } from "../services/event";
import { getDependencies } from "../services/dependency";
import { isJson, output, getContext } from "./helpers";

export function registerShow(program: Command): void {
  program
    .command("show")
    .description("Show issue details")
    .argument("<id>", "Issue ID (or unique prefix)")
    .action((idPrefix: string) => {
      const { db, projectId } = getContext(program);
      try {
        const issue = getIssue(db, idPrefix, projectId);
        const labels = getLabels(db, issue.id);
        const events = getEvents(db, issue.id);
        const dependencies = getDependencies(db, issue.id);

        output({ ...issue, labels, events, dependencies }, isJson(program));
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
