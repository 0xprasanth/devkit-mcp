import { missingRecord, ProjectMindError } from "../errors.ts";
import { all, db, one, orm } from "./database.ts";

const tables = { knowledge: "knowledge", decision: "decisions", task: "tasks" } as const;
type Target = keyof typeof tables;
/** Look up a link endpoint in the table for its type. Throw an error naming the type and ID if the record is missing. */
function requireRecord(type: Target, id: number) {
  const row = one(`SELECT * FROM ${tables[type]} WHERE id = ?`, id);
  if (!row) throw missingRecord(type, id);
  return row;
}
/**
 * Validate both endpoints and save their link in one transaction. For two notes, store the lower ID first
 * so either direction resolves to the same link. Repeated calls return the same endpoints.
 * @throws If an endpoint is missing or a note links to itself.
 */
export function link(knowledge_id: number, target_type: Target, target_id: number) {
  return orm.transaction(() => {
    requireRecord("knowledge", knowledge_id);
    requireRecord(target_type, target_id);
    if (target_type === "knowledge") {
      if (knowledge_id === target_id) throw new ProjectMindError("INVALID_OPERATION", "Choose a different knowledge note", { id: knowledge_id });
      if (knowledge_id > target_id) [knowledge_id, target_id] = [target_id, knowledge_id];
    }
    db.prepare("INSERT OR IGNORE INTO links VALUES (?, ?, ?)").run(knowledge_id, target_type, target_id);
    return { knowledge_id, target_type, target_id };
  }, { behavior: "immediate" });
}
/** Return the source note and its direct neighbors grouped by type. For note-to-note links, either endpoint can be the source. */
export function related(id: number) {
  const source = requireRecord("knowledge", id);
  /** Fetch the decisions or tasks that this note links to, ordered by target ID. */
  const targets = (type: Target) => all(`SELECT * FROM ${tables[type]} WHERE id IN
    (SELECT target_id FROM links WHERE knowledge_id = ? AND target_type = ?)
    ORDER BY id`, id, type);
  const knowledge = all(`SELECT * FROM knowledge WHERE id IN
    (SELECT CASE WHEN knowledge_id = ? THEN target_id ELSE knowledge_id END
     FROM links WHERE target_type = 'knowledge' AND (knowledge_id = ? OR target_id = ?)) ORDER BY id`, id, id, id);
  return { source, knowledge, decisions: targets("decision"), tasks: targets("task") };
}
