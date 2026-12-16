# RepoLens

RepoLens turns a directory into a suggested reading order, a guide to the folders and an interactive map of local imports. It works offline after installation. The scanned project needs no dependencies, Git repository or running services.

## Generate a guide

With Node.js 26 and pnpm, run from the devkit-mcp root.

```sh
(cd packages/repolens && pnpm install --frozen-lockfile)
pnpm onboard .
pnpm dash
pnpm onboard "/path/to/another project" --out ./other-guide
pnpm dash ./other-guide
```

The default output is `repolens-report/` under the calling directory. Supply `--out` or `-o` for a dedicated destination. Use `--force` to overwrite the two report files. To invoke from any working directory, use `node /absolute/path/to/devkit-mcp/apps/cli/index.ts onboard .`.

- Run `pnpm dash` to open the existing `repolens-report/index.html` in your default browser without a server or a new scan. To open a custom report, use `pnpm dash <folder>` or `pnpm dash --out <folder>`. On a headless machine, copy the report folder to a desktop and open `index.html` there.
- Follow the reading path, pick a directory under **Where things live**, or search the tree by filename or named export. Click a file on either side of the map to follow an import. Browser Back retraces your steps.
- Read `ONBOARDING.md` for package scripts, dependencies, file roles, exports with line numbers, directly importing tests and scan warnings. Keep it beside the HTML for the download link.

## Scope and privacy

The scanner reads regular files without running project code. It honors nested `.gitignore` rules and skips hidden paths, symlinks, common build and dependency trees, lockfiles and the selected output folder. Source files over 1 MiB are listed without parsing. Review reports before sharing. They include filenames, module and symbol names, manifest metadata and short introductions from README.md or PROJECT.md.

JavaScript and TypeScript analysis covers relative imports, re-exports, literal `import()` and `require()`, including extensionless files and directory indexes. Arrows point from an importer to its dependency. Package aliases, computed paths, framework routing and bundler resolution can leave gaps. Imports from tests show direct references, not coverage. Other languages receive a directory map and filename-based suggestions. Entry points come from package manifests, recognizable scripts and conventional filenames.

## Implementation

| Change | Start here |
| --- | --- |
| Arguments, destination and overwrite checks | [src/cli.ts](src/cli.ts) and the [root dispatcher](../../apps/cli/index.ts) |
| Launch an existing HTML report | [src/dash.ts](src/dash.ts) and [browser launcher tests](test/dash.test.ts) |
| Traversal and ignore rules | [src/scan.ts](src/scan.ts) |
| TypeScript syntax tree and relative paths | [src/imports.ts](src/imports.ts) |
| File roles, package entries, reverse links, areas and reading path | [src/analyze.ts](src/analyze.ts) |
| Markdown and offline HTML | [src/render.ts](src/render.ts) and [src/view/](src/view/) |

Keep the shared report deterministic. Treat all scanned text as untrusted. Use text nodes in the viewer and escape Markdown and inline JSON. Run `pnpm test` here for [temporary directory and CLI tests](test/onboard.test.ts), then run the combined suite at the toolkit root.
