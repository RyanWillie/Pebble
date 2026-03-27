import type { Command } from "commander";
import { getDb } from "../db/connection";
import { searchIssues } from "../services/search";
import { isJson, output } from "./helpers";

export function registerSearch(program: Command): void {
  program
    .command("search")
    .description("Full-text search across issues")
    .argument("<query>", "Search query")
    .option("-n, --limit <n>", "Max results", "20")
    .action((query: string, opts) => {
      const limit = parseInt(opts.limit, 10);
      if (Number.isNaN(limit) || limit < 1) {
        console.error("Invalid --limit value. Must be a positive integer.");
        process.exit(1);
      }
      const db = getDb(program.opts().dir);
      try {
        const issues = searchIssues(db, query, limit);
        output(issues, isJson(program));
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
