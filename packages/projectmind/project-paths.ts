import { resolveProjectPaths } from "./resolve-project-paths.ts";

// Source launches default to the directory containing the server.
export const { overviewPath, databasePath } = resolveProjectPaths(process.env, process.cwd(), import.meta.dirname);
