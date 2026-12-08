import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as records from "../storage/records.ts";
import { link, related } from "../storage/links.ts";
import { id, optionalModule, result, text, withToolErrors } from "./shared.ts";

/** Register the tools that maintain project knowledge and retrieve standards and linked records. */
export function registerKnowledgeTools(server: McpServer) {
  const kindSchema = z.enum(["note", "standard"]);
  /** Create a knowledge record and return its assigned ID with the saved fields. The default kind is a note. */
  server.registerTool("save_knowledge", {
    description: "Save a project note or coding standard.",
    inputSchema: { title: text, body: text, module: optionalModule, kind: kindSchema.default("note") },
  }, withToolErrors(({ title, body, module, kind }) => result(records.saveKnowledge(title, body, module, kind))));

  /** Return the full knowledge record for the given ID. An unknown ID raises a tool error. */
  server.registerTool("get_knowledge", { description: "Read a project note or coding standard by ID.", inputSchema: { id } },
    withToolErrors(({ id }) => result(records.getKnowledge(id))));

  /** Apply the supplied fields and return the edited record. A null module clears its assignment. */
  server.registerTool("update_knowledge", {
    description: "Edit a note or coding standard by ID. Supply the fields to change. Set module to null to clear it.",
    inputSchema: { id, title: text.optional(), body: text.optional(), module: text.nullable().optional(), kind: kindSchema.optional() },
  }, withToolErrors(({ id, ...changes }) => result(records.updateKnowledge(id, changes))));

  /** Return the deleted record after removing its links. The linked notes, decisions, and tasks remain available. */
  server.registerTool("delete_knowledge", { description: "Delete a note or coding standard and its links by ID.", inputSchema: { id } },
    withToolErrors(({ id }) => result(records.deleteKnowledge(id))));

  /** Return records whose title or body contains the query, ignoring case, in ascending ID order. */
  server.registerTool("search_knowledge", { description: "Find notes by title or body.", inputSchema: { query: text } },
    withToolErrors(({ query }) => result(records.searchKnowledge(query))));

  /** Rank engineering records that contain all the query terms and return excerpts for follow-up. */
  server.registerTool("search_engineering_knowledge", {
    description: "Search notes, standards, and architectural decisions by words. Returns ranked references and excerpts.",
    inputSchema: { query: text.max(512), limit: z.number().int().min(1).max(100).default(20) },
  }, withToolErrors(({ query, limit }) => result(records.searchEngineeringKnowledge(query, limit))));

  /** Return global and module-specific standards for a given module, or all standards when the module is omitted. */
  server.registerTool("get_coding_standards", { description: "Read coding standards applicable to a module, or all standards.", inputSchema: { module: optionalModule } },
    withToolErrors(({ module }) => result(records.codingStandards(module))));

  /** Link a note to an existing note, decision, or task and return the endpoint IDs and target type. */
  server.registerTool("link_knowledge", { description: "Connect a note to another note, decision, or task.",
    inputSchema: { knowledge_id: id, target_type: z.enum(["knowledge", "decision", "task"]), target_id: id } },
    withToolErrors(({ knowledge_id, target_type, target_id }) => result(link(knowledge_id, target_type, target_id))));

  /** Return the source note with separate lists of directly linked notes, decisions, and tasks. */
  server.registerTool("get_related_context", { description: "Read a note and its directly linked records.", inputSchema: { knowledge_id: id } },
    withToolErrors(({ knowledge_id }) => result(related(knowledge_id))));
}
