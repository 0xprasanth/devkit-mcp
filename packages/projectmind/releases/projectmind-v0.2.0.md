# ProjectMind MCP 0.2.0 preview

Prepared release tag: `projectmind-v0.2.0`. Package: `projectmind-mcp@0.2.0`. This local release candidate is ready for testing with a stdio MCP client.

- Persist project notes, coding standards, bugs, and links in SQLite. Manage architectural decisions and search engineering knowledge using SQLite FTS5.
- Track tasks and save session summaries. Recover the checkpoint, next step, and unfinished task IDs when a new coding session starts.
- Read the project overview and decision log through MCP resources. Use reusable prompts to draft and review architectural decisions.
- Consume ProjectMind tool failures through machine-readable codes and readable messages. The npm executable and MCP handshake report the same release version.

## Install or upgrade

Use Node.js 26 with SQLite FTS5. Verify the candidate with `sha256sum -c SHA256SUMS` from the artifact directory. Run `npm install --omit=dev /absolute/path/to/projectmind-mcp-0.2.0.tgz` in the consumer project. Configure the MCP client to run the installed `projectmind-mcp` executable with that project as its working directory.

When switching from a source checkout, set `PROJECTMIND_ROOT` to the same project as before, or retain the existing `PROJECTMIND_DB_PATH` override. Startup applies pending migrations and preserves existing records and IDs. Legacy decisions default to accepted and become searchable alongside existing notes.

Release assets: `projectmind-mcp-0.2.0.tgz` and `SHA256SUMS`. License: ISC.
