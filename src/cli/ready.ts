import type { Command } from "commander";
import { getDb } from "../db/connection";
import { getReadyIssues } from "../services/issue";
import { isJson, output } from "./helpers";

export function registerReady(program: Command): void {
  program
    .command("ready")
    .description("List open issues with no unresolved blockers")
    .option("-n, --limit <n>", "Max results", "20")
    .action((opts) => {
      const db = getDb(program.opts().dir);
      try {
        const limit = parseInt(opts.limit, 10);
        if (Number.isNaN(limit) || limit < 1) {
          console.error("Invalid --limit value. Must be a positive integer.");
          process.exit(1);
        }

        const issues = getReadyIssues(db, limit);

        output(issues, isJson(program));
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
