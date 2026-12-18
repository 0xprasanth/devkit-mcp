import { readFileSync } from "node:fs";

const commands = {
  onboard: ["<directory>", "Generate an HTML map and Markdown guide"],
  dash: ["[folder]", "Open a saved report in your browser"],
  impact: ["<file>", "List direct and indirect dependents"],
  tests: ["<file>", "Find tests through import paths"],
  why: ["<from> <to>", "Trace the shortest import path"],
  find: ["<symbol>", "Locate named exports and explicit imports"],
  doctor: ["[--ci]", "Inspect cycles, dependencies and unused code"],
  diff: ["[base]", "Review the working tree or staged changes"],
  compare: ["<base> <ref>", "Compare two committed revisions"],
  hotspots: ["", "Rank files by churn and direct dependents"],
  watch: ["[directory]", "Serve a live map on loopback"],
  context: ["<path>", "Generate Markdown for a coding assistant"],
  mcp: ["[directory]", "Start a read-only MCP server over stdio"],
  export: ["", "Print a versioned JSON report"]
};

export function isRepoLens(command: string) {
  return Object.hasOwn(commands, command);
}

export async function dispatch([command, ...args]: string[], launcher = "repolens") {
  if (command === "-v" || command === "--version") {
    const manifest = readFileSync(new URL("../package.json", import.meta.url), "utf8");
    return console.log(JSON.parse(manifest).version);
  }
  if (!isRepoLens(command)) {
    const rows = Object.entries(commands).map(([name, [params, description]]) =>
      "  " + (name + " " + params).padEnd(23) + description);
    const help = [`Usage: ${launcher} <command> [options]`, "", ...rows, "", `Run ${launcher} <command> --help for options.`].join("\n");
    if (command === undefined || command === "-h" || command === "--help") return console.log(help);
    console.error(`Unknown command: ${command}\n${help}`);
    process.exitCode = 1;
    return;
  }
  if (command === "onboard") {
    const { run } = await import("./cli.ts");
    return run(args, launcher);
  }
  if (command === "dash") {
    const { dash } = await import("./dash.ts");
    return dash(args, launcher);
  }
  const { query } = await import("./query.ts");
  await query(command, args);
}
