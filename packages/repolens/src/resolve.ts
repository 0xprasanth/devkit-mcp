import { posix } from "node:path";
import ts from "typescript";
import { resolveFile } from "./imports.ts";
import type { Read } from "./scan.ts";

type Alias = { pattern: string; targets: string[]; from: string };
type Config = { base?: string; aliases: Alias[] };

function match(pattern: string, name: string) {
  const [prefix, suffix] = pattern.split("*");
  if (suffix === undefined) return pattern === name ? "" : undefined;
  if (name.startsWith(prefix) && name.endsWith(suffix) && name.length >= prefix.length + suffix.length) {
    return name.slice(prefix.length, name.length - suffix.length);
  }
}

function targets(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(targets) : [];
}

/** Resolve only files already admitted by the scanner, including config inheritance. */
export function localModules(read: Read, paths: Set<string>, warnings: string[], overrides: Record<string, string>) {
  const aliases = Object.entries(overrides).map(([pattern, target]) => ({
    pattern, targets: [target], from: ".repolensrc.json"
  })).sort((a,b) => Number(a.pattern.includes("*")) - Number(b.pattern.includes("*")) ||
    b.pattern.split("*")[0].length - a.pattern.split("*")[0].length);
  const configs = new Map<string, Config>();
  const packages = new Map<string, { path: string; data: Record<string, unknown> }>();
  function config(path: string): Config {
    if (configs.has(path)) return configs.get(path)!;
    const result: Config = { aliases: [] };
    configs.set(path, result);
    const text = read(path);
    if (!text) return result;
    const parsed = ts.parseConfigFileTextToJson(path, text);
    if (parsed.error) {
      warnings.push(`Could not parse ${path}.`);
      return result;
    }
    const parent = parsed.config?.extends;
    if (typeof parent === "string" && parent.startsWith(".")) {
      const file = posix.join(posix.dirname(path), parent);
      const inherited = [file, file + ".json"].find(p => paths.has(p));
      if (inherited) Object.assign(result, config(inherited));
    }
    const options = parsed.config?.compilerOptions;
    if (typeof options?.baseUrl === "string") result.base = posix.join(posix.dirname(path), options.baseUrl);
    if (options?.paths) {
      result.aliases = Object.entries(options.paths).map(([pattern, values]) => ({
        pattern, targets: Array.isArray(values) ? values.filter(v => typeof v === "string") : [],
        from: result.base ? posix.join(result.base, "_") : path
      })).sort((a,b) => Number(a.pattern.includes("*")) - Number(b.pattern.includes("*")) ||
        b.pattern.split("*")[0].length - a.pattern.split("*")[0].length);
    }
    return result;
  }

  for (const path of paths) {
    if (posix.basename(path) !== "package.json") continue;
    const text = read(path);
    if (!text) continue;
    try {
      const data = JSON.parse(text);
      if (typeof data?.name === "string") packages.set(data.name, { path, data });
    } catch { /* The manifest reader reports invalid JSON. */ }
  }

  const nearest = new Map<string, Config>();
  function settings(dir: string): Config {
    if (!nearest.has(dir)) {
      const path = ["tsconfig.json", "jsconfig.json"].map(name => posix.join(dir, name)).find(p => paths.has(p));
      nearest.set(dir, path ? config(path) : dir === "." ? { aliases: [] } : settings(posix.dirname(dir)));
    }
    return nearest.get(dir)!;
  }

  return (from: string, name: string): string | null | undefined => {
    const { aliases: inherited, base } = settings(posix.dirname(from));
    let mapped = false;
    for (const alias of [...aliases, ...inherited]) {
      const capture = match(alias.pattern, name);
      if (capture === undefined) continue;
      mapped = alias.pattern !== "*";
      for (const value of alias.targets) {
        const file = resolveFile(paths, alias.from, value.replace("*", () => capture));
        if (file) return file;
      }
      break;
    }
    if (base) {
      const file = resolveFile(paths, posix.join(base, "_"), name);
      if (file) return file;
    }
    const id = name.split("/").slice(0, name.startsWith("@") ? 2 : 1).join("/");
    const pkg = packages.get(id);
    if (!pkg) return mapped ? null : undefined;
    const subpath = name.slice(id.length + 1);
    const key = subpath ? "./" + subpath : ".";
    const exports = pkg.data.exports;
    const entries: string[] = [];
    if (exports && typeof exports === "object" && Object.keys(exports).some(k => k.startsWith("."))) {
      for (const [pattern, value] of Object.entries(exports).sort(([a],[b]) => b.length - a.length)) {
        const capture = match(pattern, key);
        if (capture === undefined) continue;
        entries.push(...targets(value).map(t => t.replace("*", () => capture)));
        break;
      }
    } else if (!subpath) entries.push(...targets(exports));
    if (subpath) entries.push(subpath, "src/" + subpath);
    else entries.push(...targets([pkg.data.source, pkg.data.module, pkg.data.main]), "src/index", "index");
    for (const entry of entries) {
      const file = resolveFile(paths, pkg.path, entry);
      if (file) return file;
    }
    return null;
  };
}
