# devkit-mcp setup and usage

Run these examples from the repository root in a POSIX shell. Use Node.js 26 and pnpm 12.26.0. Install the packages you plan to use.

[RepoLens](#explore-a-directory-with-repolens) · [ProjectMind](#set-up-and-run-projectmind) · [TaskMesh](#run-taskmesh) · [Tests](#tests)

## Explore a directory with RepoLens

Try the scanner on ProjectMind. You only need RepoLens dependencies for this example.

```sh
(cd packages/repolens && pnpm install --frozen-lockfile)
pnpm onboard ./packages/projectmind
pnpm dash
```

Search for `registerWorkflowTools` and select `src/tools/workflow.ts`. Read **Imported by** to find the server registration and **Imports** to follow the code into storage. In `repolens-report/ONBOARDING.md`, look up the same file to find its named exports and line numbers.

Run `pnpm repolens impact packages/repolens/src/imports.ts` from the root. Try `tests` for related tests or `why apps/cli/index.ts packages/repolens/src/imports.ts` for a shortest path.

Use `pnpm repolens doctor` to check import cycles, unresolved paths and unused code candidates.

At the Git root use `pnpm repolens diff --staged`, `pnpm repolens compare main HEAD` or `pnpm repolens hotspots --since 30d`.

For a live architecture map, run `pnpm repolens watch .` and open the printed URL.

Generate assistant context with `pnpm repolens context packages/repolens/src --budget 4000`. To connect an MCP client from source, use `node` with absolute paths in `["/path/to/devkit-mcp/apps/cli/index.ts", "mcp", "/path/to/project"]`.

Try `pnpm repolens --help` for the full CLI. Run `pnpm repolens export --format json` for the versioned graph. See [project settings and exit codes](../../packages/repolens/README.md#configure-checks-and-ci) before enabling `doctor --ci`.

For another output folder, use `pnpm onboard ./packages/projectmind --out ./projectmind-guide` followed by `pnpm dash ./projectmind-guide`. Pass `--force` to `onboard` when you want to replace both reports. See [RepoLens](../../packages/repolens/README.md) for scan limits and privacy.

## Set up and run ProjectMind

Install the server dependencies. Use the paths printed below in your MCP client configuration.

```sh
(cd packages/projectmind && pnpm install --frozen-lockfile)
printf '%s\n' "$PWD/packages/projectmind/server.ts" "$PWD"
```

For a client that supports MCP over standard input and output, use `node` as the command, the absolute server path as its argument and the project you want to remember as `PROJECTMIND_ROOT`. For example, to serve devkit-mcp itself, use the following Codex configuration in `.codex/config.toml`. Replace both example paths.

```toml
[mcp_servers.projectmind]
command = "node"
args = ["/absolute/path/to/devkit-mcp/packages/projectmind/server.ts"]

[mcp_servers.projectmind.env]
PROJECTMIND_ROOT = "/absolute/path/to/devkit-mcp"
```

Start a new session with the configuration enabled. Ask the agent to call `get_project_context` and check that the overview matches the intended project. The source server defaults to its own package directory if you omit `PROJECTMIND_ROOT`. The [installed executable](../../packages/projectmind/README.md#install-a-local-build) defaults to the client's working directory.

| Path | Purpose |
| --- | --- |
| `<project-root>/PROJECT.md` | Write the overview here. Without it, you can save records, but overview reads and handoffs fail. |
| `<project-root>/.projectmind/projectmind.sqlite` | Default database for this project. Keep `.projectmind/` out of version control. |
| `PROJECTMIND_DB_PATH` | Override the database file without changing the overview. Check this setting if a session shows unexpected records. |

### MCP tools

| Task | Tools to try |
| --- | --- |
| Get oriented | `get_project_context`, `get_module_context` |
| Save and find a design choice | `record_decision`, `search_engineering_knowledge`, `get_decision` |
| Resume unfinished work | `create_task`, `update_task`, `save_session`, `generate_handoff` |

See the [complete interface](../../packages/projectmind/README.md#mcp-interface) and [decision workflow](../../packages/projectmind/PROJECT.md#engineering-knowledge).

## Run TaskMesh

Use Docker Compose for a local Redis instance on port 6379. If you have the standalone Compose executable, substitute `docker-compose` for `docker compose`.

```sh
(cd packages/taskmesh && pnpm install --frozen-lockfile)
docker compose -f packages/taskmesh/compose.yaml up -d redis
docker compose -f packages/taskmesh/compose.yaml exec -T redis redis-cli ping
```

Wait for `PONG`. Send a job and read its status from that same local Redis database.

```sh
(
  export REDIS_URL=redis://127.0.0.1:6379
  job_id="$(pnpm --silent run enqueue 'hello taskmesh')" &&
    pnpm --silent run status "$job_id"
)
```

Keep the ID from the JSON response. Expect `waiting` on an instance without a worker. See [TaskMesh](../../packages/taskmesh/README.md) for connection settings and shutdown.

## Try a two-session handoff

1. Open `packages/taskmesh` as your project. Check the absolute paths in its [sample configuration](../../packages/taskmesh/.codex/config.toml) against your checkout. Set `PROJECTMIND_ROOT` to the TaskMesh directory.
2. After enqueueing a job, give the agent the returned ID. Ask it to create a task to process that job and save a session with the ID, status command and next step.
3. Start a fresh session with the same ProjectMind database. Ask for `generate_handoff` and compare the job ID with the original. Run `pnpm status <job-id>` against the same Redis database.

ProjectMind stores the checkpoint. Redis stores the job. Keep the Redis volume if you want to continue with the [worker milestone](../../packages/taskmesh/PROJECT.md#chat-b--resume-and-process).

## Tests

After [installing all three packages](../../README.md#contributing), run `pnpm test` from the repository root. For one package, change into its directory and run `pnpm test` there.

The combined suite exercises MCP sessions, SQLite migrations, report generation and CLI behavior. TaskMesh tests check payloads and connection settings. Use the [live queue example](#run-taskmesh) to check Redis connectivity.
