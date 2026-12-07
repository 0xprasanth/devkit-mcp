/**
 * Resolve PROJECTMIND_ROOT from the launch directory, defaulting to the server directory when unset.
 * Use that root for PROJECT.md and the default database. PROJECTMIND_DB_PATH overrides only the database location.
 */

import { statSync } from "node:fs";
import { join, resolve } from "node:path";

const configuredRoot = process.env.PROJECTMIND_ROOT;
const root = configuredRoot === undefined ? import.meta.dirname : resolve(configuredRoot);
if (configuredRoot === "" || !statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
  throw new Error(`PROJECTMIND_ROOT must identify an existing directory (received "${configuredRoot}", resolved to "${root}")`);
}

export const overviewPath = join(root, "PROJECT.md");
export const databasePath = process.env.PROJECTMIND_DB_PATH ?? join(root, ".projectmind", "projectmind.sqlite");
