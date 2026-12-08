# ProjectMind MCP

ProjectMind gives a coding agent a local project notebook. One session can save a decision, task, or checkpoint. A fresh session can search those records and recover the next step. The server communicates over MCP stdio and stores records in SQLite.

## Five-minute handoff with the local 0.2.0 candidate

1. Use Node.js 26 with SQLite and FTS5 support. In the project you want the agent to remember, install the local tarball. Substitute its absolute path. For a new npm project, run `npm init -y` first.

   ```sh
   npm install --omit=dev /absolute/path/to/projectmind-mcp-0.2.0.tgz
   ```

2. Write a brief overview in a file named `PROJECT.md` at the project root. For example, start it with `# Ledger` and a sentence explaining what the project does. Keep the generated `.projectmind/` directory out of version control if the records are private.

3. Add the following table to the project's `.codex/config.toml`, replacing both paths with absolute paths on your machine. Other MCP clients can use the same executable, working directory, and stdio transport.

   ```toml
   [mcp_servers.projectmind]
   command = "/absolute/path/to/project/node_modules/.bin/projectmind-mcp"
   cwd = "/absolute/path/to/project"
   ```

4. Open Codex in that project and trust the project to enable its local MCP configuration. Run `codex mcp get projectmind` from its directory to check the executable and working directory. Ask the agent, “Use ProjectMind to create a task called Verify ledger totals, mark it in progress, and save a session summary with checkpoint 47 and the next step Compare the two balances.” The agent uses `create_task`, `update_task`, and `save_session`.
5. Close the session. In a fresh chat with the same configuration, ask “Use `generate_handoff`. What was the checkpoint, which task is unfinished, and what is the next step?” The handoff includes the task ID for subsequent updates.

After public npm publication, the equivalent registry install command will be `npm install projectmind-mcp@0.2.0`.

## Project and storage settings

| Setting | Behavior |
| --- | --- |
| Installed executable | Uses its working directory as the default project root. |
| Source checkout | `node server.ts` defaults to the directory containing that file. |
| `PROJECTMIND_ROOT` | Selects an existing project directory. Relative values resolve from the launch directory. The overview is read from this root on each request. |
| `PROJECTMIND_DB_PATH` | Overrides the database file. The default is `<project-root>/.projectmind/projectmind.sqlite`. |

ProjectMind creates the database directory and applies pending migrations at startup. The existing ProjectMind tables are adopted in place. The engineering-knowledge migration gives older decisions the status `accepted` and indexes existing knowledge and decisions for full-text search. To carry records to another machine, close the servers using the project and copy the database directory, including SQLite sidecar files if present. Use the same project root or an explicit database path when starting the next session.

## MCP interface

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
pnpm build
mkdir -p release
npm pack --pack-destination release
```

To exercise a packed build, install its tarball into a disposable npm project containing a `PROJECT.md`. From the source package directory, run `node scripts/check-installed.mjs /absolute/path/to/disposable-project`. The check opens two stdio sessions and writes sample records in the disposable project.

The package is licensed under ISC. See [LICENSE](LICENSE).
