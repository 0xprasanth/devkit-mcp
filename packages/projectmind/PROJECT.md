# ProjectMind

ProjectMind is a local MCP server written in TypeScript.
For installation, MCP client setup, and the public error contract, see the [package README](README.md). Run the source server from the package directory with `node server.ts`.

## Serve a second repository

Set the root to an existing project directory when launching this stdio server. For example, with Node.js 26 and dependencies installed:

```sh
PROJECTMIND_ROOT=/work/TaskMesh node /path/to/devkit-mcp/packages/projectmind/server.ts
```

In your coding agent's MCP configuration, use the same command, script argument, and environment variable. Prefer absolute paths. Relative roots resolve from the server's launch directory. With the setting omitted, ProjectMind uses the directory containing the server.

Write the project's overview in `/work/TaskMesh/PROJECT.md`. ProjectMind reads it for context and handoffs and creates `/work/TaskMesh/.projectmind/projectmind.sqlite` for records. Set `PROJECTMIND_DB_PATH` to use a different database file. If the overview file is missing, the context and handoff tools report its expected path. You can already save tasks and notes.

## SQLite migrations

The server applies pending Drizzle migrations at startup. The initial migration adopts existing ProjectMind tables and preserves their records and links. To migrate a project explicitly, run `PROJECTMIND_ROOT=/work/TaskMesh pnpm db:migrate` from the ProjectMind directory. The command honors `PROJECTMIND_DB_PATH` as well.

After editing `src/storage/schema.ts`, run `pnpm db:generate`. Review the generated SQL and commit the migration and its snapshot together.

## Try a handoff

Open Codex from `packages/taskmesh` to use its project-local MCP configuration. Run `codex mcp get projectmind` there to inspect the server path and `PROJECTMIND_ROOT`. Both sessions must use the same project and database.

1. In the first session, ask the agent to create a task with `create_task`, mark it `in_progress` with `update_task`, and use `save_session` to record a specific checkpoint and next step. Close the session.
2. Start a fresh Codex session and ask, “Use ProjectMind to recover the checkpoint, the next step, and the unfinished task ID and status.” Compare its answer with the first session. The `generate_handoff` response includes each pending task’s ID so the agent can update it directly.
3. After completing the work, use `update_task` with status `done`. Use `list_tasks` to see completed and unfinished work, optionally filtered by status and module. Use `list_sessions` to retrieve recent summaries and next steps, newest first (default 20, maximum 100).

## Engineering knowledge

Use `record_decision` to save an architectural decision record (ADR) with a title and rationale. Optional fields are module, context, consequences, and status. Existing decisions and new records without an explicit status are accepted. Use `proposed`, `accepted`, `rejected`, or `superseded` to describe the decision. Read it with `get_decision` and change individual fields with `update_decision`. Its ID and links persist through edits.

`search_engineering_knowledge` finds notes, standards, and decisions containing all the words in a query. It searches titles and bodies, including decision rationale, context, and consequences. SQLite FTS5 ranks title matches more heavily and returns each match's type, ID, title, module, and excerpt. Results default to 20 and can be limited to 1–100. For literal substrings in notes and standards, use `search_knowledge`.

| MCP interface | Name | Use |
| --- | --- | --- |
| Resource | `projectmind://project/overview` | Read the current project's Markdown overview. |
| Resource | `projectmind://project/decisions` | Read the current decision log as JSON, newest first. |
| Prompt | `draft_decision` | Supply a `topic` to prepare an ADR drafting request. |
| Prompt | `review_decisions` | Review accepted choices and open proposals using the attached project decision log. |

Prompt retrieval is read-only. Use the decision tools to save or revise an ADR.
