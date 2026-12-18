import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Test the exact tarball that will be uploaded, outside the source tree.
const tarball = process.argv[2];
if (!tarball?.endsWith(".tgz")) throw new Error("Usage: pnpm check:package ./release/<package>.tgz");
const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const cwd = mkdtempSync(join(tmpdir(), "repolens-consumer-"));
try {
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ name: "consumer", private: true }));
  execFileSync("npm", ["install", "--ignore-scripts", "--omit=dev", "--no-audit", "--no-fund", resolve(tarball)],
    { cwd, stdio: "inherit" });
  const consumer = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"));
  assert.deepEqual(Object.keys(consumer.dependencies), [manifest.name],
    "Tarball package name differs from package.json. Rebuild with npm pack.");
  const bin = join(cwd, "node_modules", ".bin", "repolens");
  const run = (...args) => execFileSync(bin, args, { cwd, encoding: "utf8", timeout: 15000 });
  assert.equal(run("--version").trim(), manifest.version);
  assert.match(run("--help"), /repolens <command>/);
  assert.match(run("dash", "--help"), /repolens dash/);
  assert.equal(spawnSync(bin, ["unknown"], { cwd }).status, 1);

  writeFileSync(join(cwd, "index.ts"), 'import { total } from "./invoice.ts";\n');
  writeFileSync(join(cwd, "invoice.ts"), "export const total = 42;\n");
  assert.deepEqual(JSON.parse(run("impact", "invoice.ts", "--json")).direct, ["index.ts"]);
  assert.deepEqual(JSON.parse(run("why", "index.ts", "invoice.ts", "--json")).path, ["index.ts", "invoice.ts"]);
  assert.deepEqual(JSON.parse(run("tests", "invoice.ts", "--json")).tests, []);
  assert.equal(JSON.parse(run("export")).schemaVersion, 1);
  assert.match(run("context", "invoice.ts"), /total/);
  assert.match(run("mcp", "--help"), /repolens mcp/);
  assert.match(run("watch", "--help"), /repolens watch/);
  assert.deepEqual(JSON.parse(run("doctor", "--ci", "--json")).unresolved, []);
  run("onboard", ".", "--out", "my guide");
  const read = file => readFileSync(join(cwd, "my guide", file), "utf8");
  assert.match(read("ONBOARDING.md"), /total \(line 1\)/);
  const html = read("index.html");
  assert.match(html, /"imports":\["invoice.ts"\]/);
  assert.match(html, /<style>[^<]+<\/style>/);
  assert.match(html, /function drawConnections/);
  assert.match(html, /function drawMap/);
  assert.doesNotMatch(html, /\/\* explorer \*\//);
  assert.doesNotMatch(html, /\/\* (styles|controls|report) \*\//);
  console.log(`Verified installed ${manifest.name}@${manifest.version} on Node ${process.version}`);
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
