import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as records from "../storage/records.ts";
import { id, optionalModule, result, text } from "./shared.ts";

export function registerWorkflowTools(server: McpServer) {
  server.registerTool("record_decision", { description: "Record an architectural choice and rationale.", inputSchema: { title: text, rationale: text, module: optionalModule } },
    ({ title, rationale, module }) => result(records.recordDecision(title, rationale, module)));

  server.registerTool("list_decisions", { description: "List decisions newest first.", inputSchema: {} }, () => result(records.decisions()));

  server.registerTool("save_session", { description: "Save a development summary and next action.", inputSchema: { summary: text, next_step: text.optional() } },
    ({ summary, next_step }) => result(records.saveSession(summary, next_step)));

  server.registerTool("get_last_session", { description: "Read the most recent development session.", inputSchema: {} }, () => result(records.latest()));

  server.registerTool("create_task", { description: "Create a pending development task.", inputSchema: { title: text, module: optionalModule } },
    ({ title, module }) => result(records.createTask(title, module)));

  server.registerTool("update_task", { description: "Set a task's progress.", inputSchema: { id, status: z.enum(["todo", "in_progress", "done"]) } },
    ({ id, status }) => result(records.updateTask(id, status)));

  server.registerTool("get_pending_tasks", { description: "List unfinished tasks oldest first.", inputSchema: {} }, () => result(records.pending()));
}
