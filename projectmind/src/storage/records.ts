import { all, one } from "./database.ts";

export function saveKnowledge(title: string, body: string, module: string | undefined, kind: string) {
  return one("INSERT INTO knowledge(title, body, module, kind) VALUES (?, ?, ?, ?) RETURNING *",
    title, body, module ?? null, kind);
}

export function searchKnowledge(query: string) {
  return all(`SELECT * FROM knowledge
    WHERE instr(fold(title), fold(?)) OR instr(fold(body), fold(?)) ORDER BY id`, query, query);
}

export function codingStandards(module?: string) {
  return all(`SELECT * FROM knowledge
    WHERE kind = 'standard' AND (? IS NULL OR module IS NULL OR fold(module) = fold(?))
    ORDER BY id`, module ?? null, module ?? null);
}

export function recordDecision(title: string, rationale: string, module?: string) {
  return one("INSERT INTO decisions(title, rationale, module) VALUES (?, ?, ?) RETURNING *",
    title, rationale, module ?? null);
}

export const decisions = () => all("SELECT * FROM decisions ORDER BY id DESC");

export function saveSession(summary: string, nextStep?: string) {
  return one("INSERT INTO sessions(summary, next_step) VALUES (?, ?) RETURNING *", summary, nextStep ?? null);
}

export const latest = () => one("SELECT * FROM sessions ORDER BY id DESC LIMIT 1");

export function createTask(title: string, module?: string) {
  return one("INSERT INTO tasks(title, module) VALUES (?, ?) RETURNING *", title, module ?? null);
}

export function updateTask(id: number, status: string) {
  const task = one("UPDATE tasks SET status = ? WHERE id = ? RETURNING *", status, id);
  if (!task) throw new Error(`Unknown task ID ${id}`);
  return task;
}

export const pending = () => all("SELECT * FROM tasks WHERE status != 'done' ORDER BY id");

export function recordBug(title: string, details: string, module?: string) {
  return one("INSERT INTO bugs(title, details, module) VALUES (?, ?, ?) RETURNING *", title, details, module ?? null);
}

export const bugs = () => all("SELECT * FROM bugs ORDER BY id");

export function moduleContext(module: string) {
  const tables = ["knowledge", "decisions", "tasks", "bugs"];
  return Object.fromEntries(tables.map(table => [
    table, all(`SELECT * FROM ${table} WHERE fold(module) = fold(?) ORDER BY id`, module),
  ]));
}
