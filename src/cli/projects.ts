import type { Command } from "commander";
import { getDb } from "../db/connection";
import { isJson } from "./helpers";

interface Project {
  id: string;
  name: string;
  path: string;
  created_at: string;
}

export function registerProjects(program: Command): void {
  program
    .command("projects")
    .description("List all registered projects")
    .action(() => {
      const db = getDb();
      try {
        const projects = db.query("SELECT * FROM projects ORDER BY name").all() as Project[];

        if (isJson(program)) {
          console.log(JSON.stringify(projects, null, 2));
          return;
        }

        if (projects.length === 0) {
          console.log("No projects registered. Run 'pb init' in a project directory.");
          return;
        }

        const header = `${"ID".padEnd(10)} ${"Name".padEnd(24)} ${"Path"}`;
        console.log(header);
        console.log("─".repeat(74));

        for (const p of projects) {
          console.log(`${p.id.padEnd(10)} ${p.name.padEnd(24)} ${p.path}`);
        }

        console.log(`\n${projects.length} project(s)`);
      } finally {
        db.close();
      }
    });
}
