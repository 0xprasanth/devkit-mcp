# devkit-mcp

Use **RepoLens** to find your way around an unfamiliar codebase. Save the decisions you make along the way with **ProjectMind**, then pick up the work in a fresh coding session.

[Quick start](#quick-start) · [Setup guide](apps/documentation/README.md) · [Contributing](#contributing)

![RepoLens showing the three files that import analyze.ts and the two local modules it imports](docs/images/repolens.png)

## Quick start

Use Node.js 26 and pnpm. From the repository root, install RepoLens and explore this checkout.

```sh
(cd packages/repolens && pnpm install --frozen-lockfile)
pnpm onboard .
pnpm dash
```

Use `pnpm repolens impact packages/repolens/src/imports.ts` to trace a change or `pnpm repolens watch .` for a live architecture map. See the [command reference](packages/repolens/README.md#commands) for Git comparisons, CI and read-only MCP tools.

Search for `analyze.ts` to reproduce the view above. Follow `scan.ts` to see which files RepoLens reads, or open `imports.ts` to see how it resolves modules.

To explore another project, pass its directory and choose a folder for the reports.

```sh
pnpm onboard ../my-app --out ./my-app-guide
pnpm dash ./my-app-guide
```

You can read `ONBOARDING.md` in an editor or open `index.html` in a browser. Both work offline. RepoLens reads the target project without running its code. Review the [report contents](packages/repolens/README.md#scope-and-privacy) before sharing a guide.

## Choose a tool

| I want to… | Tool | What I get |
| --- | --- | --- |
| Find entry points and trace a change across files | [RepoLens](packages/repolens/README.md) | A suggested reading order, searchable file tree and JavaScript or TypeScript import map |
| Recover tasks and engineering decisions in another session | [ProjectMind](packages/projectmind/README.md) | A local Model Context Protocol (MCP) server with 24 tools, SQLite storage and full-text search |
| Queue a job and check its status | [TaskMesh](packages/taskmesh/README.md) | A BullMQ producer and status CLI backed by Redis. The worker is planned. |

Each package has its own dependencies and lockfile. You can use RepoLens without an MCP client. Only live TaskMesh commands need Redis.

## Try a session handoff

[Connect ProjectMind](apps/documentation/README.md#set-up-and-run-projectmind) to this checkout. In your first session, ask your agent to save the next task.

> Create a task to review how RepoLens handles ignored directories. Save a session with the next step to read `packages/repolens/src/scan.ts` and its tests.

Start another session with the same project root and database.

> Call `generate_handoff`. Which task ID should I pick up, and where should I start reading?

You can also [try a handoff with a queued job](apps/documentation/README.md#try-a-two-session-handoff).

## Contributing

Start with the [source and test map](AGENTS.md). From the repository root, install each package and run the combined suite.

```sh
(cd packages/projectmind && pnpm install --frozen-lockfile)
(cd packages/repolens && pnpm install --frozen-lockfile)
(cd packages/taskmesh && pnpm install --frozen-lockfile)
pnpm test
```

The tests use temporary projects and databases. You can run them without Redis or a desktop browser.

### Planned work

The [dashboard](apps/dashboard/README.md), [DBLens](packages/dblens/README.md), [DevCheck](packages/devcheck/README.md), [DocSync](packages/docsync/README.md) and [TraceLens](packages/tracelens/README.md) have design notes only. [Core](packages/core/README.md) reserves a place for shared code.
