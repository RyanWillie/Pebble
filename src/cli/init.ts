import type { Command } from "commander";
import { existsSync } from "fs";
import { join, resolve } from "path";
import { initPebbleDir, openDb } from "../db/connection";
import { runMigrations } from "../db/schema";
import { installAgentSkill } from "../services/agent-skill";

export function registerInit(program: Command): void {
  program
    .command("init")
    .description("Initialize a new pebble project in the current directory")
    .action(() => {
      const projectDir = resolve(process.cwd());
      const target = join(projectDir, ".pebble");
      if (existsSync(target)) {
        console.error("Already initialized — .pebble directory exists.");
        process.exit(1);
      }

      const pebbleDir = initPebbleDir();
      const db = openDb(pebbleDir);
      try {
        runMigrations(db);
      } finally {
        db.close();
      }

      // Install agent skill files
      const skillResult = installAgentSkill(projectDir);

      const opts = program.opts();
      if (opts.json) {
        console.log(JSON.stringify({
          initialized: true,
          path: pebbleDir,
          agentSkillCreated: skillResult.skillCreated,
          agentsMdUpdated: skillResult.agentsMdUpdated,
          claudeSymlinkCreated: skillResult.claudeSymlinkCreated,
        }));
      } else {
        console.log(`Initialized pebble project at ${pebbleDir}`);
        if (skillResult.skillCreated) {
          console.log(`Created agent skill at .agents/skills/pebble/SKILL.md`);
        }
        if (skillResult.agentsMdUpdated) {
          console.log(`Updated AGENTS.md with Pebble reference`);
        }
        if (skillResult.claudeSymlinkCreated) {
          console.log(`Created .claude/skills/pebble/ symlink for Claude Code`);
        }
      }
    });
}
