import { customType, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Declare module columns as SQLite text with NOCASE collation to preserve the existing schema. */
const moduleName = customType<{ data: string }>({ dataType: () => "text collate nocase" });

export const knowledge = sqliteTable("knowledge", {
  id: integer().primaryKey(),
  title: text(),
  body: text(),
  module: moduleName(),
  kind: text({ enum: ["note", "standard"] }),
});

export const decisionStatuses = ["proposed", "accepted", "rejected", "superseded"] as const;

export const decisions = sqliteTable("decisions", {
  id: integer().primaryKey(),
  title: text(),
  rationale: text(),
  status: text({ enum: decisionStatuses }).notNull().default("accepted"),
  context: text(),
  consequences: text(),
  module: moduleName(),
});

export const sessions = sqliteTable("sessions", {
  id: integer().primaryKey(),
  summary: text(),
  next_step: text(),
});

export const tasks = sqliteTable("tasks", {
  id: integer().primaryKey(),
  title: text(),
  module: moduleName(),
  status: text().default("todo"),
});

export const bugs = sqliteTable("bugs", {
  id: integer().primaryKey(),
  title: text(),
  details: text(),
  module: moduleName(),
});

export const links = sqliteTable("links", {
  knowledge_id: integer().references(() => knowledge.id),
  target_type: text({ enum: ["knowledge", "decision", "task"] }),
  target_id: integer(),
}, table => [primaryKey({ columns: [table.knowledge_id, table.target_type, table.target_id] })]);
