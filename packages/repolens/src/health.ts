import type { FileInfo, Report } from "./analyze.ts";
import { javascript } from "./imports.ts";

// Iterative Kosaraju traversal avoids recursion limits on long import chains.
function cycleGroups(files: FileInfo[]) {
  const nodes = new Map(files.map(f => [f.path, f]));
  const seen = new Set<string>();
  const order: string[] = [];
  for (const file of files) {
    if (seen.has(file.path)) continue;
    const stack = [{ file, next: 0 }];
    seen.add(file.path);
    while (stack.length) {
      const frame = stack.at(-1)!;
      const next = frame.file.imports[frame.next++];
      if (next === undefined) {
        order.push(frame.file.path);
        stack.pop();
      } else if (!seen.has(next)) {
        seen.add(next);
        stack.push({ file: nodes.get(next)!, next: 0 });
      }
    }
  }

  const cycles: string[][] = [];
  for (const path of order.reverse()) {
    if (!seen.delete(path)) continue;
    const group = [path];
    for (const name of group) {
      for (const parent of nodes.get(name)!.usedBy) if (seen.delete(parent)) group.push(parent);
    }
    if (group.length > 1 || nodes.get(path)!.imports.includes(path)) cycles.push(group.sort());
  }
  return cycles;
}

function within(path: string, prefix: string) {
  const dir = prefix.replace(/\/$/, "");
  return dir === "." || path === dir || path.startsWith(dir + "/");
}

export function doctor({ files, warnings, config }: Report) {
  const boundaries: string[] = [];
  const cycles = cycleGroups(files);
  const unresolved: string[] = [], unusedFiles: string[] = [], unusedExports: string[] = [];
  const references = new Map<string, Set<string>>();
  for (const file of files) {
    for (const target of file.imports) {
      if (config.boundaries.some(rule => within(file.path, rule.from) && within(target, rule.to))) {
        boundaries.push(`${file.path} → ${target}`);
      }
    }
    for (const name of file.unresolved) unresolved.push(`${file.path} → ${name}`);
    for (const { target, names } of file.references) {
      const used = references.get(target) ?? new Set();
      for (const name of names) used.add(name);
      references.set(target, used);
    }
  }
  for (const file of files) {
    if (file.kind !== "Source" || file.entry.length || !javascript.test(file.path) || /\.d\.[cm]?ts$/.test(file.path)) continue;
    if (!file.usedBy.length) {
      unusedFiles.push(file.path);
      continue;
    }
    const used = references.get(file.path);
    if (used?.has("*")) continue;
    for (const symbol of file.symbols) {
      if (!used?.has(symbol.name)) unusedExports.push(`${file.path}:${symbol.line} · ${symbol.name}`);
    }
  }
  return { cycles, unresolved, boundaries, unusedFiles, unusedExports, warnings };
}

export function healthText(result: ReturnType<typeof doctor>) {
  const groups = [
    ["Circular groups", result.cycles.map(group => group.join(", "))],
    ["Forbidden imports", result.boundaries],
    ["Unresolved imports", result.unresolved],
    ["Potentially unused files", result.unusedFiles],
    ["Potentially unused exports", result.unusedExports],
    ["Scan warnings", result.warnings]
  ] as const;
  return groups.map(([title, items]) => [`${title} (${items.length})`, ...items.map(item => "  " + item)].join("\n")).join("\n");
}
