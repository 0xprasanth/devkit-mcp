import { execFileSync } from "node:child_process";
import ignore from "ignore";
import { settings } from "./config.ts";
import { posix } from "node:path";
import { parseArgs } from "node:util";
import { analyze, analyzeFiles, type Report } from "./analyze.ts";
import { graph } from "./graph.ts";
import { doctor } from "./health.ts";
import { javascript } from "./imports.ts";
import { limit, visible } from "./scan.ts";

function git(root: string, args: string[], input?: string) {
  return execFileSync("git", ["--no-pager", "--no-optional-locks", ...args], {
    cwd: root, input, maxBuffer: 64 * 1024 * 1024, timeout: 30000,
    stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, GIT_NO_LAZY_FETCH: "1" }
  });
}

function list(root: string, ...args: string[]) {
  return git(root, args).toString().split("\0").filter(Boolean);
}

function revision(root: string, ref: string) {
  return git(root, ["rev-parse", "--verify", "--end-of-options", ref + "^{commit}"]).toString().trim();
}

// Read Git objects directly so comparison never checks out either revision.
function snapshot(root: string, commit?: string) {
  const config = settings(root);
  const excluded = ignore({ ignorecase: false }).add(config.exclude);
  const records = commit ? list(root, "ls-tree", "-rz", commit) : list(root, "ls-files", "-sz");
  const paths = new Set<string>();
  const blobs = new Map<string, string>();
  for (const row of records) {
    const tab = row.indexOf("\t");
    const fields = row.slice(0, tab).split(" ");
    const path = row.slice(tab + 1);
    if (!commit && fields[2] !== "0") throw new Error("Resolve Git index conflicts before comparing.");
    if (!fields[0].startsWith("100") || !visible(path) || excluded.ignores(path)) continue;
    paths.add(path);
    if (javascript.test(path) || /\.(json|jsonc|md)$/i.test(path)) blobs.set(path, fields[commit ? 2 : 1]);
  }
  const warnings: string[] = [];
  const contents = new Map<string, string>();
  const entries = [...blobs];
  for (let i = 0; i < entries.length; i += 40) {
    const batch = entries.slice(i, i + 40);
    const ids = batch.map(([, id]) => id).join("\n") + "\n";
    const sizes = git(root, ["cat-file", "--batch-check=%(objectsize)"], ids).toString().split("\n");
    const small = batch.filter(([path], n) => {
      if (Number(sizes[n]) <= limit) return true;
      warnings.push(`Skipped contents of ${path}.`);
      return false;
    });
    if (!small.length) continue;
    const data = git(root, ["cat-file", "--batch"], small.map(([, id]) => id).join("\n") + "\n");
    let offset = 0;
    for (const [path] of small) {
      const start = data.indexOf(10, offset) + 1;
      const size = Number(data.toString("ascii", offset, start).trim().split(" ")[2]);
      contents.set(path, data.toString("utf8", start, start + size));
      offset = start + size + 1;
    }
  }
  return analyzeFiles(root, paths, path => contents.get(path), warnings, config);
}

export function changes(root: string, base: string, target?: string, staged = false) {
  const left = revision(root, base);
  const right = target ? revision(root, target) : undefined;
  const names = list(root, "diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--name-only", "-z",
    ...(staged ? ["--cached"] : []), left, ...(right ? [right] : []), "--");
  const before = snapshot(root, left);
  const after = right || staged ? snapshot(root, right) : analyze(root);
  return review(names, before, after);
}

function review(names: string[], before: Report, after: Report) {
  const dependents = new Set<string>(), tests = new Set<string>(), packages = new Set<string>();
  function inspect(report: Report) {
    const files = new Map(report.files.map(f => [f.path, f]));
    const paths = names.filter(path => files.has(path));
    const impact = graph(report).impact(paths);
    for (const path of [...impact.direct, ...impact.indirect]) dependents.add(path);
    for (const path of impact.tests) tests.add(path);
    const manifests = new Map(report.packages.map(pkg => [posix.dirname(pkg.path), pkg.name]));
    for (const path of [...paths, ...impact.direct, ...impact.indirect]) {
      let dir = posix.dirname(path);
      while (dir !== "." && !manifests.has(dir)) dir = posix.dirname(dir);
      if (manifests.has(dir)) packages.add(manifests.get(dir)!);
    }
    return files;
  }
  const old = inspect(before), current = inspect(after);
  const changed = names.filter(path => old.has(path) || current.has(path));
  const exports: string[] = [];
  for (const path of changed) {
    const a = new Set(old.get(path)?.symbols.map(s => s.name));
    const b = new Set(current.get(path)?.symbols.map(s => s.name));
    for (const name of a) if (!b.has(name)) exports.push(`- ${path} · ${name}`);
    for (const name of b) if (!a.has(name)) exports.push(`+ ${path} · ${name}`);
  }
  const existing = new Set(doctor(before).cycles.map(group => group.join("\0")));
  const newCycles = doctor(after).cycles.filter(group => !existing.has(group.join("\0")));
  return { changed, packages: [...packages], dependents: [...dependents], tests: [...tests].filter(path => current.has(path)),
    exports, newCycles, warnings: [...before.warnings, ...after.warnings] };
}

export function hotspots(root: string, since: string) {
  if (!/^[1-9]\d{0,4}d$/.test(since)) throw new Error("Expected a time window like 30d.");
  const counts = new Map<string, number>();
  for (const path of list(root, "log", "--no-merges", "--no-renames", "--format=", "--name-only", "-z",
    "--since=" + since.slice(0, -1) + " days ago", "--")) {
    counts.set(path, (counts.get(path) ?? 0) + 1);
  }
  return analyze(root).files.filter(f => counts.has(f.path)).map(f => {
    const commits = counts.get(f.path)!;
    return { path: f.path, commits, dependents: f.usedBy.length, score: commits * (1 + f.usedBy.length) };
  }).sort((a,b) => b.score - a.score);
}

export function gitQuery(command: string, args: string[]) {
  const pattern = command === "diff" ? "diff [base] | diff --staged" :
    command === "compare" ? "compare <base> <ref>" : "hotspots [--since 90d]";
  const usage = `Usage: repolens ${pattern} [--json]`;
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    help: { type: "boolean", short: "h" }, json: { type: "boolean" }, since: { type: "string" }, staged: { type: "boolean" }
  }});
  if (values.help) return console.log(usage);
  if (values.staged && command !== "diff" || values.since !== undefined && command !== "hotspots") throw new Error(usage);
  const root = process.cwd();
  if (git(root, ["rev-parse", "--show-prefix"]).toString().trim()) throw new Error("Run from the Git root.");
  if (command === "hotspots") {
    if (positionals.length) throw new Error(usage);
    const rows = hotspots(root, values.since ?? "90d");
    if (values.json) return console.log(JSON.stringify(rows, null, 2));
    console.log("Score\tCommits\tDependents\tFile");
    for (const row of rows) console.log([row.score, row.commits, row.dependents, row.path].join("\t"));
    return;
  }
  if (command === "compare" ? positionals.length !== 2 : positionals.length > (values.staged ? 0 : 1)) throw new Error(usage);
  const result = changes(root, positionals[0] ?? "HEAD", positionals[1], values.staged);
  if (values.json) return console.log(JSON.stringify(result, null, 2));
  for (const [label, items] of Object.entries(result)) {
    console.log(`${label} (${items.length})`);
    for (const item of items) console.log("  " + (Array.isArray(item) ? item.join(", ") : item));
  }
}
