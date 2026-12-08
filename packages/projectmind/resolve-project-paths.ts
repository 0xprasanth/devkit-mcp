import { statSync } from "node:fs";
import { join, resolve } from "node:path";
import { ProjectMindError } from "./src/errors.ts";

/** Resolve the selected project in the launch directory, with an independent database override. */
export function resolveProjectPaths(env: NodeJS.ProcessEnv, cwd: string, defaultRoot: string) {
  const configuredRoot = env.PROJECTMIND_ROOT;
  const root = configuredRoot === undefined ? defaultRoot : resolve(cwd, configuredRoot);
  const message = `PROJECTMIND_ROOT must identify an existing directory (resolved to "${root}")`;

  let isDirectory: boolean | undefined;
  try {
    isDirectory = statSync(root, { throwIfNoEntry: false })?.isDirectory();
  } catch (cause) {
    throw new ProjectMindError("INVALID_PROJECT_ROOT", message, { path: root }, cause);
  }
  if (configuredRoot === "" || !isDirectory) {
    throw new ProjectMindError("INVALID_PROJECT_ROOT", message, { path: root });
  }

  return {
    overviewPath: join(root, "PROJECT.md"),
    databasePath: env.PROJECTMIND_DB_PATH ?? join(root, ".projectmind", "projectmind.sqlite"),
  };
}
