import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as records from "../storage/records.ts";
import { link, related } from "../storage/links.ts";
import { id, optionalModule, result, text } from "./shared.ts";

export function registerKnowledgeTools(server: McpServer) {
  server.registerTool("save_knowledge", {
    description: "Save a project note or coding standard.",
    inputSchema: { title: text, body: text, module: optionalModule, kind: z.enum(["note", "standard"]).default("note") },
  }, ({ title, body, module, kind }) => result(records.saveKnowledge(title, body, module, kind)));

  server.registerTool("search_knowledge", { description: "Find notes by title or body.", inputSchema: { query: text } },
    ({ query }) => result(records.searchKnowledge(query)));

  server.registerTool("get_coding_standards", { description: "Read coding standards applicable to a module, or all standards.", inputSchema: { module: optionalModule } },
    ({ module }) => result(records.codingStandards(module)));

  server.registerTool("link_knowledge", { description: "Connect a note to another note, decision, or task.",
    inputSchema: { knowledge_id: id, target_type: z.enum(["knowledge", "decision", "task"]), target_id: id } },
    ({ knowledge_id, target_type, target_id }) => result(link(knowledge_id, target_type, target_id)));

  server.registerTool("get_related_context", { description: "Read a note and its directly linked records.", inputSchema: { knowledge_id: id } },
    ({ knowledge_id }) => result(related(knowledge_id)));
}
