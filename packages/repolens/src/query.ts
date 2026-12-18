import { parseArgs } from "node:util";
import { analyze } from "./analyze.ts";
import { doctor, healthText } from "./health.ts";
import { contextQuery } from "./context.ts";
import { watchProject } from "./watch.ts";
import { gitQuery } from "./git.ts";
import { graph } from "./graph.ts";

const usage = {
  doctor: "doctor [--ci]",
  find: "find <symbol>",
  export: "export [--format json]",
  impact: "impact <file>",
  tests: "tests <file>",
  why: "why <from> <to>"
};

export async function query(command: string, args: string[]) {
  try {
    if (command === "context") return contextQuery(args);
    if (command === "mcp") {
      const { startServer } = await import("./mcp.ts");
      await startServer(args);
      return;
    }
    if (command === "watch") return watchProject(args);
    if (["diff", "compare", "hotspots"].includes(command)) return gitQuery(command, args);
    const help = `Usage: repolens ${usage[command as keyof typeof usage]} [--json]\nPaths are relative to the current directory.`;
    const { positionals, values } = parseArgs({ args, allowPositionals: true, options: {
      ci: { type: "boolean" }, format: { type: "string" },
      json: { type: "boolean" }, help: { type: "boolean", short: "h" }
    }});
    if (values.help) return console.log(help);
    if (values.ci && command !== "doctor") throw new Error(help);
    if (values.format !== undefined && (command !== "export" || values.format !== "json")) throw new Error(help);
    const count = ["doctor", "export"].includes(command) ? 0 : command === "why" ? 2 : 1;
    if (positionals.length !== count) throw new Error(help);
    const report = analyze(".");
    if (command === "export") {
      const { config, ...data } = report;
      return console.log(JSON.stringify({ schemaVersion: 1, ...data }));
    }
    if (command === "doctor") {
      const health = doctor(report);
      if (values.ci && report.config.failOn.some(check => health[check].length)) process.exitCode = 2;
      return console.log(values.json ? JSON.stringify(health, null, 2) : healthText(health));
    }
    const index = graph(report);
    const [from, to] = positionals;
    const result = command === "find" ? {
      declarations: report.files.flatMap(file => file.symbols.filter(s => s.name === from).map(s => `${file.path}:${s.line}`)),
      importers: report.files.filter(file => file.references.some(ref => ref.names.includes(from))).map(file => file.path)
    } : command === "why" ? { path: index.why(from, to) }
      : command === "tests" ? { tests: index.impact([from]).tests } : index.impact([from]);
    if (values.json) return console.log(JSON.stringify(result, null, 2));
    for (const [key, paths] of Object.entries(result)) {
      console.log(`${key} (${paths.length})`);
      if (paths.length) console.log("  " + paths.join(key === "path" ? " → " : "\n  "));
    }
    for (const warning of report.warnings) console.error(warning);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
