# RepoLens

Give RepoLens a project directory and get a reading guide plus an interactive map of local imports. You can inspect the code offline without installing the target project's dependencies or running its scripts.

![RepoLens import map with analyze.ts selected between its importers and dependencies](../../docs/images/repolens.png)

## Generate a guide

Run the CLI from a devkit-mcp checkout with Node.js 26 and pnpm. Install the scanner once, then point it at a directory.

```sh
(cd packages/repolens && pnpm install --frozen-lockfile)
pnpm onboard .
pnpm dash
```

| Command | Result |
| --- | --- |
| `pnpm onboard <directory>` | Write `index.html` and `ONBOARDING.md` to `./repolens-report/` under the calling directory |
| `pnpm onboard <directory> -o <folder>` | Choose a dedicated output folder. You can also use `--out`. |
| `pnpm onboard <directory> --force` | Replace the existing report pair. Add `-o` to target a custom folder. |
| `pnpm dash [folder]` | Open the saved HTML in your default browser. Omit the folder for `./repolens-report/`. |
| `pnpm onboard --help` or `pnpm dash --help` | Show the options for either command |

For example, keep a second project in a separate report folder.

```sh
pnpm onboard "../another project" --out ./another-guide
pnpm dash ./another-guide
```

From outside the toolkit checkout, use `node /absolute/path/to/devkit-mcp/apps/cli/index.ts onboard .`. The CLI runs from source. An npm install of the unscoped `repolens` package would install a different project.

## Read the map

1. Follow **Reading path** for a suggested sequence of entry points, related modules and tests. Under **Where things live**, select a directory to jump to a file in that area.
2. Search by path or named export. In the screenshot, `cli.ts` imports `analyze.ts`, which imports `scan.ts` and `imports.ts`. Click a neighboring file to follow the connection. Use browser Back to return.
3. Check **Named exports** for source line numbers. Look up the file in `ONBOARDING.md` for direct test imports, unresolved paths and package details.

On a headless machine, read the Markdown or copy both files to a desktop. Open `index.html` without a server. Keep the two files together for the **Download guide** link.

## Scope and privacy

- **File discovery.** RepoLens respects nested `.gitignore` files. It skips hidden paths, symlinks, common dependency and build directories, lockfiles and the chosen output folder. It lists source files over 1 MiB without parsing them.
- **JavaScript and TypeScript.** The scanner uses the TypeScript parser for relative imports, re-exports and literal `import()` and `require()` calls. It checks extensionless paths and directory indexes. Aliases, computed paths and framework conventions can leave gaps. A test importing a file tells you where to look, not which lines it covers.
- **Other languages.** You can browse the directory map and filename-based suggestions. RepoLens does not trace imports for these files.
- **Sharing.** Inspect both reports before sharing them. They can include paths, module names, package metadata and excerpts from `README.md` or `PROJECT.md`. Keep private output folders out of version control.

## Implementation

| Change | Start here |
| --- | --- |
| Arguments, output and overwrite checks | [src/cli.ts](src/cli.ts) and the [root dispatcher](../../apps/cli/index.ts) |
| Browser launch | [src/dash.ts](src/dash.ts) and [launcher tests](test/dash.test.ts) |
| Directory traversal and ignore rules | [src/scan.ts](src/scan.ts) |
| Syntax tree and import resolution | [src/imports.ts](src/imports.ts) |
| Roles, entry points, reverse links and reading order | [src/analyze.ts](src/analyze.ts) |
| Markdown and offline HTML | [src/render.ts](src/render.ts) and [src/view/](src/view/) |

Run `pnpm test` from `packages/repolens`. The [onboarding tests](test/onboard.test.ts) use temporary projects. For changes to the viewer, generate a fresh report and check search, navigation and the Markdown download. Treat text from scanned repositories as untrusted when rendering HTML and Markdown.
