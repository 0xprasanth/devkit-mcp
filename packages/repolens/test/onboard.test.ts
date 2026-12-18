import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { changes, hotspots } from "../src/git.ts";
import { execFileSync, spawnSync } from "node:child_process";
import { liveReport } from "../src/watch.ts";
import { doctor } from "../src/health.ts";
import { graph } from "../src/graph.ts";
import { analyze } from "../src/analyze.ts";

function fixture(t: TestContext, files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "repolens-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, value] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), value);
  }
  return root;
}

function run(root: string, ...args: string[]) {
  return spawnSync(process.execPath, [join(import.meta.dirname, "../../../apps/cli/index.ts"), "onboard", ...args],
    { cwd: root, encoding: "utf8", timeout: 15000 });
}

test("maps a manifest entry, code symbols, cycles, test coverage and literal module references", t => {
  const root = fixture(t, {
    "package.json": '{"name":"ledger","scripts":{"start":"node src/run.js"}}',
    "src/run.ts": `import "node:fs"; import { bill } from './lib'; export * from "./api.js";
      // require("./bogus")
      const a = 'import "./bogus"'; require("./api"); import("./late"); import("./missing");`,
    "src/lib/index.ts": "import '../run';\nexport function bill() {}",
    "src/api.ts": "export const tax = 12;",
    "src/late.js": "throw new Error('must never run')",
    "test/tax.test.ts": "import '../src/api.ts';"
  });
  const report = analyze(root);
  assert.equal(report.name, "ledger");
  assert.equal(report.tour[0], "src/run.ts");
  const file = (path: string) => report.files.find(f => f.path === path)!;
  assert.deepEqual(file("src/run.ts").imports, ["src/api.ts", "src/late.js", "src/lib/index.ts"]);
  assert.deepEqual(file("src/run.ts").unresolved, ["./missing"]);
  assert.deepEqual(file("src/run.ts").external, ["node:fs"]);
  assert.deepEqual(file("src/lib/index.ts").symbols, [{ name: "bill", line: 2 }]);
  assert.deepEqual(file("src/api.ts").usedBy, ["src/run.ts", "test/tax.test.ts"]);
  assert.equal(file("test/tax.test.ts").kind, "Test");
  assert.deepEqual(analyze(root), report);
});


test("respects nested ignores, skips private files, generated folders, symlinks and oversized sources", t => {
  const root = fixture(t, {
    ".gitignore": "*.tmp\nsrc/ignored.ts\n",
    "src/.gitignore": "*.ts\n!keep.ts\n", "src/keep.ts": "export const ok=1;",
    "src/ignored.ts": "", "src/not-for-us.ts": "", "notes.tmp": "", "dist/map.js": "",
    "node_modules/b/index.js": "", ".env.local": "secret", ".git/config": "",
    ".projectmind/projectmind.sqlite": "", "large.js": "x".repeat(1024 * 1024 + 1)
  });
  symlinkSync(root, join(root, "cycle"), "dir");
  symlinkSync(join(root, ".env.local"), join(root, "secret.ts"));
  const report = analyze(root);
  assert.deepEqual(report.files.map(f => f.path), ["large.js", "src/keep.ts"]);
  assert.match(report.warnings.join(" "), /large.js/);
});

test("CLI generates safe standalone HTML and Markdown, protects existing files and excludes its own output", t => {
  const root = fixture(t, {
    "package.json": JSON.stringify({name:"</script><script>alert(1)</script>", scripts:{start:"node app.js"}}),
    "app.js": "import './util.js'; throw Error('NEVER_COPY_THIS')",
    "util.js": "export function add() {}",
    "README.md": "# Local docs"
  });
  const result = run(root, ".", "--out", "my guide");
  assert.equal(result.status, 0, result.stderr);
  const file = (name: string) => join(root, "my guide", name);
  const read = (name: string) => readFileSync(file(name), "utf8");
  const html = read("index.html");
  const markdown = read("ONBOARDING.md");
  assert.match(markdown, /app\.js/);
  assert.match(markdown, /util\.js/);
  assert.match(markdown, /add/);
  assert.match(html, /util\.js/);
  assert.doesNotMatch(html + markdown, /<script>alert|NEVER_COPY_THIS/);
  writeFileSync(file("ONBOARDING.md"), "user edits");
  assert.notEqual(run(root, ".", "--out", "my guide").status, 0);
  assert.equal(read("ONBOARDING.md"), "user edits");
  assert.equal(run(root, ".", "--out", "my guide", "--force").status, 0);
  assert.equal(read("ONBOARDING.md"), markdown);
  assert.equal(read("index.html"), html);
});

test("invalid input fails without writing output, and non-JS projects still get a guide", t => {
  const root = fixture(t, { "main.py": "print('hello')", "package.json": "invalid" });
  for (const args of [[], ["missing"], ["main.py"], [".","--oops"], [".","--out"], [".","--out","."]]) {
    const result = run(root, ...args);
    assert.notEqual(result.status, 0);
    assert.ok(result.stderr);
  }
  assert.deepEqual(readdirSync(root).sort(), ["main.py", "package.json"]);
  const result = run(root, ".");
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(join(root, "repolens-report/ONBOARDING.md"), "utf8"), /main\.py/);
});

test("summarizes packages from local documentation and chooses a starting file per area", t => {
  const root = fixture(t, {
    "apps/site/README.md": "# Store\n\nBrowse the [catalog](./shop).\n\nMore details",
    "apps/site/main.tsx": "export function Store() {}",
    "packages/cart/package.json": '{"name":"cart","description":"Cart operations","main":"lib/index.js"}',
    "packages/cart/lib/index.js": "export const checkout = () => {};",
    "packages/cart/test/cart.test.js": "import '../lib';"
  });
  assert.deepEqual(analyze(root).areas, [
    { dir: "apps/site", description: "Browse the catalog.", start: "apps/site/main.tsx", count: 2 },
    { dir: "packages/cart", description: "Cart operations", start: "packages/cart/lib/index.js", count: 3 }
  ]);
});

test("empty directories produce a helpful report and force does not follow output symlinks", t => {
  const root = fixture(t, {});
  const result = run(root, ".");
  assert.equal(result.status, 0, result.stderr);
  const guide = join(root, "repolens-report/ONBOARDING.md");
  assert.match(readFileSync(guide, "utf8"), /No visible files/);
  mkdirSync(join(root, "elsewhere"));
  symlinkSync(guide, join(root, "elsewhere/index.html"));
  assert.notEqual(run(root, ".", "-o", "elsewhere", "--force").status, 0);
  assert.match(readFileSync(guide, "utf8"), /No visible files/);
});

test("traces workspace and inherited path aliases through cycles, including indirect tests", t => {
  const root = fixture(t, {
    "tsconfig.json": '{"extends":"./base"}',
    "base.json": '{"compilerOptions":{"paths":{"@/*":["src/*"]}}}',
    "src/a.ts": 'import "@lib/tools"; import "@/missing";',
    "lib/package.json": '{"name":"@lib/tools","exports":{".":{"import":"./src/index.js"}}}',
    "lib/src/index.ts": 'import "@/a";',
    "test/app.test.ts": 'import "@/a";',
    "unrelated.ts": 'import "lodash"'
  });
  const index = graph(analyze(root));
  assert.deepEqual(index.file("src/a.ts").unresolved, ["@/missing"]);
  assert.deepEqual(index.impact(["lib/src/index.ts"]), {
    direct: ["src/a.ts"], indirect: ["test/app.test.ts"], tests: ["test/app.test.ts"]
  });
  assert.deepEqual(index.why("test/app.test.ts", "lib/src/index.ts"), ["test/app.test.ts", "src/a.ts", "lib/src/index.ts"]);
  assert.deepEqual(index.why("src/a.ts", "unrelated.ts"), []);
  assert.throws(() => index.impact(["../missing"]), /missing/);
});

test("doctor separates cycles and conservative unused code candidates", t => {
  const root = fixture(t, {
    "index.ts": 'import {live as ok} from "./a"; import * as all from "./utils"; import "./missing";',
    "a.ts": 'import {b} from "./b"; export const live = 1, dead = 0;',
    "b.ts": 'export {live as b} from "./a";',
    "utils.ts": 'export const x = 1;',
    "alone.js": 'export const y = 2;',
    "self.ts": 'import "./self";',
    "test/test.ts": ''
  });
  const health = doctor(analyze(root));
  assert.deepEqual(health.cycles.sort(), [["a.ts", "b.ts"], ["self.ts"]]);
  assert.deepEqual(health.unresolved, ["index.ts → ./missing"]);
  assert.deepEqual(health.unusedFiles, ["alone.js"]);
  assert.deepEqual(health.unusedExports, ["a.ts:1 · dead"]);
});

test("Git analysis isolates staged changes and traces removed dependencies across commits", t => {
  const cwd = fixture(t, {
    "package.json": '{"name":"sample"}',
    "a.ts": 'export const first = "☀";',
    "b example.ts": 'import "./a";',
    "test/app.ts": 'import "../b example";'
  });
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=test@example.org",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd });
  git("init", "-q");
  git("add", ".");
  git("commit", "-qm", "base");
  writeFileSync(join(cwd, "a.ts"), 'import "./b example"; export const second = 1;');
  git("add", "a.ts");
  writeFileSync(join(cwd, "a.ts"), "export const third = 1;");
  const staged = changes(cwd, "HEAD", undefined, true);
  assert.deepEqual(staged.newCycles, [["a.ts", "b example.ts"]]);
  assert.deepEqual(staged.exports, ["- a.ts · first", "+ a.ts · second"]);
  assert.deepEqual(changes(cwd, "HEAD").exports, ["- a.ts · first", "+ a.ts · third"]);
  git("commit", "-qm", "cycle");
  assert.deepEqual(changes(cwd, "HEAD^", "HEAD"), staged);
  assert.equal(hotspots(cwd, "90d").find(row => row.path === "a.ts")?.commits, 2);
  rmSync(join(cwd, "a.ts"));
  assert.deepEqual(changes(cwd, "HEAD").tests, ["test/app.ts"]);
  assert.throws(() => changes(cwd, "--help"));
  assert.throws(() => hotspots(cwd, "all"), /30d/);
});

test("live reports refresh on file changes and never serve arbitrary files", t => {
  const root = fixture(t, { "src/app.ts": 'import type {T} from "./types";', "src/types.ts": "export type T = number" });
  const serve = liveReport(root);
  const first = serve("/version")!.body;
  assert.match(serve("/")!.body, /"typeOnly":true/);
  assert.match(serve("/")!.body, /function drawMap/);
  assert.equal(serve("/src/app.ts"), undefined);
  assert.equal(serve("/../package.json"), undefined);
  writeFileSync(join(root, "new.ts"), "export const changed = true;");
  assert.notEqual(serve("/version")!.body, first);
  assert.match(serve("/ONBOARDING.md")!.body, /changed/);
  assert.match(serve("/")!.body, /new.ts/);
});
