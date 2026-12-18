#!/usr/bin/env node
import { readFileSync } from "node:fs";

const [command, ...args] = process.argv.slice(2);
const help = `Usage: repolens <command> [options]

  onboard <directory>   Generate an HTML map and Markdown guide
  impact <file>         List direct and indirect dependents
  tests <file>          Find tests through import paths
  why <from> <to>       Trace the shortest import path
  doctor                Inspect cycles, unresolved paths and unused code
  diff [base]           Review the working tree or staged changes
  compare <base> <ref>  Compare two committed revisions
  hotspots              Rank files by churn and direct dependents
  watch [directory]     Serve a live map on loopback
  context <path>        Generate focused Markdown for a coding assistant
  mcp [directory]       Start a read-only MCP server over stdio
  dash [report-folder]  Open a saved report in your browser

Run repolens <command> --help for options.`;

switch (command) {
  case "onboard": {
    const { run } = await import("../dist/cli.js");
    run(args, "repolens");
    break;
  }
  case "doctor":
  case "diff":
  case "compare":
  case "hotspots":
  case "watch":
  case "context":
  case "mcp":
  case "impact":
  case "tests":
  case "why": {
    const { query } = await import("../dist/query.js");
    await query(command, args);
    break;
  }
  case "dash": {
    const { dash } = await import("../dist/dash.js");
    dash(args, "repolens");
    break;
  }
  case "-v":
  case "--version": {
    const manifest = readFileSync(new URL("../package.json", import.meta.url), "utf8");
    console.log(JSON.parse(manifest).version);
    break;
  }
  case undefined:
  case "-h":
  case "--help":
    console.log(help);
    break;
  default:
    console.error(`Unknown command: ${command}\n${help}`);
    process.exitCode = 1;
}
