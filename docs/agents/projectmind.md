# ProjectMind feature guide

Paths below are relative to [packages/projectmind/](../../packages/projectmind/). The [package README](../../packages/projectmind/README.md) lists the public tools and errors. [PROJECT.md](../../packages/projectmind/PROJECT.md) covers client setup and handoffs.

## Find the implementation

| Change | Registration or entry point | Follow through to |
| --- | --- | --- |
| Overview, module context, bugs, handoff text | `src/tools/project.ts` | `overview()` reads Markdown on demand. `src/storage/records.ts` supplies the database sections. |
| Notes, standards, search, links | `src/tools/knowledge.ts` | `src/storage/records.ts` for records and search, `src/storage/links.ts` for link validation and traversal |
| Decisions, tasks, sessions | `src/tools/workflow.ts` | `src/storage/records.ts` for writes, filters and ordering. Check handoff rendering in `project.ts` too. |
| Read-only resources and prompts | `src/engineering-context.ts` | Reuses `overview()` and `decisions()`. Resource and prompt failures use `withProtocolErrors`. |
| Validation, responses, error codes | `src/tools/shared.ts` | `src/errors.ts` for safe messages and serialization, `errors.test.mjs` for redaction |

## Add or change an MCP tool

1. Find a sibling in the table above. For a filtered list, trace `list_tasks` in `workflow.ts` to `listTasks` in `records.ts` and its assertions in `projectmind.test.mjs`. Only a new registration group needs wiring in `server-runtime.ts`.
2. Define the input with Zod. Reuse `text`, `id` and `optionalModule` in `shared.ts`. Keep the handler thin. Use `withToolErrors` around the handler and `result(value)` for success. Strings pass through, objects become JSON in the first text content item.
3. Put queries in storage and bind input values. Throw `ProjectMindError` for expected application failures. Clients receive `isError`, readable text and `structuredContent.error.code`. SDK input errors have their own shape. Keep raw SQL, bound values and stacks out of diagnostics.
4. Exercise the public interface with `fixture(t)` in [projectmind.test.mjs](../../packages/projectmind/projectmind.test.mjs). Use `data` for JSON, `read` for text, `call` for errors, `tools` for discovery and `protocol` for resources and prompts. Use `restart()` to assert persistence across real stdio sessions.
5. Update the [package README](../../packages/projectmind/README.md) and [tool list](../../apps/documentation/README.md#mcp-tools) for public changes. Check prompts, resources and handoffs if the record shape changes.

For a focused run from the package directory, match part of a test name.

```sh
node --test --test-isolation=none --test-name-pattern='fresh agent' projectmind.test.mjs
```

## Storage changes

- Importing `src/storage/database.ts` opens SQLite and migrates immediately. Use a disposable root or database in tests. Passing `env` to `fixture` replaces its default temporary database override, so specify a temporary `PROJECTMIND_ROOT` or `PROJECTMIND_DB_PATH` in that case.
- Edit `src/storage/schema.ts`, run `pnpm db:generate` in the package and review the new `drizzle/<migration>/migration.sql` and `snapshot.json` together. Ship both. Startup checks migration **names** in `__drizzle_migrations` inside an immediate transaction. Add a migration for later corrections because applied names are skipped.
- The engineering knowledge migration owns the FTS5 table, legacy backfill and synchronization triggers. When changing indexed fields, cover existing rows and subsequent inserts, edits and deletes. `search_knowledge` matches literal substrings. `search_engineering_knowledge` matches all query terms and ranks titles higher.
- Note-to-note links store the lower ID first. Deleting a note removes links in both directions in the same transaction. Preserve existing IDs and test both endpoints when changing links.
- For migration work, exercise fresh startup, legacy data, concurrent opens and rollback. The integration suite has examples for each. `pnpm db:migrate` writes to the selected database.

## Launch and packaging

The source entry `server.ts` dynamically loads `server-runtime.ts`, which registers the MCP interfaces and connects stdio. Reserve stdout for the protocol. Fatal startup failures produce JSON on stderr and a nonzero exit.

| Launch | Default project root |
| --- | --- |
| `node server.ts` | ProjectMind package directory via `project-paths.ts` |
| Installed `projectmind-mcp` | Calling directory via `bin/projectmind-mcp.js`, which imports `dist/server.js` |

`resolve-project-paths.ts` resolves `PROJECTMIND_ROOT` against the launch directory and requires an existing directory. `PROJECTMIND_DB_PATH` independently selects the SQLite file. Missing `PROJECT.md` affects overview reads and handoffs. Database-only tools still work. Check `test/project-paths.test.mjs` and the integration tests for isolation and startup errors.

`pnpm build` recreates `dist/`, rewrites relative import extensions via `tsconfig.build.json` and copies migration SQL via `scripts/build.mjs`. Check the `files` allowlist in `package.json` for new runtime assets. Follow the [pack and install steps](../../packages/projectmind/README.md#development), then run `node scripts/check-installed.mjs <consumer-directory>` from this package against a disposable consumer with a local tarball install and a `PROJECT.md`. The check writes sample records and reopens them in a second session.
