# ProjectMind MCP

ProjectMind gives coding agents a local record of decisions, tasks and session notes. Use it to answer questions like “Why did we choose SQLite?” or “Which task was in progress when I stopped?”

The TypeScript server communicates over MCP stdio. It reads a project's `PROJECT.md` and stores records in SQLite. Each project has its own database by default.

## Run from source

Use Node.js 26 with SQLite FTS5 and pnpm. From `packages/projectmind` in the devkit-mcp checkout, install dependencies and test the server.

```sh
pnpm install --frozen-lockfile
pnpm test
```

Configure your client to run `node` with the absolute path to `server.ts`. Set `PROJECTMIND_ROOT` to an existing directory. For example, in a Codex project's `.codex/config.toml`, replace both paths below.

```toml
[mcp_servers.projectmind]
command = "node"
args = ["/absolute/path/to/devkit-mcp/packages/projectmind/server.ts"]

[mcp_servers.projectmind.env]
PROJECTMIND_ROOT = "/absolute/path/to/your-project"
```

Write a short overview in `PROJECT.md` in the selected project. Add `.projectmind/` to that project's `.gitignore` to keep local records out of commits. Start a new session with the configuration enabled.

## Try a handoff

1. Ask your agent to call `get_project_context`. Check the overview before saving records.
2. Ask it to create a task called “Verify ledger totals”, set the status to `in_progress` and save a session with the next step “Compare the two balances”.
3. Start a fresh session using the same project and database. Ask the agent to call `generate_handoff` and report the unfinished task ID, status and next step.

To check earlier sessions, use `list_sessions`. When you finish the task, call `update_task` with its ID and status `done`.

## Install a local build

If you prefer an executable, follow the [development steps](#development) to pack the current build. From a separate npm project, install the local tarball using its absolute path.

```sh
npm install --omit=dev /absolute/path/to/projectmind-mcp-0.2.0.tgz
```

For this installation, use the executable and project working directory in your client configuration.

```toml
[mcp_servers.projectmind]
command = "/absolute/path/to/your-project/node_modules/.bin/projectmind-mcp"
cwd = "/absolute/path/to/your-project"
```

## Project and storage settings

| Setting | Behavior |
| --- | --- |
| Installed executable | Uses its working directory as the default project root. |
| Source checkout | `node server.ts` defaults to the directory containing that file. |
| `PROJECTMIND_ROOT` | Selects an existing project directory. Relative values resolve from the launch directory. The overview is read from this root on each request. |
| `PROJECTMIND_DB_PATH` | Overrides the database file. The default is `<project-root>/.projectmind/projectmind.sqlite`. |

ProjectMind creates the database directory and applies pending migrations at startup. Existing records and links stay in place. The engineering-knowledge migration gives older decisions the status `accepted` and indexes existing knowledge and decisions for full-text search. To carry records to another machine, close the servers using the project and copy the database directory, including SQLite sidecar files if present. Use the same project root or an explicit database path when starting the next session.

## MCP interface

Choose from 24 tools, two resources and two prompts.

| Purpose | Tools |
| --- | --- |
| Project context and handoffs | `get_project_context`, `get_module_context`, `generate_handoff` |
| Notes and standards | `save_knowledge`, `get_knowledge`, `update_knowledge`, `delete_knowledge`, `get_coding_standards` |
| Search and links | `search_knowledge`, `search_engineering_knowledge`, `link_knowledge`, `get_related_context` |
| Decisions and bugs | `record_decision`, `get_decision`, `update_decision`, `list_decisions`, `record_bug` |
| Tasks and sessions | `create_task`, `update_task`, `list_tasks`, `get_pending_tasks`, `save_session`, `get_last_session`, `list_sessions` |

Use `search_knowledge` for literal substrings in notes and standards. Use `search_engineering_knowledge` for ranked word matches across notes, standards, and architectural decisions. Read `projectmind://project/overview` for Markdown or `projectmind://project/decisions` for the JSON decision log. The `draft_decision` prompt takes a `topic`. The `review_decisions` prompt includes the current decision log.

## Errors and troubleshooting

For a ProjectMind tool failure, inspect `isError` and `structuredContent.error.code`. The `content` array also contains a readable text message. SDK argument validation and MCP protocol failures follow the SDK's response formats. Fatal startup failures exit nonzero and write a JSON diagnostic to stderr.

| Code | What to check |
| --- | --- |
| `NOT_FOUND` | Look up the ID in the current project and confirm its record type. |
| `INVALID_OPERATION` | Supply at least one field for an update or choose distinct endpoints for a knowledge link. |
| `OVERVIEW_MISSING` | Create `PROJECT.md` at the path in the error. Database-only tools still work. |
| `INVALID_PROJECT_ROOT` | Check the client's working directory and the value of `PROJECTMIND_ROOT`. |
| `STORAGE_ERROR` | Check the database directory, write permissions, available disk space, and SQLite/FTS5 support. |
| `INTERNAL_ERROR` | Record the tool name and request that produced the unexpected error for a bug report. |

A running server may appear quiet when launched by hand. It waits for MCP requests on stdin. To diagnose a connection issue, inspect the client's configured executable and working directory. The client starts the server itself.

## Development

From `packages/projectmind` in the devkit-mcp checkout, use Node.js 26 and the package's pinned pnpm version.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm build
mkdir -p release
npm pack --pack-destination release
```

To exercise a packed build, install its tarball into a disposable npm project containing a `PROJECT.md`. From the source package directory, run `node scripts/check-installed.mjs /absolute/path/to/disposable-project`. The check opens two stdio sessions and writes sample records in the disposable project.

The package is licensed under ISC. See [LICENSE](LICENSE).
