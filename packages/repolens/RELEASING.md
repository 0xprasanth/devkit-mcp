# Release RepoLens

Once configured, **every push to `main-npm` publishes a public release of `@arp08/repolens`**, including documentation-only pushes. Use `main` for regular development. The first release is manual.

Run the setup commands from `packages/repolens` with Node.js 26, npm 12 and pnpm 12.26.0. Consumers of the compiled CLI can use Node.js 22 or newer.

The [pull request workflow](../../.github/workflows/check-repolens.yml) checks source imports and tests the packaged CLI on Node 26 and 22. It has read-only repository permissions. Locally, run `(cd src && node ../bin/repolens.js doctor --ci)` after building to check source imports separately from generated CLI targets.

## Confirm the package identity

Run `npm whoami` against the public npm registry. For the personal scope `@arp08/repolens`, the expected username is `arp08`. Use `npm login` if needed. The GitHub repository owner is `0xprasanth`.

Check existing versions with `npm view @arp08/repolens versions`. A lookup can return E404 before the first release. If a publish attempt reports `Scope not found`, check the name inside the archive and rebuild it after correcting `package.json`. Renaming the archive leaves its embedded scope unchanged.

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
archive="./release/arp08-repolens-$(node -p 'require("./package.json").version').tgz"
tar -tzf "$archive"
pnpm check:package "$archive"
npm publish "$archive" --access public --dry-run
```

Review the file list for the executable, compiled modules, HTML, CSS, viewer JavaScript, README, license and manifest. The package check installs the archive in a temporary project without development dependencies and verifies the commands and generated reports.

## Publish the first verified archive

When ready, publish the same tarball and complete npm's authentication prompts. Adjust the package name and version below if they changed.

```sh
npm publish "$archive" --access public
npm view @arp08/repolens@1.0.0 version
npx @arp08/repolens@1.0.0 --version
```

## Connect GitHub Actions to npm once

1. Get the [workflow](../../.github/workflows/publish-repolens.yml) and its scripts onto `main`. In GitHub under **Settings → Environments → npm**, check that the only deployment rule is the branch `main-npm`. Keep that restriction in place because the environment is part of the npm trust relationship.
2. As the package owner, register the workflow for [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/). Complete npm's authentication prompt. No npm token is needed in GitHub.

   ```sh
   npm trust github @arp08/repolens --repo 0xprasanth/devkit-mcp \
     --file publish-repolens.yml --environment npm --allow-publish
   ```

3. Complete the first successful automated release within two days of registering the publisher. If the configuration expires, delete it on npm and register it again.

## Release from a reviewed commit

Verify that `HEAD` contains the changes you want to release. This command creates the release branch on its first use and triggers [Publish RepoLens](https://github.com/0xprasanth/devkit-mcp/actions/workflows/publish-repolens.yml).

```sh
git push origin HEAD:refs/heads/main-npm
```

The workflow queues pushes and reads the highest stable version from npm. For example, if npm has `0.1.4` and the manifest still says `0.1.0`, it publishes `0.1.5`. To start a new minor or major version, commit a higher stable version in `package.json`. Automatic bumps affect only the runner's copy. The workflow never commits back to Git.

The build job typechecks, tests, packs and installs the CLI in a temporary project. Only the publish job can request an OIDC token. It uploads the tested tarball to npm with lifecycle scripts disabled.

Check the Actions run and `npm view @arp08/repolens version` after publishing. If a run fails, fix the cause and **re-run all jobs** to refresh the version lookup. The build skips the release if npm already lists that GitHub run ID in a published manifest. A missing package or failed registry lookup stops the build.
