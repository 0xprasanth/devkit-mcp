import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { databasePath } from "../../project-paths.ts";

mkdirSync(dirname(databasePath), { recursive: true });
export const db = new DatabaseSync(databasePath);
db.function("fold", { deterministic: true }, value => typeof value === "string" ? value.toLowerCase() : null);
db.exec(`
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS knowledge (id INTEGER PRIMARY KEY, title TEXT, body TEXT, module TEXT COLLATE NOCASE, kind TEXT);
  CREATE TABLE IF NOT EXISTS decisions (id INTEGER PRIMARY KEY, title TEXT, rationale TEXT, module TEXT COLLATE NOCASE);
  CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY, summary TEXT, next_step TEXT);
  CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY, title TEXT, module TEXT COLLATE NOCASE, status TEXT DEFAULT 'todo');
  CREATE TABLE IF NOT EXISTS bugs (id INTEGER PRIMARY KEY, title TEXT, details TEXT, module TEXT COLLATE NOCASE);
  CREATE TABLE IF NOT EXISTS links (knowledge_id INTEGER REFERENCES knowledge(id), target_type TEXT, target_id INTEGER,
    PRIMARY KEY (knowledge_id, target_type, target_id));
`);

export function all(sql: string, ...values: SQLInputValue[]) {
  return db.prepare(sql).all(...values);
}
export function one(sql: string, ...values: SQLInputValue[]) {
  return db.prepare(sql).get(...values) ?? null;
}
