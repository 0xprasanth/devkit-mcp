import { readFileSync } from "node:fs";
import { posix } from "node:path";
import type { Report } from "./analyze.ts";

// Repository names, paths and import strings are untrusted, even in a local report.
function escape(value: string) {
  return value.replace(/[\r\n]/g, " ").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replace(/([\\`*_{}[\]()#!|~])/g, "\\$1");
}
function code(value: string) {
  return "`" + value.replace(/[\r\n]/g, " ").replaceAll("`", "ˋ") + "`";
}

export function markdown(report: Report) {
  const { files, tour, packages, warnings } = report;
  const byPath = new Map(files.map(file => [file.path, file]));
  const lines = [`# ${escape(report.name)} onboarding`, "",
    `${files.length} files · ${files.filter(f => f.kind === "Test").length} test files · ${files.reduce((n,f) => n + f.imports.length, 0)} local imports`,
    "", "[Explore the interactive map](index.html)", "", "## Suggested reading order", ""];
  if (!files.length) lines.push("No visible files found. Check the directory and its ignore rules.");
  tour.forEach((path, i) => lines.push(`${i + 1}. ${code(path)} — ${escape(byPath.get(path)!.purpose)}`));
  if (report.areas.length) lines.push("", "## Where things live", "");
  for (const area of report.areas) {
    lines.push(`- ${code(area.dir + "/")} — ${escape(area.description)} Start with ${code(area.start)}.`);
  }
  if (packages.length) lines.push("", "## Packages and commands", "");
  for (const pkg of packages) {
    lines.push(`### ${escape(pkg.name)} · ${code(pkg.path)}`, "");
    if (pkg.scripts.length) lines.push("Script names", "", pkg.scripts.map(code).join(", "), "");
    if (pkg.dependencies.length) lines.push("Runtime dependencies", "", pkg.dependencies.map(code).join(", "), "");
  }
  lines.push("", "## File map", "", "Local imports and named exports are extracted from JavaScript and TypeScript. Entry points and roles include filename-based suggestions. Other languages have path-based descriptions.", "");
  for (const [dir, group] of Map.groupBy(files, f => posix.dirname(f.path))) {
    lines.push(`### ${code(dir + "/")}`, "");
    for (const file of group) {
      lines.push(`- ${code(posix.basename(file.path))} · ${file.kind} — ${escape(file.purpose)}`);
      const tests = file.usedBy.filter(path => byPath.get(path)?.kind === "Test");
      const symbols = file.symbols.map(s => `${s.name} (line ${s.line})`);
      for (const [label, items] of [["Exports", symbols], ["Imports", file.imports], ["Imported by tests", tests],
        ["Other modules", file.external], ["Unresolved paths", file.unresolved]] as const) {
        if (items.length) lines.push(`  - ${label} · ${items.map(code).join(", ")}`);
      }
    }
    lines.push("");
  }
  if (warnings.length) lines.push("## Scan warnings", "", ...warnings.map(w => "- " + escape(w)), "");
  return lines.join("\n");
}

export function html(report: Report, guide = markdown(report)) {
  const asset = (name: string) => readFileSync(new URL("./view/" + name, import.meta.url), "utf8");
  return asset("index.html")
    .replace("/* styles */", () => asset("map.css"))
    .replace("/* controls */", () => asset("map.js").replace("/* explorer */", () => asset("explorer.js")))
    .replace("/* report */", () => JSON.stringify({ ...report, config: undefined, guide }).replaceAll("<", "\\u003c"));
}
