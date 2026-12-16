# devkit-mcp

A modular developer toolkit. [ProjectMind](packages/projectmind/README.md) gives coding agents persistent project context through MCP. [TaskMesh](packages/taskmesh/PROJECT.md) enqueues jobs and checks their status in Redis.

For feature work, start with [AGENTS.md](AGENTS.md). It maps changes to source files, package guides and tests. [PROJECT.md](PROJECT.md) covers repository-wide session handoffs.

| Directory | Purpose |
| --- | --- |
| `packages/projectmind/`, `packages/taskmesh/` | Independently runnable capabilities, each with its own dependencies and tests |
| `packages/core/` | Reserved for shared code |
| `packages/repolens/`, `docsync/`, `dblens/`, `devcheck/`, `tracelens/` under `packages/` | Upcoming capabilities |
| `apps/cli/` | Command-line entry point for TaskMesh |
| `apps/dashboard/` | Upcoming dashboard |
| [apps/documentation/](apps/documentation/README.md) | Installation, MCP configuration, CLI usage, and the two-session handoff |
| `tests/` | Runs the package suites together |

With Node.js 26 and pnpm, run these commands from the repository root.

```sh
(cd packages/projectmind && pnpm install --frozen-lockfile)
(cd packages/taskmesh && pnpm install --frozen-lockfile)
pnpm test
```

To enqueue a job and check its status from the root, start Redis and run the CLI.

```sh
docker compose -f packages/taskmesh/compose.yaml up -d redis
job_id="$(pnpm --silent run enqueue 'hello taskmesh')"
pnpm run status "$job_id"
```
