import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { analyze, type ScanCache } from "../src/analyze.ts";
import { html } from "../src/render.ts";

function project(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "repolens-config-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (path: string, text: string) => writeFileSync(join(cwd, path), text);
  const cli = join(import.meta.dirname, "../../../apps/cli/index.ts");
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "repolens", ...args],
    { cwd, encoding: "utf8", timeout: 15000 });
  for (const dir of ["ui", "db", "db2"]) mkdirSync(join(cwd, dir));
  write("ui/app.ts", 'import {load as fetchData} from "#db/api"; import "../db2/data";');
  write("db/api.ts", "export const load = 42;");
  write("db2/data.ts", "");
  write("secret.ts", "export const hidden = true;");
  return { cwd, write, run };
}

test("configuration controls CI boundaries, exclusions and the public JSON report", t => {
  const { cwd, write, run } = project(t);
  const config = { version: 1, exclude: ["secret.ts"], aliases: { "#db/*": "db/*" },
    boundaries: [{ from: "ui", to: "db" }] };
  write(".repolensrc.json", JSON.stringify(config));
  const ci = run("doctor", "--ci", "--json");
  assert.equal(ci.status, 2, ci.stderr);
  assert.deepEqual(JSON.parse(ci.stdout).boundaries, ["ui/app.ts → db/api.ts"]);
  assert.equal(run("doctor").status, 0);
  const output = run("export", "--format", "json");
  assert.equal(output.status, 0, output.stderr);
  const report = JSON.parse(output.stdout);
  assert.equal(report.schemaVersion, 1);
  assert.doesNotMatch(output.stdout + html(analyze(cwd)), /secret\.ts/);
  assert.equal(report.config, undefined);
  assert.deepEqual(JSON.parse(run("find", "load", "--json").stdout),
    { declarations: ["db/api.ts:1"], importers: ["ui/app.ts"] });
  write(".repolensrc.json", JSON.stringify({ ...config, failOn: ["cycles"] }));
  assert.equal(run("doctor", "--ci").status, 0);
  assert.equal(run("tests", "ui/app.ts", "--ci").status, 1);
  assert.equal(run("export", "--format", "xml").status, 1);
});

test("invalid or linked configuration fails before scanning", t => {
  const { cwd, write, run } = project(t);
  for (const text of ["invalid", '{"version":2}', '{"failOn":["typo"]}', '{"unknown":1}']) {
    write(".repolensrc.json", text);
    assert.throws(() => analyze(cwd), /repolensrc/);
  }
  assert.equal(run("doctor", "--ci").status, 1);
  rmSync(join(cwd, ".repolensrc.json"));
  symlinkSync(join(cwd, "secret.ts"), join(cwd, ".repolensrc.json"));
  assert.throws(() => analyze(cwd), /regular/);
});

test("repeat scans reuse unchanged syntax and invalidate links when the inventory or config changes", t => {
  const { cwd, write } = project(t);
  const cache: ScanCache = { sources: new Map() };
  const scan = () => analyze(cwd, undefined, cache);
  const first = scan();
  const unchanged = scan();
  assert.equal(first.files[0].imports, unchanged.files[0].imports);
  write("db/api.ts", 'import "./new";');
  assert.deepEqual(scan().files[0].unresolved, ["./new"]);
  write("db/new.ts", "");
  assert.deepEqual(scan().files[0].imports, ["db/new.ts"]);
  write("tsconfig.json", '{"compilerOptions":{"paths":{"#db/*":["db/*"]}}}');
  assert.deepEqual(scan().files.find(f => f.path === "ui/app.ts")!.imports, ["db/api.ts", "db2/data.ts"]);
  write(".repolensrc.json", '{"exclude":["db/new.ts"]}');
  assert.deepEqual(scan().files[0].unresolved, ["./new"]);
});
