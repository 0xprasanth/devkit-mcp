import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

function fixture(t: TestContext) {
  const cwd = mkdtempSync(join(realpathSync(tmpdir()), "repolens-dash-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const cli = join(import.meta.dirname, "../../../apps/cli/index.ts");
  const dash = (...args: string[]) => spawnSync(process.execPath, [cli, "dash", ...args], {
    cwd, env: { ...process.env, PATH: cwd }, encoding: "utf8", timeout: 5000
  });
  return { cwd, dash };
}

test("dash opens the default and custom report URLs without a shell", { skip: process.platform === "win32" }, t => {
  const { cwd, dash } = fixture(t);
  const opener = join(cwd, process.platform === "darwin" ? "open" : "xdg-open");
  writeFileSync(opener, '#!/bin/sh\n[ "$#" -eq 1 ] && echo "received $1"\n', { mode: 0o755 });
  for (const folder of ["repolens-report", "custom #1 & notes"]) {
    mkdirSync(join(cwd, folder));
    const file = join(cwd, folder, "index.html");
    writeFileSync(file, "<title>RepoLens</title>");
    const result = folder === "repolens-report" ? dash() : dash(folder);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.includes("received " + pathToFileURL(file).href));
  }
  writeFileSync(opener, "#!/bin/sh\nexit 1\n");
  const failure = dash("--out", "custom #1 & notes");
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /index\.html/);
});

test("dash explains how to generate missing reports and rejects ambiguous arguments", t => {
  const { dash } = fixture(t);
  const missing = dash();
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /pnpm onboard/);
  assert.equal(dash("one", "--out", "two").status, 1);
  assert.equal(dash("--help").status, 0);
});
