import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const configName = ".repolensrc.json";
const checks = z.enum(["cycles", "unresolved", "boundaries", "unusedFiles", "unusedExports", "warnings"]);
const prefix = z.string().min(1).regex(/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[^\\*]+$/);
const pattern = z.string().min(1).regex(/^[^*]*\*?[^*]*$/);

const schema = z.strictObject({
  version: z.literal(1).default(1),
  exclude: z.array(z.string().min(1)).default([]),
  aliases: z.record(pattern, pattern).default({}),
  boundaries: z.array(z.strictObject({ from: prefix, to: prefix })).default([]),
  failOn: z.array(checks).default(["cycles", "unresolved", "boundaries", "warnings"])
});

export type Config = z.infer<typeof schema>;

export function settings(root: string): Config {
  const path = join(root, configName);
  const stats = lstatSync(path, { throwIfNoEntry: false });
  if (!stats) return schema.parse({});
  if (!stats.isFile() || stats.size > 1024 * 1024) throw new Error(`Expected a regular ${configName} up to 1 MiB.`);
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error(`Could not read JSON from ${configName}.`);
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Invalid ${configName} at ${issue.path.join(".") || "root"} · ${issue.message}`);
  }
  return parsed.data;
}
