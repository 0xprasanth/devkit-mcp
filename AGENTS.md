# Working on devkit-mcp

Start with `git status --short --branch`. Preserve existing edits. Pick the row that matches the request, then read the relevant guide section, implementation and closest test. Expand the search if the change crosses a boundary or the checkout disagrees with this map.

| Feature | Start here | Guide |
| --- | --- | --- |
| MCP tools, resources, prompts, handoffs | `packages/projectmind/server-runtime.ts` registers each group | [ProjectMind](docs/agents/projectmind.md) |
| SQLite, search, links, migrations | `packages/projectmind/src/storage/` and `packages/projectmind/drizzle/` | [Storage changes](docs/agents/projectmind.md#storage-changes) |
| Project selection, errors, installed executable | Under `packages/projectmind/`, see `resolve-project-paths.ts`, `src/errors.ts`, `bin/projectmind-mcp.js` | [Launch and packaging](docs/agents/projectmind.md#launch-and-packaging) |
| Codebase onboarding, file tree, import map | `apps/cli/index.ts` routes `onboard` and `dash` to `cli.ts` and `dash.ts` under `packages/repolens/src/` | [RepoLens](packages/repolens/README.md#implementation) |
| RepoLens npm releases | `.github/workflows/publish-repolens.yml` runs on pushes to `main-npm`. Version selection lives in `packages/repolens/scripts/prepare-release.mjs`. | [Release guide](packages/repolens/RELEASING.md) |
| Queue, Redis, planned worker | `apps/cli/index.ts` forwards queue commands to `packages/taskmesh/src/cli.ts`, which uses `jobs.ts` | [TaskMesh](docs/agents/taskmesh.md) |
| New capability or application | Read the target directory's README and [repository overview](PROJECT.md) | [Adding a package](#adding-a-package) |
| Setup, usage or MCP client configuration | [Setup guide](apps/documentation/README.md) and the relevant package's `PROJECT.md` | [Root README](README.md) |

## Develop and verify

Use Node.js 26 with SQLite FTS5. The root and ProjectMind pin pnpm 12.26.0. Each runnable package owns its dependencies and lockfile. From the repository root, install only what you need on a fresh checkout.

```sh
(cd packages/projectmind && pnpm install --frozen-lockfile)
(cd packages/repolens && pnpm install --frozen-lockfile)
(cd packages/taskmesh && pnpm install --frozen-lockfile)
```

- Follow the surrounding ESM TypeScript. Use explicit `.ts` extensions for relative source imports. Node runs the sources directly.
- Cover the requested behavior and a relevant failure case with `node:test` and `node:assert/strict`. Keep the default suite independent of live Redis and personal databases.
- **Register new default test files** in [tests/toolkit.test.mjs](tests/toolkit.test.mjs) for root coverage. The root suite imports files explicitly in one process. Clean up fixtures and avoid leaking environment changes.

| Check | Run from the repository root |
| --- | --- |
| ProjectMind | `(cd packages/projectmind && pnpm test && pnpm typecheck)` |
| ProjectMind build or distribution | `(cd packages/projectmind && pnpm build)` and the [installed check](docs/agents/projectmind.md#launch-and-packaging) for package changes |
| TaskMesh | `(cd packages/taskmesh && pnpm test)` and the [Redis check](docs/agents/taskmesh.md#live-redis-check) for queue behavior |
| RepoLens | `(cd packages/repolens && pnpm test)` and `pnpm onboard . --out "$(mktemp -d)"` to inspect both outputs |
| Combined suite | `pnpm test` or its underlying command `node --test --test-isolation=none tests/toolkit.test.mjs` |

## Adding a package

1. Check whether an existing package owns the feature. For a new capability, start in its reserved directory when available. Keep shared code in `packages/core/` once there are concrete consumers.
2. Follow the existing independent package layout. Give runnable code a local manifest, dependencies, lockfile, test script and usage instructions. Keep command wrappers in `apps/` thin.
3. Wire the tests into the combined suite. Add root scripts only for commands exposed from the repository root. Update the directory map and setup instructions when the package becomes runnable.

## Leave the next session a useful starting point

- When resuming with ProjectMind, verify the selected root and database before relying on `generate_handoff`. The repository and each package have separate project scopes. [PROJECT.md](PROJECT.md) explains the selection. The guides work without MCP.
- Update the affected guide when entry points, contracts or checks change. Keep public usage in the package docs and [setup guide](apps/documentation/README.md).
- Report changed behavior, checks run and remaining gaps. For unfinished work, include the next concrete action and where to start. Keep private records, credentials, machine-specific paths and transient progress out of tracked docs.
