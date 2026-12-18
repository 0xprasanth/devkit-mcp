import { posix } from "node:path";
import type { Report } from "./analyze.ts";

export function graph(report: Report) {
  const files = new Map(report.files.map(file => [file.path, file]));
  function file(path: string) {
    const item = files.get(path) ?? files.get(posix.normalize(path));
    if (!item) throw new Error(`File outside the scan or missing: ${path}`);
    return item;
  }

  // Store a single shortest predecessor per file, even in cyclic graphs.
  function walk(roots: string[], direction: "imports" | "usedBy", stop?: string) {
    const parents = new Map<string, string | null>(roots.map(path => [file(path).path, null]));
    for (const path of parents.keys()) {
      if (stop && parents.has(stop)) break;
      for (const next of file(path)[direction]) if (!parents.has(next)) parents.set(next, path);
    }
    return parents;
  }

  function impact(paths: string[]) {
    const parents = walk(paths, "usedBy");
    const direct: string[] = [], indirect: string[] = [], tests: string[] = [];
    for (const [path, parent] of parents) {
      if (file(path).kind === "Test") tests.push(path);
      if (parent !== null) (parents.get(parent) === null ? direct : indirect).push(path);
    }
    return { direct, indirect, tests };
  }

  function why(from: string, to: string) {
    const end = file(to).path;
    const parents = walk([from], "imports", end);
    const path: string[] = [];
    if (parents.has(end)) {
      for (let step: string | null = end; step !== null; step = parents.get(step)!) path.push(step);
    }
    return path.reverse();
  }

  return { file, impact, why };
}
