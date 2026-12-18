import { createHash } from "node:crypto";
import { basename, join, posix, resolve } from "node:path";
import { settings, type Config } from "./config.ts";
import { javascript, parseSource, resolveFile } from "./imports.ts";
import { localModules } from "./resolve.ts";
import { readSmallFile, scan, type Read } from "./scan.ts";

export type FileInfo = ReturnType<typeof parseSource> & {
  path: string; area: string; kind: string; purpose: string; usedBy: string[]; entry: string[];
};
type Package = { path: string; name: string; description?: string; scripts: string[]; dependencies: string[] };
const roles = new Map([
  ["components", "UI components"], ["routes", "Request or page routing"], ["api", "API handlers and clients"],
  ["storage", "Persistence and database access"], ["models", "Data models"], ["services", "Service logic"],
  ["hooks", "Reusable hooks"], ["utils", "Shared utilities"], ["middleware", "Request middleware"],
  ["tools", "Tool implementations"], ["scripts", "Development automation"], ["migrations", "Database migrations"],
  ["cli", "Command-line interface"], ["src", "Application source"], ["lib", "Library code"],
  ["docs", "Project documentation"], ["tests", "Automated tests"], ["test", "Automated tests"]
]);

function classify(path: string) {
  const name = posix.basename(path);
  if (/(^|\/)(__tests__|tests?|specs?)\/|\.(test|spec)\.|(^|\/)test_|_test\./i.test(path)) return "Test";
  if (/^(package\.json|Cargo\.toml|go\.mod|pyproject\.toml|pom\.xml|Gemfile|requirements\.txt)$/.test(name)) return "Manifest";
  if (/\.(mdx?|rst|adoc)$|^(README|LICENSE)/i.test(name)) return "Docs";
  if (/\.config\.|\.(jsonc?|toml|ya?ml)$|^(Dockerfile|Makefile)/i.test(name)) return "Config";
  if (/\.(css|scss|sass|less)$/.test(name)) return "Styles";
  if (javascript.test(path) || /\.(py|rs|go|java|rb|php|swift|kt|cs|c|cpp|h|sh|vue|svelte|html|sql|dart|scala|lua|ex|clj|zig)$/i.test(name)) return "Source";
  return "File";
}

function describe(file: FileInfo) {
  const {path, kind, symbols, entry, usedBy, imports} = file;
  if (entry.length) return entry.join(" · ");
  const name = posix.basename(path);
  if (kind === "Test") return imports.length ? `Exercises imports from ${imports.map(p => posix.basename(p)).slice(0, 3).join(", ")}.` : "Check expected behavior and edge cases here.";
  if (kind === "Manifest") return "Project metadata and dependency declarations.";
  if (kind === "Docs") return /^README/i.test(name) ? "Start here for project or module documentation." : "Written reference for this part of the project.";
  if (kind === "Config") return "Build, runtime or tooling configuration.";
  if (kind === "Styles") return "Visual presentation and layout.";
  const role = path.split("/").slice(0, -1).reverse().map(dir => roles.get(dir)).find(Boolean);
  const notes = [];
  if (role) notes.push(role + ".");
  if (symbols.length) notes.push(`Exports ${symbols.slice(0, 3).map(s => s.name).join(", ")}${symbols.length > 3 ? " and more" : ""}.`);
  if (usedBy.length > 1) notes.push(`Imported by ${usedBy.length} files.`);
  if (!notes.length && imports.length) notes.push(`Connects to ${imports.slice(0, 3).map(p => posix.basename(p)).join(", ")}.`);
  return notes.join(" ") || (kind === "Source" ? "Source file. No local import links detected." : "Project file.");
}

function manifest(text: string, path: string, paths: Set<string>, files: Map<string, FileInfo>): Package {
  const data = JSON.parse(text);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Expected an object");
  const name = typeof data.name === "string" && data.name ? data.name : posix.dirname(path);
  function mark(value: unknown, reason: string) {
    if (typeof value !== "string") return;
    const target = resolveFile(paths, path, value);
    const file = target && files.get(target);
    if (file && file.kind === "Source") file.entry.push(reason);
  }
  mark(data.main, `Main module of ${name}`);
  mark(data.module, `ES module of ${name}`);
  if (typeof data.bin === "string") mark(data.bin, `Executable for ${name}`);
  else for (const [bin, target] of Object.entries(data.bin ?? {})) mark(target, `CLI for ${bin}`);
  for (const [script, command] of Object.entries(data.scripts ?? {})) {
    if (typeof command !== "string" || /^(test|lint|check|build|typecheck)(:|$)/.test(script)) continue;
    const match = command.match(/(?:^|\s)(?:node|tsx|bun|ts-node|deno run)\s+(?:--[\w=-]+\s+)*["']?([^\s"']+\.[cm]?[tj]sx?)["']?(?:\s|$)/);
    if (match) mark(match[1], `Runs via ${name} → ${script}`);
  }
  const description = typeof data.description === "string" ? data.description.slice(0, 240) : undefined;
  return { path, name, description, scripts: Object.keys(data.scripts ?? {}).sort(), dependencies: Object.keys(data.dependencies ?? {}).sort() };
}

function areaOf(path: string) {
  const parts = path.split("/");
  if (parts.length === 1) return ".";
  if (parts.length > 2 && ["packages", "apps", "services", "src"].includes(parts[0])) {
    return parts.slice(0, 2).join("/");
  }
  return parts[0];
}

/** Group workspace projects separately and give readers a first file for each area. */
function areas(read: Read, files: FileInfo[], packages: Package[]) {
  const manifests = new Map(packages.map(pkg => [posix.dirname(pkg.path), pkg]));
  const groups = Map.groupBy(files, file => areaOf(file.path));
  return [...groups].map(([dir, members]) => {
    const overview = members.find(f => posix.dirname(f.path) === dir && /^README\.md$/i.test(posix.basename(f.path)))
      ?? members.find(f => f.path === posix.join(dir, "PROJECT.md"));
    const entry = members.find(f => f.entry.length);
    const first = entry ?? overview ?? members.find(f => f.kind === "Source") ?? members[0];
    let description = manifests.get(dir)?.description;
    if (!description && overview) {
      const text = read(overview.path);
      const lead = text?.trim().split(/\r?\n\s*\r?\n/, 2).find(block => /^\p{L}/u.test(block));
      description = lead?.slice(0, 1024).replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s+/g, " ");
      if (description && description.length > 240) description = description.slice(0, 237).replace(/\s+\S*$/, "") + "…";
    }
    const role = roles.get(posix.basename(dir));
    return { dir, count: members.length, start: first.path, description: description || (role ? role + "." : first.purpose) };
  });
}

type Parsed = ReturnType<typeof parseSource>;
export type ScanCache = { inventory?: string; sources: Map<string, { hash: string; parsed: Parsed }> };

export function analyze(directory: string, output?: string, cache?: ScanCache) {
  const root = resolve(directory);
  const warnings: string[] = [];
  const config = settings(root);
  const paths = new Set(scan(root, output, warnings, config.exclude));
  const metadata = new Map<string, string | undefined>();
  function read(path: string) {
    if (metadata.has(path)) return metadata.get(path);
    const text = readSmallFile(join(root, path), path, warnings);
    if (!javascript.test(path)) metadata.set(path, text);
    return text;
  }
  // A new path or resolution setting can change imports in otherwise untouched files.
  if (cache) {
    const hash = createHash("sha256").update(JSON.stringify(config));
    for (const path of paths) {
      hash.update(JSON.stringify([path, /\.jsonc?$/i.test(path) ? read(path) : undefined]));
    }
    const inventory = hash.digest("hex");
    if (cache.inventory !== inventory) cache.sources.clear();
    cache.inventory = inventory;
  }
  return analyzeFiles(root, paths, read, warnings, config, cache);
}

export function analyzeFiles(root: string, paths: Set<string>, read: Read, warnings: string[], config: Config, cache?: ScanCache) {
  const local = localModules(read, paths, warnings, config.aliases);
  const files = new Map<string, FileInfo>();
  const packages: Package[] = [];
  for (const path of paths) {
    const file: FileInfo = {path, area: areaOf(path), kind: classify(path), entry: [], purpose: "", usedBy: [],
      imports: [], external: [], unresolved: [], symbols: [], references: []};
    files.set(path, file);
    if (!javascript.test(path)) continue;
    const text = read(path);
    if (text === undefined) continue;
    try {
      const hash = cache ? createHash("sha256").update(text).digest("hex") : "";
      const previous = cache?.sources.get(path);
      const parsed = previous?.hash === hash ? previous.parsed : parseSource(path, text, paths, local);
      cache?.sources.set(path, { hash, parsed });
      Object.assign(file, parsed);
    } catch {
      warnings.push(`Could not parse ${path}.`);
    }
  }
  for (const file of files.values()) {
    for (const target of file.imports) files.get(target)!.usedBy.push(file.path);
    if (posix.basename(file.path) !== "package.json") continue;
    const text = read(file.path);
    if (text === undefined) continue;
    try {
      packages.push(manifest(text, file.path, paths, files));
    } catch {
      warnings.push(`Could not parse ${file.path}.`);
    }
  }
  const list = [...files.values()];
  const entries = list.filter(f => f.entry.length);
  for (const file of list) {
    if (!file.entry.length && file.kind === "Source" &&
      /^(main|index|app|server|cli|__main__|manage|program)\.\w+$/i.test(posix.basename(file.path))) {
      file.entry.push("Possible entry point based on filename");
    }
    file.purpose = describe(file);
  }
  const sources = list.filter(f => f.kind === "Source").sort((a,b) => b.usedBy.length - a.usedBy.length);
  const start = entries[0] ?? sources.find(f => f.entry.length) ?? sources[0] ?? list[0];
  const tour = new Set<string>();
  if (start) {
    tour.add(start.path);
    for (const path of start.imports.slice(0, 3)) tour.add(path);
    for (const file of entries.slice(0, 3)) tour.add(file.path);
    for (const file of sources.slice(0, 3)) tour.add(file.path);
    const test = list.find(f => f.kind === "Test" && f.imports.some(path => tour.has(path))) ?? list.find(f => f.kind === "Test");
    if (test) tour.add(test.path);
    const readme = list.find(f => /^README\b/i.test(f.path));
    if (readme) tour.add(readme.path);
  }
  const name = packages.find(pkg => pkg.path === "package.json")?.name ?? basename(root);
  return { name: name === "." ? basename(root) : name, files: list, packages, tour: [...tour],
    areas: areas(read, list, packages), warnings, config };
}

export type Report = ReturnType<typeof analyze>;
