# Pebble

A tiny, local-first issue tracker that lives right next to your code. No servers, no accounts, no network -- just a SQLite database in `.pebble/` and a fast CLI called `pb`.

Think of it as git for your todos.

## Install

```bash
git clone https://github.com/RyanWillie/Pebble.git
cd Pebble
./install.sh
```

This compiles a single `pb` binary to `/usr/local/bin`. Requires [Bun](https://bun.sh).

## 30-second tour

```bash
pb init                                  # set up tracking in your project
pb create "Fix the login timeout" -p high -t bug
pb create "Add dark mode" -t feature -l ui
pb list                                  # see what's open
pb claim a3f                             # grab an issue (short IDs work)
pb close a3f -r "Fixed in auth.ts"       # done
```

## Commands

| Command | What it does |
|---------|-------------|
| `pb init` | Initialize tracking in the current project |
| `pb create <title>` | Create an issue with priority, type, labels, assignee |
| `pb list` | List open issues, filterable by status/priority/type/label |
| `pb show <id>` | Full issue details with history and dependencies |
| `pb update <id>` | Change title, priority, status, assignee, etc. |
| `pb close <id>` | Close an issue with an optional reason |
| `pb claim <id>` | Set status to in_progress (with optional `-a name`) |
| `pb search <query>` | Full-text search across all issues |
| `pb dep add <A> <B>` | Mark A as blocking B |
| `pb ready` | Show unblocked issues, sorted by priority |
| `pb tree` | Display the full issue hierarchy |
| `pb label add <id> <n>` | Tag issues with labels |

Every command supports `--json` for scripting.

## Issue IDs

IDs are 8-character hex strings. Use any unique prefix to reference them, just like git short hashes:

```bash
pb show a3f2     # matches a3f2b1c9
pb close a3      # works if only one ID starts with "a3"
```

## Dependencies

Issues can block each other. Pebble prevents circular dependencies and tracks what's actually ready to work on:

```bash
pb dep add <auth-id> <dashboard-id>    # auth blocks dashboard
pb dep add <auth-id> <dashboard-id> -k related   # or just mark as related
pb ready                                # what can I work on right now?
```

## Parent/child hierarchy

Organize work into epics, features, and tasks:

```bash
pb create "v2 Launch" -t epic
pb create "New onboarding flow" -t feature --parent a3f
pb create "Write welcome email" --parent b7c
pb tree                                 # see the full hierarchy
```

```
a3f2b1c9  [epic]  v2 Launch
├── b7c4e8a1  [feature]  New onboarding flow
│   └── d9f1a2b3  [task]  Write welcome email
```

## AI-friendly

Run `pb init` and Pebble generates an agent skill file that teaches AI coding assistants how to use it. Works with Claude Code, Cursor, and any tool that reads `.agents/` or `.claude/` skill directories.

## Tech

- **Runtime**: [Bun](https://bun.sh)
- **Storage**: SQLite with FTS5 full-text search
- **CLI**: [Commander.js](https://github.com/tj/commander.js)
- **Tests**: 126 tests via `bun test`
- **Binary**: Single-file compiled executable

## License

MIT
