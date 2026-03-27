import type { Command } from "commander";
import { getDb } from "../db/connection";
import { listIssues } from "../services/issue";
import type { Issue } from "../models/issue";
import { isJson } from "./helpers";

const STATUS_ICONS: Record<string, string> = {
  open: " ",
  in_progress: "~",
  blocked: "!",
  closed: "x",
  deferred: "-",
};

const PRIORITY_DISPLAY: Record<string, string> = {
  critical: "critical",
  high: "high",
  medium: "medium",
  low: "low",
  none: "",
};

export function registerTree(program: Command): void {
  program
    .command("tree")
    .description("Display issues as a tree hierarchy")
    .option("--all", "Include closed issues")
    .action((opts) => {
      const db = getDb(program.opts().dir);
      try {
        const issues = listIssues(db, { all: opts.all, limit: 1000 });

        if (isJson(program)) {
          console.log(JSON.stringify(issues, null, 2));
          return;
        }

        if (issues.length === 0) {
          console.log("No issues found.");
          return;
        }

        // Build parent->children map
        const childrenMap = new Map<string | null, Issue[]>();
        for (const issue of issues) {
          const parentKey = issue.parent_id;
          if (!childrenMap.has(parentKey)) {
            childrenMap.set(parentKey, []);
          }
          childrenMap.get(parentKey)!.push(issue);
        }

        // Print tree recursively
        const roots = childrenMap.get(null) ?? [];
        for (const root of roots) {
          printNode(root, "", true, childrenMap);
        }

        // Print orphans whose parents are not in the current result set
        for (const [parentId, children] of childrenMap) {
          if (parentId !== null && !issues.some((i) => i.id === parentId)) {
            for (const orphan of children) {
              printNode(orphan, "", true, childrenMap);
            }
          }
        }

        console.log(`\n${issues.length} issue(s)`);
      } catch (e: unknown) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}

function printNode(
  issue: Issue,
  prefix: string,
  isLast: boolean,
  childrenMap: Map<string | null, Issue[]>
): void {
  const connector = prefix === "" ? "" : isLast ? "└─ " : "├─ ";
  const icon = STATUS_ICONS[issue.status] ?? " ";
  const pri = PRIORITY_DISPLAY[issue.priority];
  const priLabel = pri ? ` [${pri}]` : "";

  console.log(`${prefix}${connector}${issue.id}  ${icon} ${issue.title}${priLabel}`);

  const children = childrenMap.get(issue.id) ?? [];
  const childPrefix = prefix === "" ? "  " : prefix + (isLast ? "   " : "│  ");
  for (let i = 0; i < children.length; i++) {
    printNode(children[i], childPrefix, i === children.length - 1, childrenMap);
  }
}
