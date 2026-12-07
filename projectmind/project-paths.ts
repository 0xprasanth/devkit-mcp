import { join } from "node:path";

const root = import.meta.dirname;

export const overviewPath = join(root, "PROJECT.md");
export const databasePath = process.env.PROJECTMIND_DB_PATH ?? join(root, ".projectmind", "projectmind.sqlite");
