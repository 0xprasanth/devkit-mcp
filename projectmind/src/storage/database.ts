import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { drizzle } from "drizzle-orm/node-sqlite";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { databasePath } from "../../project-paths.ts";

mkdirSync(dirname(databasePath), { recursive: true });
export const db = new DatabaseSync(databasePath);
/** Expose lowercase conversion to SQLite for case-insensitive searches. Non-string inputs yield SQL NULL. */
db.function("fold", { deterministic: true }, value => typeof value === "string" ? value.toLowerCase() : null);
export const orm = drizzle({ client: db });
db.exec("PRAGMA busy_timeout = 5000");
const migrations = readMigrationFiles({ migrationsFolder: resolve(import.meta.dirname, "../../drizzle") });
/**
 * Reserve the writer before checking the journal so concurrent servers apply each migration once.
 * Commit the migration SQL and its journal entry together while WAL readers can stay connected.
 */
orm.transaction(() => {
  db.exec(`CREATE TABLE IF NOT EXISTS __drizzle_migrations (
    id INTEGER PRIMARY KEY, hash TEXT NOT NULL, created_at NUMERIC, name TEXT UNIQUE, applied_at TEXT
  )`);
  const applied = db.prepare("SELECT 1 FROM __drizzle_migrations WHERE name = ?");
  const record = db.prepare("INSERT INTO __drizzle_migrations (hash, created_at, name, applied_at) VALUES (?, ?, ?, ?)");
  for (const migration of migrations) {
    if (applied.get(migration.name)) continue;
    for (const statement of migration.sql) db.exec(statement);
    record.run(migration.hash, migration.folderMillis, migration.name, new Date().toISOString());
  }
}, { behavior: "immediate" });

/** Execute SQL with bound values and return all result rows, or an empty array when there are no matches. */
export function all(sql: string, ...values: SQLInputValue[]) {
  return db.prepare(sql).all(...values);
}
/** Execute SQL with bound values and return the first result row, or null when there is no match. */
export function one(sql: string, ...values: SQLInputValue[]) {
  return db.prepare(sql).get(...values) ?? null;
}
