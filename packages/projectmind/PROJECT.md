# ProjectMind

ProjectMind is a local MCP server written in TypeScript.
Run the server from the project directory with `npx tsx server.ts`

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

1. In chat A, ask your agent to record a decision and its rationale, create a task, and save a session summary and next step.
2. Open chat B with the same project root and ask, “Resume this project using ProjectMind. What did we decide, and what should I do next?” Check the response against the decision and next step from chat A.
