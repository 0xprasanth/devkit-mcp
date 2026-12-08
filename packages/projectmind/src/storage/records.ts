import { missingRecord, ProjectMindError } from "../errors.ts";
import { eq, sql } from "drizzle-orm";
import { all, one, orm } from "./database.ts";
import { decisions as decisionTable, knowledge, links } from "./schema.ts";

type KnowledgeFields = Pick<typeof knowledge.$inferInsert, "title" | "body" | "module" | "kind">;

/** Insert a note or standard and return the stored row, including its generated ID. */
export function saveKnowledge(title: string, body: string, module: string | undefined, kind: KnowledgeFields["kind"]) {
  return orm.insert(knowledge).values({ title, body, module, kind }).returning().get();
}

/** Return the row from a knowledge lookup or write. Throw an error naming the requested ID if no row was returned. */
function requireKnowledge(row: typeof knowledge.$inferSelect | undefined, id: number) {
  if (!row) throw missingRecord("knowledge", id);
  return row;
}

/** Fetch one note or standard by ID. An unknown ID raises an error. */
export function getKnowledge(id: number) {
  return requireKnowledge(orm.select().from(knowledge).where(eq(knowledge.id, id)).get(), id);
}

/**
 * Update the supplied fields and return the edited row. Set module to null to clear it.
 * @throws If the patch is empty or the ID does not exist.
 */
export function updateKnowledge(id: number, changes: KnowledgeFields) {
  if (!Object.keys(changes).length) throw new ProjectMindError("INVALID_OPERATION", "Provide at least one knowledge field to update");
  return requireKnowledge(orm.update(knowledge).set(changes).where(eq(knowledge.id, id)).returning().get(), id);
}

/**
 * Delete a knowledge record and its incoming and outgoing links in one transaction.
 * Return the deleted row. An unknown ID rolls back the transaction and raises an error.
 */
export function deleteKnowledge(id: number) {
  return orm.transaction(tx => {
    tx.delete(links).where(sql`${links.knowledge_id} = ${id} OR
      (${links.target_type} = 'knowledge' AND ${links.target_id} = ${id})`).run();
    return requireKnowledge(tx.delete(knowledge).where(eq(knowledge.id, id)).returning().get(), id);
  }, { behavior: "immediate" });
}

/** Find literal substrings in lowercased titles and bodies and return matches in ascending ID order. */
export function searchKnowledge(query: string) {
  return all(`SELECT * FROM knowledge
    WHERE instr(fold(title), fold(?)) OR instr(fold(body), fold(?)) ORDER BY id`, query, query);
}

/** List standards by ascending ID. A module selects its own standards plus global ones. Omitting it selects all standards. */
export function codingStandards(module?: string) {
  return all(`SELECT * FROM knowledge
    WHERE kind = 'standard' AND (? IS NULL OR module IS NULL OR fold(module) = fold(?))
    ORDER BY id`, module ?? null, module ?? null);
}

type DecisionFields = Omit<typeof decisionTable.$inferInsert, "id">;

/** Add an architectural decision record and return its assigned ID and status. */
export function recordDecision(fields: DecisionFields) {
  return orm.insert(decisionTable).values(fields).returning().get();
}

/** Read the full architectural decision record by ID or report a missing decision. */
export function getDecision(id: number) {
  const row = orm.select().from(decisionTable).where(eq(decisionTable.id, id)).get();
  if (!row) throw missingRecord("decision", id);
  return row;
}

/** Apply only the supplied fields, preserving the decision ID used by existing links. */
export function updateDecision(id: number, changes: DecisionFields) {
  if (!Object.keys(changes).length) throw new ProjectMindError("INVALID_OPERATION", "Provide at least one decision field to update");
  const row = orm.update(decisionTable).set(changes).where(eq(decisionTable.id, id)).returning().get();
  if (!row) throw missingRecord("decision", id);
  return row;
}

/** Match all literal query terms across titles and bodies, ranking title matches more heavily. */
export function searchEngineeringKnowledge(query: string, limit: number) {
  const words = query.match(/[\p{L}\p{N}\p{M}]+/gu);
  if (!words) return [];
  const match = words.map(word => `"${word}"`).join(" AND ");
  return all(`SELECT type, id, title, module, snippet(engineering_fts, -1, '', '', ' … ', 24) AS excerpt
    FROM engineering_fts WHERE engineering_fts MATCH ?
    ORDER BY bm25(engineering_fts, 0, 0, 0, 5, 1), type, id LIMIT ?`, match, limit);
}

/** List saved decisions from highest to lowest ID for decision history and handoffs. */
export const decisions = () => all("SELECT * FROM decisions ORDER BY id DESC");

/** Store a session summary and optional next step and return the saved session. */
export function saveSession(summary: string, nextStep?: string) {
  return one("INSERT INTO sessions(summary, next_step) VALUES (?, ?) RETURNING *", summary, nextStep ?? null);
}

/** Return the session with the highest ID, or null when the project has no sessions. */
export const latest = () => one("SELECT * FROM sessions ORDER BY id DESC LIMIT 1");

/** Return up to the requested number of session summaries, most recent first. */
export function listSessions(limit: number) {
  return all("SELECT * FROM sessions ORDER BY id DESC LIMIT ?", limit);
}

/** Insert a task using the database default of todo and return the new row. */
export function createTask(title: string, module?: string) {
  return one("INSERT INTO tasks(title, module) VALUES (?, ?) RETURNING *", title, module ?? null);
}

/** Set the status of the task with the given ID and return its updated row. Throw if the task is missing. */
export function updateTask(id: number, status: string) {
  const task = one("UPDATE tasks SET status = ? WHERE id = ? RETURNING *", status, id);
  if (!task) throw missingRecord("task", id);
  return task;
}

/** List unfinished tasks by ascending ID, including work already in progress. */
export const pending = () => all("SELECT * FROM tasks WHERE status != 'done' ORDER BY id");

/** List tasks by ascending ID, optionally restricting status and case-insensitive module. */
export function listTasks(status?: string, module?: string) {
  return all(`SELECT * FROM tasks WHERE (? IS NULL OR status = ?)
    AND (? IS NULL OR fold(module) = fold(?)) ORDER BY id`, status ?? null, status ?? null, module ?? null, module ?? null);
}

/** Insert a bug report with its details and optional module and return the saved row. */
export function recordBug(title: string, details: string, module?: string) {
  return one("INSERT INTO bugs(title, details, module) VALUES (?, ?, ?) RETURNING *", title, details, module ?? null);
}

/** List bug reports in ascending ID order for the handoff brief. */
export const bugs = () => all("SELECT * FROM bugs ORDER BY id");

/** Group a module’s knowledge, decisions, tasks, and bugs by record type. Each list uses case-insensitive module matching and ascending ID order. */
export function moduleContext(module: string) {
  const tables = ["knowledge", "decisions", "tasks", "bugs"];
  return Object.fromEntries(tables.map(table => [
    table, all(`SELECT * FROM ${table} WHERE fold(module) = fold(?) ORDER BY id`, module),
  ]));
}
