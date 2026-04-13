import type { Command } from "commander";
import { listIssues } from "../services/issue";
import type { Issue } from "../models/issue";
import { isJson, getContext } from "./helpers";

// ── ANSI helpers (no-op when not a TTY) ──

const useColor = process.stdout.isTTY ?? false;

const ansi = (code: string) => (s: string) =>
  useColor ? `\x1b[${code}m${s}\x1b[0m` : s;

const bold = ansi("1");
const dim = ansi("2");
const red = ansi("31");
const green = ansi("32");
const yellow = ansi("33");
const cyan = ansi("36");
const boldRed = ansi("1;31");
const boldYellow = ansi("1;33");

// ── Status markers ──

const STATUS_MARKER: Record<string, string> = {
  open: useColor ? `○` : "○",
  in_progress: useColor ? yellow("◐") : "~",
  blocked: useColor ? red("●") : "!",
  closed: useColor ? dim("✓") : "x",
  deferred: useColor ? dim("○") : "-",
};

// ── Priority styling ──

function styledPriority(pri: string): string {
  switch (pri) {
    case "critical":
      return boldRed("crit");
    case "high":
      return boldYellow("high");
    case "medium":
      return cyan("med");
    case "low":
      return dim("low");
    default:
      return "";
  }
}

// ── Type styling ──

function styledType(type: string): string {
  return dim(type);
}

export function registerTree(program: Command): void {
  program
    .command("tree")
    .description("Display issues as a tree hierarchy")
    .option("--all", "Include closed issues")
    .action((opts) => {
      const { db, projectId } = getContext(program);
      try {
        const issues = listIssues(db, { all: opts.all, limit: 1000, projectId });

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
        for (let i = 0; i < roots.length; i++) {
          if (i > 0) console.log(); // blank line between root trees
          printNode(roots[i], "", true, childrenMap);
        }

        // Print orphans whose parents are not in the current result set
        let firstOrphan = true;
        for (const [parentId, children] of childrenMap) {
          if (parentId !== null && !issues.some((i) => i.id === parentId)) {
            for (const orphan of children) {
              if (roots.length > 0 || !firstOrphan) console.log();
              firstOrphan = false;
              printNode(orphan, "", true, childrenMap);
            }
          }
        }

        console.log(`\n${dim(`${issues.length} issue(s)`)}`);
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
  const connector = prefix === "" ? "" : isLast ? "└── " : "├── ";
  const marker = STATUS_MARKER[issue.status] ?? "○";
  const id = dim(issue.id);
  const title = issue.status === "closed" ? dim(issue.title) : issue.title;
  const pri = styledPriority(issue.priority);
  const type = styledType(issue.type);

  const meta = [pri, type].filter(Boolean).join(" ");
  const metaSuffix = meta ? `  ${meta}` : "";

  console.log(
    `${dim(prefix)}${dim(connector)}${marker} ${id}  ${title}${metaSuffix}`
  );

  const children = childrenMap.get(issue.id) ?? [];
  const childPrefix =
    prefix === "" ? "  " : prefix + (isLast ? "    " : "│   ");
  for (let i = 0; i < children.length; i++) {
    printNode(children[i], childPrefix, i === children.length - 1, childrenMap);
  }
}
