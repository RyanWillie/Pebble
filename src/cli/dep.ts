import { type Command, Option } from "commander";
import { getDb } from "../db/connection";
import { addDependency, removeDependency, getDependencies } from "../services/dependency";
import type { DependencyKind } from "../models/enums";
import { DEPENDENCY_KINDS } from "../models/enums";
import { resolveId } from "../services/id";
import { isJson } from "./helpers";

export function registerDep(program: Command): void {
  const dep = program.command("dep").description("Manage dependencies between issues");

  dep
    .command("add")
    .description("Add a dependency (source is blocked by target)")
    .argument("<source>", "Issue that is blocked")
    .argument("<target>", "Issue that blocks")
    .addOption(new Option("-k, --kind <kind>", "Dependency kind").choices(DEPENDENCY_KINDS).default("blocks"))
    .action((source: string, target: string, opts) => {
      const db = getDb(program.opts().dir);
      try {
        const result = addDependency(db, source, target, opts.kind as DependencyKind);

        if (isJson(program)) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          console.log(`Added: ${result.source_id} —[${result.kind}]→ ${result.target_id}`);
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });

  dep
    .command("remove")
    .alias("rm")
    .description("Remove a dependency")
    .argument("<source>", "Source issue")
    .argument("<target>", "Target issue")
    .option("-k, --kind <kind>", "Dependency kind (removes all kinds if not specified)")
    .action((source: string, target: string, opts) => {
      const db = getDb(program.opts().dir);
      try {
        const sourceId = resolveId(db, source);
        const targetId = resolveId(db, target);
        removeDependency(db, source, target, opts.kind as DependencyKind | undefined);

        if (isJson(program)) {
          console.log(JSON.stringify({ removed: true, source_id: sourceId, target_id: targetId }, null, 2));
        } else {
          console.log("Dependency removed.");
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });

  dep
    .command("list")
    .alias("ls")
    .description("List dependencies for an issue")
    .argument("<id>", "Issue ID (or unique prefix)")
    .action((idPrefix: string) => {
      const db = getDb(program.opts().dir);
      try {
        const id = resolveId(db, idPrefix);
        const deps = getDependencies(db, id);

        if (isJson(program)) {
          console.log(JSON.stringify(deps, null, 2));
        } else if (deps.length === 0) {
          console.log("No dependencies.");
        } else {
          for (const d of deps) {
            const direction = d.source_id === id ? `→ ${d.target_id}` : `← ${d.source_id}`;
            console.log(`  ${d.kind} ${direction}`);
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
