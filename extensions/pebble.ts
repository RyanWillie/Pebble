/**
 * Pebble Extension for Pi
 *
 * Displays a live widget of the project's pebble tasks. The agent uses `pb`
 * via bash (guided by the pebble skill); this extension just reads state
 * from the CLI and renders it.
 *
 * Features:
 * - Boxed widget above the editor showing project pebbles
 * - Assignee display — reads AGENT_NAME env var for identity
 * - Footer status with completion count
 * - Refreshes on every turn boundary
 * - System prompt nudge for task planning
 * - /pebbles command for full interactive view
 * - Session persistence — tracks which pebbles appeared during the session
 */

import type { ExtensionAPI, ExtensionContext, Theme } from "@mariozechner/pi-coding-agent";
import { Box, Text, Container, truncateToWidth, visibleWidth, matchesKey } from "@mariozechner/pi-tui";

interface Pebble {
	id: string;
	title: string;
	status: string;
	priority: string;
	assignee: string | null;
}

const AGENT_NAME = process.env.AGENT_NAME ?? null;

// ── CLI helpers ─────────────────────────────────────────────

async function pbList(pi: ExtensionAPI): Promise<Pebble[]> {
	const result = await pi.exec("pb", ["list", "--json", "-n", "100"], { timeout: 5000 });
	if (result.code !== 0) return [];
	try {
		return JSON.parse(result.stdout) as Pebble[];
	} catch {
		return [];
	}
}

async function pbShow(pi: ExtensionAPI, id: string): Promise<Pebble | null> {
	const result = await pi.exec("pb", ["show", "--json", id], { timeout: 5000 });
	if (result.code !== 0) return null;
	try {
		return JSON.parse(result.stdout) as Pebble;
	} catch {
		return null;
	}
}

// ── Progress bar ────────────────────────────────────────────

function progressBar(done: number, total: number, width: number, theme: Theme): string {
	const filled = total > 0 ? Math.round((done / total) * width) : 0;
	const empty = width - filled;
	return theme.fg("success", "█".repeat(filled)) + theme.fg("dim", "░".repeat(empty));
}

// ── UI component for /pebbles ───────────────────────────────

class PebbleListComponent {
	private pebbles: Pebble[];
	private theme: Theme;
	private onClose: () => void;
	private cachedWidth?: number;
	private cachedLines?: string[];

	constructor(pebbles: Pebble[], theme: Theme, onClose: () => void) {
		this.pebbles = pebbles;
		this.theme = theme;
		this.onClose = onClose;
	}

	handleInput(data: string): void {
		if (matchesKey(data, "escape") || matchesKey(data, "ctrl+c")) {
			this.onClose();
		}
	}

	render(width: number): string[] {
		if (this.cachedLines && this.cachedWidth === width) return this.cachedLines;

		const th = this.theme;
		const done = this.pebbles.filter((p) => p.status === "closed").length;
		const lines: string[] = [""];

		const title = th.fg("accent", ` 🪨 Pebbles (${done}/${this.pebbles.length}) `);
		lines.push(truncateToWidth(th.fg("borderAccent", "───") + title + th.fg("borderAccent", "─".repeat(Math.max(0, width - 22))), width));
		lines.push("");

		if (this.pebbles.length === 0) {
			lines.push(truncateToWidth(`  ${th.fg("dim", "No pebbles tracked in this session.")}`, width));
		} else {
			for (const p of this.pebbles) {
				const marker =
					p.status === "closed" ? th.fg("success", "✓")
					: p.status === "in_progress" ? th.fg("warning", "◐")
					: th.fg("dim", "○");
				const id = th.fg("dim", p.id.slice(0, 6));
				const text = p.status === "closed" ? th.fg("dim", p.title) : p.title;
				const assignee = p.assignee ? th.fg("muted", ` → ${p.assignee}`) : "";
				lines.push(truncateToWidth(`  ${marker} ${id} ${text}${assignee}`, width));
			}
		}

		lines.push("");
		lines.push(truncateToWidth(`  ${th.fg("dim", "Press Escape to close")}`, width));
		lines.push("");

		this.cachedWidth = width;
		this.cachedLines = lines;
		return lines;
	}

	invalidate(): void {
		this.cachedWidth = undefined;
		this.cachedLines = undefined;
	}
}

// ── Extension ───────────────────────────────────────────────

export default function pebbleExtension(pi: ExtensionAPI) {
	/** IDs we've seen during this session */
	let trackedIds = new Set<string>();
	/** Current state of all tracked pebbles */
	let pebbles: Pebble[] = [];
	let pbAvailable = false;

	// ── Core refresh logic ──

	async function refresh(): Promise<boolean> {
		if (!pbAvailable) return false;

		const open = await pbList(pi);
		for (const p of open) trackedIds.add(p.id);

		const openIds = new Set(open.map((p) => p.id));
		const resolved: Pebble[] = [...open];

		for (const id of trackedIds) {
			if (openIds.has(id)) continue;
			const p = await pbShow(pi, id);
			if (p) resolved.push(p);
		}

		const priorityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, none: 4 };
		resolved.sort((a, b) => {
			const aOpen = a.status !== "closed" ? 0 : 1;
			const bOpen = b.status !== "closed" ? 0 : 1;
			if (aOpen !== bOpen) return aOpen - bOpen;
			return (priorityOrder[a.priority] ?? 4) - (priorityOrder[b.priority] ?? 4);
		});

		const changed =
			pebbles.length !== resolved.length ||
			pebbles.some((p, i) => p.id !== resolved[i]?.id || p.status !== resolved[i]?.status || p.assignee !== resolved[i]?.assignee);

		pebbles = resolved;
		return changed;
	}

	function persistState(): void {
		pi.appendEntry("pebble-tracked", { ids: [...trackedIds] });
	}

	function updateWidget(ctx: ExtensionContext): void {
		if (!ctx.hasUI) return;

		if (pebbles.length === 0) {
			ctx.ui.setWidget("pebbles", undefined);
			ctx.ui.setStatus("pebbles", undefined);
			return;
		}

		const done = pebbles.filter((p) => p.status === "closed").length;
		const total = pebbles.length;
		const theme = ctx.ui.theme;

		// Footer status
		const icon =
			done === total ? theme.fg("success", "✓")
			: pebbles.some((p) => p.status === "in_progress") ? theme.fg("warning", "◐")
			: theme.fg("dim", "○");
		ctx.ui.setStatus("pebbles", `🪨 ${icon} ${theme.fg("dim", `${done}/${total}`)}`);

		// Widget
		ctx.ui.setWidget("pebbles", (_tui, theme) => {
			return buildWidget(theme, pebbles, done, total);
		});
	}

	// ── Events ──

	pi.on("session_start", async (_event, ctx) => {
		trackedIds = new Set();
		pebbles = [];

		const result = await pi.exec("pb", ["--version"], { timeout: 5000 });
		pbAvailable = result.code === 0;
		if (!pbAvailable) return;

		for (const entry of ctx.sessionManager.getBranch()) {
			if (entry.type === "custom" && (entry as any).customType === "pebble-tracked") {
				const ids = (entry as any).data?.ids as string[] | undefined;
				if (ids) trackedIds = new Set(ids);
			}
		}

		await refresh();
		updateWidget(ctx);
	});

	pi.on("session_tree", async (_event, ctx) => {
		trackedIds = new Set();
		pebbles = [];

		for (const entry of ctx.sessionManager.getBranch()) {
			if (entry.type === "custom" && (entry as any).customType === "pebble-tracked") {
				const ids = (entry as any).data?.ids as string[] | undefined;
				if (ids) trackedIds = new Set(ids);
			}
		}

		await refresh();
		updateWidget(ctx);
	});

	pi.on("turn_end", async (_event, ctx) => {
		if (!pbAvailable) return;
		const changed = await refresh();
		if (changed) {
			persistState();
			updateWidget(ctx);
		}
	});

	// System prompt nudge
	pi.on("before_agent_start", async (event) => {
		if (!pbAvailable) return;

		const identity = AGENT_NAME ? `\nYou are agent "${AGENT_NAME}". ` : "\n";

		const open = pebbles.filter((p) => p.status !== "closed");
		const pebbleState =
			open.length > 0
				? `\n\nYour current open pebbles:\n${open.map((p) => {
					const assignee = p.assignee ? ` (claimed by ${p.assignee})` : "";
					return `- [${p.status}] ${p.id} ${p.title}${assignee}`;
				}).join("\n")}\n\nWork through these before creating new ones.`
				: "";

		return {
			systemPrompt:
				event.systemPrompt +
				`

## Task Tracking
${identity}
This project uses \`pb\` for task tracking (see pebble skill for full CLI reference). For non-trivial multi-step work:

1. **Plan** — \`pb create "short task description"\` for each step
2. **Claim** — \`pb claim <id>\` before starting a task (coordinates with other agents)
3. **Close** — \`pb close <id>\` when done
4. **Check** — \`pb ready\` to see unblocked, unclaimed tasks

Skip pebbles for trivial single-step tasks. Keep titles short and actionable.${pebbleState}`,
		};
	});

	// /pebbles command
	pi.registerCommand("pebbles", {
		description: "Show pebbles tracked in this session",
		handler: async (_args, ctx) => {
			await refresh();

			if (pebbles.length === 0) {
				ctx.ui.notify("No pebbles in this session.", "info");
				return;
			}

			if (!ctx.hasUI) {
				const done = pebbles.filter((p) => p.status === "closed").length;
				ctx.ui.notify(`Pebbles: ${done}/${pebbles.length} complete`, "info");
				return;
			}

			await ctx.ui.custom<void>((_tui, theme, _kb, done) => {
				return new PebbleListComponent(pebbles, theme, () => done());
			});
		},
	});
}

// ── Widget builder ──────────────────────────────────────────

function buildWidget(theme: Theme, pebbles: Pebble[], done: number, total: number): Box {
	const allDone = done === total && total > 0;
	const barWidth = 16;

	// Header line: icon + title + spacer + count
	const countText = allDone
		? theme.fg("success", theme.bold(`${done}/${total} ✓`))
		: theme.fg("dim", `${done}/${total}`);
	const header = theme.bold(theme.fg("accent", "🪨 Pebbles")) + "  " + countText;

	// Progress bar
	const bar = progressBar(done, total, barWidth, theme);

	// Task lines
	const tasks: string[] = [];
	for (const p of pebbles) {
		let marker: string;
		let title: string;

		if (p.status === "closed") {
			marker = theme.fg("success", "✓");
			title = theme.fg("dim", p.title);
		} else if (p.status === "in_progress") {
			marker = theme.fg("warning", "◐");
			title = p.title;
		} else {
			marker = theme.fg("dim", "○");
			title = p.title;
		}

		let line = `${marker}  ${title}`;

		if (p.assignee) {
			line += "  " + theme.fg("muted", theme.italic(p.assignee));
		}

		tasks.push(line);
	}

	const content = [header, bar, "", ...tasks].join("\n");
	const text = new Text(content, 0, 0);

	const box = new Box(
		1, // paddingX
		0, // paddingY
		(s: string) => theme.bg("toolSuccessBg", s),
	);
	box.addChild(text);
	return box;
}
