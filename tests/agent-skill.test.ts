import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync, readFileSync, mkdirSync, writeFileSync, existsSync, lstatSync, readlinkSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { installAgentSkill } from "../src/services/agent-skill";

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "pebble-test-"));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

// ─── SKILL.md generation ────────────────────────────────────

describe("SKILL.md generation", () => {
  test("creates .agents/skills/pebble/SKILL.md", () => {
    installAgentSkill(tempDir);

    const skillPath = join(tempDir, ".agents", "skills", "pebble", "SKILL.md");
    expect(existsSync(skillPath)).toBe(true);
  });

  test("SKILL.md has YAML frontmatter with name and description", () => {
    installAgentSkill(tempDir);

    const content = readFileSync(
      join(tempDir, ".agents", "skills", "pebble", "SKILL.md"),
      "utf-8"
    );
    expect(content).toStartWith("---\n");
    expect(content).toContain("name:");
    expect(content).toContain("description:");
  });

  test("SKILL.md documents all core commands", () => {
    installAgentSkill(tempDir);

    const content = readFileSync(
      join(tempDir, ".agents", "skills", "pebble", "SKILL.md"),
      "utf-8"
    );
    const commands = ["pb create", "pb list", "pb show", "pb update", "pb close", "pb search", "pb dep", "pb label", "pb ready"];
    for (const cmd of commands) {
      expect(content).toContain(cmd);
    }
  });

  test("SKILL.md mentions --json flag", () => {
    installAgentSkill(tempDir);

    const content = readFileSync(
      join(tempDir, ".agents", "skills", "pebble", "SKILL.md"),
      "utf-8"
    );
    expect(content).toContain("--json");
  });

  test("skips SKILL.md if it already exists", () => {
    const skillDir = join(tempDir, ".agents", "skills", "pebble");
    mkdirSync(skillDir, { recursive: true });
    writeFileSync(join(skillDir, "SKILL.md"), "# Custom content\n");

    installAgentSkill(tempDir);

    const content = readFileSync(join(skillDir, "SKILL.md"), "utf-8");
    expect(content).toBe("# Custom content\n");
  });
});

// ─── AGENTS.md generation ───────────────────────────────────

describe("AGENTS.md generation", () => {
  test("creates AGENTS.md when it does not exist", () => {
    installAgentSkill(tempDir);

    const agentsPath = join(tempDir, "AGENTS.md");
    expect(existsSync(agentsPath)).toBe(true);
  });

  test("AGENTS.md mentions Pebble and points to SKILL.md", () => {
    installAgentSkill(tempDir);

    const content = readFileSync(join(tempDir, "AGENTS.md"), "utf-8");
    expect(content).toContain("Pebble");
    expect(content).toContain(".agents/skills/pebble/SKILL.md");
  });

  test("appends to existing AGENTS.md", () => {
    writeFileSync(join(tempDir, "AGENTS.md"), "# Project Agents\n\nExisting content.\n");

    installAgentSkill(tempDir);

    const content = readFileSync(join(tempDir, "AGENTS.md"), "utf-8");
    expect(content).toStartWith("# Project Agents\n\nExisting content.\n");
    expect(content).toContain("Pebble");
  });

  test("does not duplicate Pebble section if already mentioned", () => {
    const existing = "# Agents\n\n## Issue Tracking\n\nThis project uses Pebble for tracking.\n";
    writeFileSync(join(tempDir, "AGENTS.md"), existing);

    installAgentSkill(tempDir);

    const content = readFileSync(join(tempDir, "AGENTS.md"), "utf-8");
    expect(content).toBe(existing);
  });
});

// ─── Return value ───────────────────────────────────────────

describe("installAgentSkill return value", () => {
  test("returns object indicating what was created", () => {
    const result = installAgentSkill(tempDir);
    expect(result).toHaveProperty("skillCreated", true);
    expect(result).toHaveProperty("agentsMdUpdated", true);
  });

  test("reports skillCreated=false when skipped", () => {
    const skillDir = join(tempDir, ".agents", "skills", "pebble");
    mkdirSync(skillDir, { recursive: true });
    writeFileSync(join(skillDir, "SKILL.md"), "existing");

    const result = installAgentSkill(tempDir);
    expect(result.skillCreated).toBe(false);
  });

  test("reports agentsMdUpdated=false when already mentions Pebble", () => {
    writeFileSync(join(tempDir, "AGENTS.md"), "Uses Pebble for issues.\n");

    const result = installAgentSkill(tempDir);
    expect(result.agentsMdUpdated).toBe(false);
  });
});

// ─── Claude Code symlink ────────────────────────────────────

describe("Claude Code symlink", () => {
  test("creates .claude/skills/pebble/ as a symlink to .agents/skills/pebble/", () => {
    installAgentSkill(tempDir);

    const claudeSkillPath = join(tempDir, ".claude", "skills", "pebble");
    expect(existsSync(claudeSkillPath)).toBe(true);
    expect(lstatSync(claudeSkillPath).isSymbolicLink()).toBe(true);
  });

  test("symlink resolves to the .agents/skills/pebble/ directory", () => {
    installAgentSkill(tempDir);

    const claudeSkillPath = join(tempDir, ".claude", "skills", "pebble");
    const target = readlinkSync(claudeSkillPath);
    // Should be a relative path pointing to ../../.agents/skills/pebble
    expect(target).toContain(".agents/skills/pebble");
  });

  test("SKILL.md is readable through the symlink", () => {
    installAgentSkill(tempDir);

    const content = readFileSync(
      join(tempDir, ".claude", "skills", "pebble", "SKILL.md"),
      "utf-8"
    );
    expect(content).toStartWith("---\n");
    expect(content).toContain("name: pebble");
  });

  test("skips symlink if .claude/skills/pebble/ already exists", () => {
    const claudeDir = join(tempDir, ".claude", "skills", "pebble");
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(join(claudeDir, "SKILL.md"), "# Custom Claude skill\n");

    installAgentSkill(tempDir);

    // Should not replace the existing directory with a symlink
    expect(lstatSync(claudeDir).isSymbolicLink()).toBe(false);
    const content = readFileSync(join(claudeDir, "SKILL.md"), "utf-8");
    expect(content).toBe("# Custom Claude skill\n");
  });

  test("return value includes claudeSymlinkCreated", () => {
    const result = installAgentSkill(tempDir);
    expect(result).toHaveProperty("claudeSymlinkCreated", true);
  });

  test("reports claudeSymlinkCreated=false when skipped", () => {
    const claudeDir = join(tempDir, ".claude", "skills", "pebble");
    mkdirSync(claudeDir, { recursive: true });

    const result = installAgentSkill(tempDir);
    expect(result.claudeSymlinkCreated).toBe(false);
  });
});
