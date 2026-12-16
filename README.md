# devkit-mcp

A modular developer toolkit. [RepoLens](packages/repolens/README.md) turns a project directory into an onboarding guide and an interactive code map. [ProjectMind](packages/projectmind/README.md) gives coding agents persistent project context through MCP. [TaskMesh](packages/taskmesh/PROJECT.md) enqueues jobs and checks their status in Redis.

For feature work, start with [AGENTS.md](AGENTS.md). It maps changes to source files, package guides and tests. [PROJECT.md](PROJECT.md) covers repository-wide session handoffs.

| Directory | Purpose |
| --- | --- |
| `packages/projectmind/`, `packages/repolens/`, `packages/taskmesh/` | Independently runnable capabilities, each with its own dependencies and tests |
| `packages/core/` | Reserved for shared code |
| `docsync/`, `dblens/`, `devcheck/`, `tracelens/` under `packages/` | Upcoming capabilities |
| `apps/cli/` | Command-line entry point for RepoLens and TaskMesh |
| `apps/dashboard/` | Upcoming dashboard |
| [apps/documentation/](apps/documentation/README.md) | Installation, MCP configuration, CLI usage, and the two-session handoff |
| `tests/` | Runs the package suites together |

## Explore a codebase

With Node.js 26 and pnpm, run these commands from the toolkit root. Replace `.` with a directory to explore another project.

```sh
(cd packages/repolens && pnpm install --frozen-lockfile)
pnpm onboard .
pnpm dash
```

`pnpm dash` opens `repolens-report/index.html` in your default browser. For a custom output folder, use `pnpm dash ./my-guide`. Read `ONBOARDING.md` in the same folder for the written guide. Use `pnpm onboard` with `--force` to regenerate existing reports.

## Run all tests

After installing RepoLens, install the other packages and run the combined suite.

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
