import { lstatSync, mkdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { analyze } from "./analyze.ts";
import { html, markdown } from "./render.ts";

export function run(args: string[], launcher = "pnpm") {
  const usage = `Usage: ${launcher} onboard <directory> [--out <folder>] [--force]
  Generate index.html and ONBOARDING.md in ./repolens-report by default.
  -o, --out    Select another report directory
  --force      Replace existing report files
  -h, --help   Show this help`;

  try {
    const { positionals, values } = parseArgs({ args, allowPositionals: true, options: {
      out: { type: "string", short: "o", default: "repolens-report" },
      force: { type: "boolean" }, help: { type: "boolean", short: "h" }
    }});
    if (values.help) return console.log(usage);
    if (positionals.length !== 1 || !positionals[0] || !values.out) throw new Error(usage);
    const root = realpathSync(positionals[0]);
    if (!statSync(root).isDirectory()) throw new Error("Expected a project directory.");
    const output = resolve(values.out);
    const existing = lstatSync(output, { throwIfNoEntry: false });
    if (existing && !existing.isDirectory()) throw new Error("Output must be a directory, not a file or symlink.");
    const destination = existing ? realpathSync(output) : output;
    if (root === destination) throw new Error("Choose a separate output folder.");
    const targets = ["index.html", "ONBOARDING.md"].map(name => join(destination, name));
    for (const target of targets) {
      const stats = lstatSync(target, { throwIfNoEntry: false });
      if (!stats) continue;
      if (!stats.isFile() || stats.nlink !== 1) throw new Error(`Refusing to replace ${target}`);
      if (!values.force) throw new Error(`${target} already exists. Choose --out or use --force to replace reports.`);
    }
    const report = analyze(root, destination);
    const guide = markdown(report);
    const documents = [html(report, guide), guide];
    mkdirSync(destination, { recursive: true });
    targets.forEach((file, index) => writeFileSync(file, documents[index], { flag: values.force ? "w" : "wx" }));
    console.log(`Mapped ${report.files.length} files and ${report.files.reduce((n, f) => n + f.imports.length, 0)} local imports.`);
    if (report.tour.length) console.log("Start with", report.tour[0]);
    if (report.warnings.length) console.error(`${report.warnings.length} scan warnings. See ONBOARDING.md for details.`);
    console.log(targets.join("\n"));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (import.meta.main) run(process.argv.slice(2));
