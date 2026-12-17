# Release RepoLens

Run these commands from `packages/repolens` with Node.js 26 and pnpm 12.26.0. Consumers of the compiled CLI can use Node.js 22 or newer.

## Confirm the package identity

Run `npm login` and `npm whoami` against the public npm registry. Check that you can publish under the scope in `package.json`. The initial candidate uses `@0xprasanth/repolens`. The unscoped name belongs to a different package.

If you need another scope, update the package name and README examples before packing. Keep the executable name `repolens`. Check the version with `npm view @0xprasanth/repolens versions`. An E404 can mean the package is new or that you lack access. Choose a new version for each release.

## Build and verify

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
mkdir -p release
npm pack --pack-destination release
```

The prepack script compiles the TypeScript and copies the offline viewer to `dist/view`. Use the filename printed by npm for the following commands.

```sh
archive=./release/0xprasanth-repolens-0.1.0.tgz
tar -tzf "$archive"
pnpm check:package "$archive"
npm publish "$archive" --access public --dry-run
```

Review the file list for the executable, compiled modules, HTML, CSS, viewer JavaScript, README, license and manifest. The package check installs the archive in a temporary project without development dependencies and verifies the commands and generated reports.

## Publish the verified archive

When ready, publish the same tarball and complete npm's authentication prompts. Adjust the package name and version below if they changed.

```sh
npm publish "$archive" --access public
npm view @0xprasanth/repolens@0.1.0 version
npx @0xprasanth/repolens@0.1.0 --version
```

See [npm publish](https://docs.npmjs.com/cli/v11/commands/npm-publish/) for registry and access settings.
