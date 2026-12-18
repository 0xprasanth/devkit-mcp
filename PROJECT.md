# devkit-mcp

This is the repository-wide overview for ProjectMind. Start feature work with [AGENTS.md](AGENTS.md) for the file map and verification commands.

- [ProjectMind](docs/agents/projectmind.md) serves project context over MCP stdio. It reads the selected project's `PROJECT.md` and persists records in SQLite.
- [TaskMesh](docs/agents/taskmesh.md) provides a BullMQ producer and job status CLI. It also serves as a sample project for testing ProjectMind handoffs. Its queue runs independently of ProjectMind.
- [RepoLens](packages/repolens/README.md) scans a local project and generates Markdown onboarding and an offline HTML explorer. Run `pnpm onboard <directory>` from the toolkit root. Use `pnpm repolens --help` to find dependency queries, Git comparisons, code health, watch mode, JSON export and MCP commands.
- `apps/cli/` dispatches RepoLens and TaskMesh. [apps/documentation/](apps/documentation/README.md) holds setup instructions. The dashboard and the packages listed as planned in the [README](README.md) have no runtime yet.

## Session scope

For a repository-wide handoff, configure the MCP client to run the equivalent of this command from the checkout root after installing ProjectMind's dependencies.

```sh
PROJECTMIND_ROOT="$PWD" node packages/projectmind/server.ts
```

The default database is `.projectmind/projectmind.sqlite` under the selected root. A configured `PROJECTMIND_DB_PATH` overrides that choice. To resume work recorded under a package, use that package's original root and database. Switching roots does not transfer records.

When using ProjectMind for an ongoing feature, use `generate_handoff` to recover the latest checkpoint and unfinished task IDs. Match the task to the current request and working tree. Use `update_task` for an existing ID and `save_session` for the checkpoint and next step. Keep this overview stable across sessions.
