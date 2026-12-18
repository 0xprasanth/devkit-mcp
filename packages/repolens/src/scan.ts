import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import ignore from "ignore";

const excluded = new Set(["node_modules", "bower_components", "vendor", "dist", "build", "target",
  "coverage", "out", "__pycache__", "venv", "repolens-report"]);
const generated = /(?:\.min\.[cm]?js|\.map|\.lock|\.pem|\.key|\.pfx|\.p12|\.sqlite(?:-.*)?|\.db|\.tgz|\.zip|\.wasm|\.class|\.pyc|\.o|\.exe|\.dll|\.so|\.dylib)$|^(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|id_rsa|id_ed25519)$/i;
export const limit = 1024 * 1024;

export function visible(path: string) {
  const parts = path.split("/");
  const name = parts.pop()!;
  return !name.startsWith(".") && !generated.test(name) && parts.every(p => !p.startsWith(".") && !excluded.has(p));
}

export type Read = (path: string) => string | undefined;

export function readSmallFile(path: string, name: string, warnings: string[]) {
  try {
    if (statSync(path).size <= limit) return readFileSync(path, "utf8");
    warnings.push(`Skipped contents of ${name} (over 1 MiB).`);
  } catch {
    warnings.push(`Could not read ${name}.`);
  }
}

type Rule = { prefix: string; matcher: ReturnType<typeof ignore> };

/** Only follow regular directory entries. A nested .gitignore uses paths relative to its directory. */
export function scan(root: string, output: string | undefined, warnings: string[], exclude: string[] = []) {
  const custom = ignore({ ignorecase: false }).add(exclude);
  const paths: string[] = [];
  function visit(prefix: string, rules: Rule[]) {
    const directory = join(root, prefix);
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch (error) {
      if (!prefix) throw error;
      warnings.push(`Could not list ${prefix}.`);
      return;
    }
    if (entries.some(entry => entry.name === ".gitignore" && entry.isFile())) {
      const patterns = readSmallFile(join(directory, ".gitignore"), prefix + ".gitignore", warnings);
      if (patterns === undefined) throw new Error(`Cannot apply ${prefix}.gitignore`);
      rules = [...rules, { prefix, matcher: ignore({ ignorecase: false }).add(patterns) }];
    }
    for (const entry of entries) {
      const { name } = entry;
      const folder = entry.isDirectory();
      if (name.startsWith(".") || (!folder && !entry.isFile())) continue;
      if (folder ? excluded.has(name) : generated.test(name)) continue;
      const path = prefix + name + (folder ? "/" : "");
      if (custom.ignores(path)) continue;
      if (output && resolve(root, path) === output) continue;
      let ignored = false;
      for (const rule of rules) {
        const match = rule.matcher.test(path.slice(rule.prefix.length));
        if (match.ignored || match.unignored) ignored = match.ignored;
      }
      if (ignored) continue;
      if (folder) visit(path, rules);
      else paths.push(path);
    }
  }
  visit("", []);
  return paths.sort();
}
