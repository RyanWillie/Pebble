import type { Command } from "commander";
import { getReadyIssues } from "../services/issue";
import { isJson, output, getContext } from "./helpers";

export function registerReady(program: Command): void {
  program
    .command("ready")
    .description("List open issues with no unresolved blockers")
    .option("-n, --limit <n>", "Max results", "20")
    .action((opts) => {
      const { db, projectId } = getContext(program);
      try {
        const limit = parseInt(opts.limit, 10);
        if (Number.isNaN(limit) || limit < 1) {
          console.error("Invalid --limit value. Must be a positive integer.");
          process.exit(1);
        }

        const issues = getReadyIssues(db, limit, projectId);

        output(issues, isJson(program));
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
