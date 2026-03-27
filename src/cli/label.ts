import type { Command } from "commander";
import { getDb } from "../db/connection";
import { resolveId } from "../services/id";
import { addLabel, getLabels, removeLabel } from "../services/issue";
import { isJson } from "./helpers";

export function registerLabel(program: Command): void {
  const label = program.command("label").description("Manage labels on issues");

  label
    .command("add")
    .description("Add a label to an issue")
    .argument("<id>", "Issue ID (or unique prefix)")
    .argument("<label>", "Label to add")
    .action((idPrefix: string, labelName: string) => {
      const db = getDb(program.opts().dir);
      try {
        addLabel(db, idPrefix, labelName);
        const id = resolveId(db, idPrefix);

        if (isJson(program)) {
          console.log(JSON.stringify({ id, label: labelName }, null, 2));
        } else {
          console.log(`Added label '${labelName}' to ${id}`);
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });

  label
    .command("remove")
    .alias("rm")
    .description("Remove a label from an issue")
    .argument("<id>", "Issue ID (or unique prefix)")
    .argument("<label>", "Label to remove")
    .action((idPrefix: string, labelName: string) => {
      const db = getDb(program.opts().dir);
      try {
        const id = resolveId(db, idPrefix);
        removeLabel(db, idPrefix, labelName);

        if (isJson(program)) {
          console.log(JSON.stringify({ removed: true, id, label: labelName }, null, 2));
        } else {
          console.log(`Removed label '${labelName}' from ${id}`);
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });

  label
    .command("list")
    .alias("ls")
    .description("List labels on an issue")
    .argument("<id>", "Issue ID (or unique prefix)")
    .action((idPrefix: string) => {
      const db = getDb(program.opts().dir);
      try {
        const id = resolveId(db, idPrefix);
        const labels = getLabels(db, id);

        if (isJson(program)) {
          console.log(JSON.stringify(labels, null, 2));
        } else if (labels.length === 0) {
          console.log("No labels.");
        } else {
          console.log(labels.join(", "));
        }
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
