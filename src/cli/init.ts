import type { Command } from "commander";
import { existsSync } from "fs";
import { resolve, basename } from "path";
import { Database } from "bun:sqlite";
import { getDb, detectProjectPath, lookupProjectByPath, findLegacyPebbleDir, openDb } from "../db/connection";
import { runMigrations } from "../db/schema";
import { generateId } from "../services/id";
import { installAgentSkill } from "../services/agent-skill";

export function registerInit(program: Command): void {
  program
    .command("init")
    .description("Register the current project with pebble")
    .option("-n, --name <name>", "Project name (defaults to directory name)")
    .action((opts) => {
      const projectDir = resolve(process.cwd());
      const projectPath = detectProjectPath(projectDir) ?? projectDir;
      const projectName = opts.name ?? basename(projectPath);

      const db = getDb();
      try {
        // Check if already registered
        const existing = lookupProjectByPath(db, projectPath);
        if (existing) {
          console.error(`Project already registered as '${existing.name}' (${existing.id}).`);
          process.exit(1);
        }

        // Generate project ID
        const projectId = generateId(projectName);
        const now = new Date().toISOString();

        db.run(
          "INSERT INTO projects (id, name, path, created_at) VALUES (?, ?, ?, ?)",
          [projectId, projectName, projectPath, now]
        );

        const isJsonOutput = program.opts().json;

        // Import from legacy .pebble/pebble.db if it exists
        let importCount = 0;
        const legacyDir = findLegacyPebbleDir(projectDir);
        if (legacyDir) {
          importCount = importLegacyData(db, legacyDir, projectId);
        }

        // Install agent skill files
        const skillResult = installAgentSkill(projectDir);

        if (isJsonOutput) {
          console.log(JSON.stringify({
            initialized: true,
            projectId,
            projectName,
            projectPath,
            imported: importCount,
            agentSkillCreated: skillResult.skillCreated,
            agentsMdUpdated: skillResult.agentsMdUpdated,
            claudeSymlinkCreated: skillResult.claudeSymlinkCreated,
          }));
        } else {
          console.log(`Registered project '${projectName}' (${projectId})`);
          console.log(`  Path: ${projectPath}`);
          if (importCount > 0) {
            console.log(`  Imported ${importCount} issue(s) from legacy .pebble database`);
          }
          if (skillResult.skillCreated) {
            console.log(`  Created agent skill at .agents/skills/pebble/SKILL.md`);
          }
          if (skillResult.agentsMdUpdated) {
            console.log(`  Updated AGENTS.md with Pebble reference`);
          }
          if (skillResult.claudeSymlinkCreated) {
            console.log(`  Created .claude/skills/pebble/ symlink for Claude Code`);
          }
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}

/**
 * Import issues, labels, dependencies, and events from a legacy per-project .pebble database.
 */
function importLegacyData(globalDb: Database, legacyDir: string, projectId: string): number {
  const legacyDbPath = resolve(legacyDir, "pebble.db");
  if (!existsSync(legacyDbPath)) return 0;

  const legacyDb = new Database(legacyDbPath, { readonly: true });
  try {
    // Run migrations on a temporary copy to ensure schema is up to date
    // Actually, just read from the old schema which doesn't have project_id

    const issues = legacyDb.query("SELECT * FROM issues").all() as any[];
    if (issues.length === 0) return 0;

    globalDb.transaction(() => {
      // Import issues
      const issueStmt = globalDb.prepare(
        `INSERT OR IGNORE INTO issues (id, parent_id, project_id, title, description, status, priority, type, assignee, created_at, updated_at, closed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const issue of issues) {
        issueStmt.run(
          issue.id,
          issue.parent_id,
          projectId,
          issue.title,
          issue.description,
          issue.status,
          issue.priority,
          issue.type,
          issue.assignee,
          issue.created_at,
          issue.updated_at,
          issue.closed_at
        );
      }

      // Import labels
      const labels = legacyDb.query("SELECT * FROM labels").all() as any[];
      const labelStmt = globalDb.prepare(
        "INSERT OR IGNORE INTO labels (issue_id, label, created_at) VALUES (?, ?, ?)"
      );
      for (const label of labels) {
        labelStmt.run(label.issue_id, label.label, label.created_at);
      }

      // Import dependencies
      const deps = legacyDb.query("SELECT * FROM dependencies").all() as any[];
      const depStmt = globalDb.prepare(
        "INSERT OR IGNORE INTO dependencies (source_id, target_id, kind, created_at) VALUES (?, ?, ?, ?)"
      );
      for (const dep of deps) {
        depStmt.run(dep.source_id, dep.target_id, dep.kind, dep.created_at);
      }

      // Import events
      const events = legacyDb.query("SELECT * FROM events").all() as any[];
      const eventStmt = globalDb.prepare(
        "INSERT OR IGNORE INTO events (issue_id, field, old_value, new_value, timestamp) VALUES (?, ?, ?, ?, ?)"
      );
      for (const event of events) {
        eventStmt.run(event.issue_id, event.field, event.old_value, event.new_value, event.timestamp);
      }
    })();

    return issues.length;
  } finally {
    legacyDb.close();
  }
}
