# RepoLens

Explore a codebase, trace the impact of an edit and find related tests. RepoLens generates a reading guide and interactive import map, compares Git revisions and serves repository context over MCP. You can inspect the code offline without installing the target project's dependencies or running its scripts.

![RepoLens import map with analyze.ts selected between its importers and dependencies](https://raw.githubusercontent.com/0xprasanth/devkit-mcp/main/docs/images/repolens.png)

## Quick start

Use Node.js 22 or newer for the packaged CLI. To try it before publication, [run from source](#implementation). Once the release is on npm, run the scoped package with npx from the project you want to explore.

```sh
npx @arp08/repolens onboard .
npx @arp08/repolens dash
```

For repeated use, install the CLI once.

```sh
npm install -g @arp08/repolens
repolens onboard "../another project" --out ./another-guide
repolens dash ./another-guide
```

The npm package is **`@arp08/repolens`** and the executable is **`repolens`**. The unscoped npm package belongs to a different project.

## Commands

| Command | Result |
| --- | --- |
| `repolens onboard <directory>` | Write `index.html` and `ONBOARDING.md` to `./repolens-report/` under the calling directory |
| `repolens onboard <directory> -o <folder>` | Choose a dedicated output folder. You can also use `--out`. |
| `repolens onboard <directory> --force` | Replace the existing report pair. Add `-o` to target a custom folder. |
| `repolens dash [folder]` | Open the saved HTML in your default browser. Omit the folder for `./repolens-report/`. |
| `repolens impact <file>`, `tests <file>`, `why <from> <to>` | Trace dependencies and suggested tests |
| `repolens find <symbol>` | Find named exports and explicit local imports by exact name |
| `repolens doctor [--ci]` | Check import cycles, boundaries, unresolved paths and unused code candidates |
| `repolens diff [base]`, `compare <base> <ref>`, `hotspots` | Review Git changes or rank active files |
| `repolens watch [directory]` | Run a live map on loopback |
| `repolens context <path>`, `mcp [directory]` | Generate focused Markdown or serve read-only tools |
| `repolens export --format json` | Write the versioned report to stdout |
| `repolens --version` | Print the installed version |
| `repolens onboard --help` or `repolens dash --help` | Show command options |

## Trace a change

Run from the project root. Use `--json` on any query for scripting.

```sh
repolens impact src/imports.ts
repolens tests src/imports.ts
repolens why src/cli.ts src/imports.ts
```

**Impact** in the map also lists transitive dependents. Tests are suggestions based on import paths. An empty path means no connection was found in that direction. The scanner reads the nearest tsconfig.json or jsconfig.json, relative config inheritance, baseUrl, paths and named local packages. Package entry points, exports and src/index fallbacks are estimates. It never loads plugins or evaluates configuration.

## Inspect code health

Run `repolens doctor` or `repolens doctor --json`. Circular groups contain mutually reachable files, including type imports. A group is listed in filename order. Check unresolved imports first. Unused files and named exports are review candidates only. The scanner omits known entry points and treats namespace, dynamic and side-effect imports conservatively. Framework routing and external consumers can hide usage.

## Configure checks and CI

Optionally place a regular `.repolensrc.json` in the scan root. All settings are optional. Unknown keys, unsupported versions and malformed settings fail the scan.

```json
{
  "version": 1,
  "exclude": ["fixtures/", "**/*.generated.ts"],
  "aliases": { "@/*": "src/*" },
  "boundaries": [{ "from": "src/ui", "to": "src/database" }],
  "failOn": ["cycles", "unresolved", "boundaries", "warnings"]
}
```

- Exclusions use case-sensitive gitignore patterns. Hidden paths, build directories and ignored files stay excluded. Git comparisons apply the current RepoLens settings to both snapshots.
- Aliases map exact names or one wildcard to root-relative paths before TypeScript mappings. Targets must exist in the scanned inventory.
- A boundary forbids direct imports between the specified files or directory trees, including explicit type imports. Use paths relative to the root with forward slashes.
- The example shows the default `failOn`. You can also include `unusedFiles` and `unusedExports`. Review those candidates manually before using them as checks.

In CI, install the package as a pinned development dependency and run `repolens doctor --ci --json` after installation. Exit code 0 means no configured failures, 1 indicates a command or configuration error and 2 means at least one configured check found issues. Without `--ci`, findings are informational. Generated imports can be unresolved if their targets are excluded.

### Extend the report

Pipe `repolens export --format json` into a separate tool. Version 1 includes `schemaVersion`, `name`, `files`, `packages`, `areas`, `tour` and `warnings`. Each file has a root-relative `path`, resolved `imports`, reverse `usedBy` paths, `symbols` with one-based lines and `references` with target, names and typeOnly. Consumers should check the schema version and ignore extra fields. The report omits config contents and full source. Treat paths, descriptions and README excerpts as private project data.

## Review Git changes

Run these commands at the Git root. Each accepts `--json`.

```sh
repolens diff main
repolens diff --staged
repolens compare v1.0.0 HEAD
repolens hotspots --since 90d
```

`diff` compares tracked working changes with HEAD or a given revision. Use `--staged` to compare the index alone against HEAD. `compare` reads two commits directly. Deleted files contribute their previous dependents. The report shows changes to named exports, affected packages, related tests and new cycle groups. It cannot prove API compatibility. Git snapshots use tracked regular files with standard RepoLens exclusions. Working files also respect .gitignore. Hotspots rank current files by non-merge commits touching the path times one plus its direct importer count. Renames count as deletion and addition.

## Live dashboard

Run `repolens watch .` and open the printed loopback URL. Use `--port 8080` for a fixed port. The page checks for file additions, removals, sizes and modification times every two seconds while open. Stop with Ctrl+C. Only the map, guide and version fingerprint are served. Use `onboard` to save a standalone report.

Switch to **Architecture** for links between project areas. Expand the boundary list to inspect individual imports. Select **Hide type-only links** to omit explicit type imports. Use **Trace imports to** for a shortest path from the selected file. Zoom and drag the map to inspect large neighborhoods.

## Prepare context for an assistant

```sh
repolens context src --budget 4000 > CONTEXT.md
repolens context src/graph.ts --excerpts
repolens mcp /path/to/project
```

Context includes selected files, named exports, imports, nearby documentation paths and related tests. The default estimate is 8,000 tokens at four UTF-8 bytes per token. Choose 128 through 100,000. Actual tokenization varies. Only the CLI accepts `--excerpts`, including up to 30 lines or 2,000 characters per selected JS, TS or documentation file. Inspect output for private data before sharing it.

For MCP, configure your client to launch `repolens` with arguments `["mcp", "/path/to/project"]`. The stdio server scans the chosen root for each request. The five read-only tools are `repolens_get_context`, `repolens_analyze_impact`, `repolens_find_dependents`, `repolens_find_related_tests` and `repolens_explain_structure`. Treat repository text as untrusted input. RepoLens makes no model calls. The connected client controls where results go.

## Read the map

1. Follow **Reading path** for a suggested sequence of entry points, related modules and tests. Under **Where things live**, select a directory to jump to a file in that area.
2. Search by path or named export. In the screenshot, `cli.ts` imports `analyze.ts`, which imports `scan.ts` and `imports.ts`. Click a neighboring file to follow the connection. Use browser Back to return.
3. Check **Named exports** for source line numbers. Look up the file in `ONBOARDING.md` for direct test imports, unresolved paths and package details.

On a headless machine, read the Markdown or copy both files to a desktop. Open `index.html` without a server. The HTML includes the Markdown for **Download guide**.

## Scope and privacy

- **File discovery.** RepoLens respects nested `.gitignore` files. It skips hidden paths, symlinks, common dependency and build directories, lockfiles and the chosen output folder. It lists source files over 1 MiB without parsing them.
- **JavaScript and TypeScript.** The scanner uses the TypeScript parser for relative imports, re-exports and literal `import()` and `require()` calls. It checks extensionless paths and directory indexes. Computed paths and framework conventions can leave gaps. A test importing a file tells you where to look, not which lines it covers.
- **Other languages.** You can browse the directory map and filename-based suggestions. RepoLens does not trace imports for these files.
- **Sharing.** Inspect both reports before sharing them. They can include paths, module names, package metadata and excerpts from `README.md` or `PROJECT.md`. Keep private output folders out of version control.

## Implementation

For development, use Node.js 26 and pnpm in the [devkit-mcp repository](https://github.com/0xprasanth/devkit-mcp). From its root, run the CLI from source.

```sh
(cd packages/repolens && pnpm install --frozen-lockfile)
pnpm onboard .
pnpm dash
```

| Change | Start here |
| --- | --- |
| CLI routing and queries | `src/commands.ts`, `src/query.ts` |
| Config, aliases and workspace packages | `src/config.ts`, `src/resolve.ts` |
| Dependency tracing and checks | `src/graph.ts`, `src/health.ts`, `src/git.ts` |
| Context and MCP | `src/context.ts`, `src/mcp.ts` |
| Live refresh | `src/watch.ts`, `src/view/explorer.js` |
| Arguments, output and overwrite checks | [src/cli.ts](https://github.com/0xprasanth/devkit-mcp/blob/main/packages/repolens/src/cli.ts) and the [root dispatcher](https://github.com/0xprasanth/devkit-mcp/blob/main/apps/cli/index.ts) |
| Browser launch | [src/dash.ts](https://github.com/0xprasanth/devkit-mcp/blob/main/packages/repolens/src/dash.ts) and [launcher tests](https://github.com/0xprasanth/devkit-mcp/blob/main/packages/repolens/test/dash.test.ts) |
| Directory traversal and ignore rules | [src/scan.ts](https://github.com/0xprasanth/devkit-mcp/blob/main/packages/repolens/src/scan.ts) |
| Syntax tree and import resolution | [src/imports.ts](https://github.com/0xprasanth/devkit-mcp/blob/main/packages/repolens/src/imports.ts) |
| Roles, entry points, reverse links and reading order | [src/analyze.ts](https://github.com/0xprasanth/devkit-mcp/blob/main/packages/repolens/src/analyze.ts) |
| Markdown and offline HTML | [src/render.ts](https://github.com/0xprasanth/devkit-mcp/blob/main/packages/repolens/src/render.ts) and [src/view/](https://github.com/0xprasanth/devkit-mcp/tree/main/packages/repolens/src/view/) |

Run `pnpm test` from `packages/repolens`. The [onboarding tests](https://github.com/0xprasanth/devkit-mcp/blob/main/packages/repolens/test/onboard.test.ts) use temporary projects. For changes to the viewer, generate a fresh report and check search, navigation and the Markdown download. Treat text from scanned repositories as untrusted when rendering HTML and Markdown.

## License

ISC. See the LICENSE file included in the package.
