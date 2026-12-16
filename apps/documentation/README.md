# devkit-mcp setup and usage

RepoLens maps codebases, ProjectMind keeps project context across sessions, and TaskMesh runs a Redis-backed job queue prototype.

| Tool | What it does |
| --- | --- |
| [RepoLens](../../packages/repolens/README.md) | Builds a local Markdown guide and a searchable HTML file tree with JavaScript and TypeScript import links. |
| [ProjectMind](../../packages/projectmind/README.md) | Runs a local MCP server over standard input and output. It reads a project's `PROJECT.md` and stores decisions, notes, tasks, bugs, and session summaries in SQLite. |
| [TaskMesh](../../packages/taskmesh/PROJECT.md) | Enqueues uppercase jobs with BullMQ and checks their status in Redis. The current milestone covers the producer and status CLI. Implementing the worker is the next milestone. |

## Prerequisites

- Node.js 26 and pnpm. ProjectMind pins pnpm 12.26.0 in its package manifest.
- Docker with the Compose plugin to run the Redis instance supplied with TaskMesh. ProjectMind and the automated tests run without Redis.

## Explore a directory with RepoLens

From the toolkit root, install the scanner and point it at a project.

```sh
(cd packages/repolens && pnpm install --frozen-lockfile)
pnpm onboard ./packages/projectmind --out ./repolens-report
pnpm dash
```

`pnpm dash` opens the local HTML in your default browser. If you chose another output directory, pass it to `pnpm dash --out <folder>`. Use the reading path to step through entry points, follow the arrows to other files and search for named exports. Read `ONBOARDING.md` in the same directory for package scripts, the directory guide and a full file index. Use `--force` only to replace an existing report pair.

## Set up and run ProjectMind

For the packaged executable, follow the [local tarball installation and Codex walkthrough](../../packages/projectmind/README.md).

For a source checkout, from the repository root install ProjectMind's dependencies and run its MCP integration tests.

```sh
(cd packages/projectmind && pnpm install --frozen-lockfile && pnpm test)
```

To use ProjectMind with any coding agent that supports stdio MCP servers, configure the agent to launch `node` with the absolute path to `packages/projectmind/server.ts`. Set `PROJECTMIND_ROOT` to the project you want the server to serve. For example, from this repository's root, the equivalent launch command for TaskMesh is:

```sh
PROJECTMIND_ROOT="$PWD/packages/taskmesh" node "$PWD/packages/projectmind/server.ts"
```

For Codex, open TaskMesh as the workspace and use its [project-local MCP configuration](../../packages/taskmesh/.codex/config.toml). Update `args`, `cwd`, and `PROJECTMIND_ROOT` to match the absolute paths in your checkout.

| Setting | Behavior |
| --- | --- |
| `PROJECTMIND_ROOT` | Selects an existing project directory. Relative paths resolve from the MCP process's working directory. When omitted, the server uses its own directory. |
| `<project-root>/PROJECT.md` | Supplies the overview for `get_project_context` and `generate_handoff`. You can still save records if the overview file is missing. |
| `PROJECTMIND_DB_PATH` | Overrides the database location only. The default is `<project-root>/.projectmind/projectmind.sqlite`. The default database is Git-ignored and contains the local handoff records. |

### MCP tools

| Use | Tools |
| --- | --- |
| Read project context and prepare a handoff | `get_project_context`, `get_module_context`, `generate_handoff` |
| Create, read, edit, and delete notes and standards | `save_knowledge`, `get_knowledge`, `update_knowledge`, `delete_knowledge` |
| Search and link knowledge | `search_engineering_knowledge`, `search_knowledge`, `get_coding_standards`, `link_knowledge`, `get_related_context` |
| Track decisions and bugs | `record_decision`, `get_decision`, `update_decision`, `list_decisions`, `record_bug` |
| Track tasks and sessions | `create_task`, `update_task`, `list_tasks`, `get_pending_tasks`, `save_session`, `get_last_session`, `list_sessions` |

The [ProjectMind engineering knowledge guide](../../packages/projectmind/PROJECT.md#engineering-knowledge) lists the decision statuses, searchable fields, MCP resource URIs, and reusable prompts.

## Run TaskMesh

From the repository root:

```sh
cd packages/taskmesh
pnpm install --frozen-lockfile
pnpm test
docker compose up -d redis
job_id="$(pnpm --silent run enqueue 'hello taskmesh')"
pnpm run status "$job_id"
```

TaskMesh uses the `taskmesh` queue and defaults to `redis://127.0.0.1:6379`. Set `REDIS_URL` on both CLI invocations to use another Redis instance. The status command prints JSON with the job ID, state, and result. Expect `waiting` in the current producer-only milestone. Keep the Redis volume to retain the queued job for the handoff.

## Try a two-session handoff

1. In the first coding session, open TaskMesh with ProjectMind connected. Enqueue a job and verify its status. Ask the agent to record the job ID, the status command, and the next task in ProjectMind.
2. In a fresh session with the same project root, ask “Resume TaskMesh using ProjectMind.” Use `generate_handoff` to recover the job ID and the next task. The [TaskMesh project guide](../../packages/taskmesh/PROJECT.md) describes the worker milestone and how to verify the original job returns `HELLO TASKMESH` once the worker is implemented.

## Tests

Run all three suites from the repository root after installing dependencies.

```sh
pnpm test
```

ProjectMind tests exercise the MCP server over stdio, including SQLite persistence and project isolation. TaskMesh tests cover the job payload and Redis connection options. Use the enqueue and status commands above to check the live queue.
