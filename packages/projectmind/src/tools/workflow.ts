import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as records from "../storage/records.ts";
import { id, optionalModule, result, text } from "./shared.ts";

/** Register decision, session, and task tools that track work between coding sessions. */
export function registerWorkflowTools(server: McpServer) {
  /** Save a decision and its rationale, optionally scoped to a module, and return the saved entry. */
  server.registerTool("record_decision", { description: "Record an architectural choice and rationale.", inputSchema: { title: text, rationale: text, module: optionalModule } },
    ({ title, rationale, module }) => result(records.recordDecision(title, rationale, module)));

  /** Return recorded decisions in descending ID order so the latest choice appears first. */
  server.registerTool("list_decisions", { description: "List decisions newest first.", inputSchema: {} }, () => result(records.decisions()));

  /** Save a session summary and optional next step for the next handoff and return the saved session. */
  server.registerTool("save_session", { description: "Save a development summary and next action.", inputSchema: { summary: text, next_step: text.optional() } },
    ({ summary, next_step }) => result(records.saveSession(summary, next_step)));

  /** Return the most recently saved session, or JSON null before the first session is saved. */
  server.registerTool("get_last_session", { description: "Read the most recent development session.", inputSchema: {} }, () => result(records.latest()));

  /** Create a task with todo status and return its ID, title, module, and status. */
  server.registerTool("create_task", { description: "Create a pending development task.", inputSchema: { title: text, module: optionalModule } },
    ({ title, module }) => result(records.createTask(title, module)));

  /** Set an existing task to todo, in_progress, or done and return the updated task. An unknown ID raises a tool error. */
  server.registerTool("update_task", { description: "Set a task's progress.", inputSchema: { id, status: z.enum(["todo", "in_progress", "done"]) } },
    ({ id, status }) => result(records.updateTask(id, status)));

  /** List todo and in-progress tasks in ascending ID order for the next session. */
  server.registerTool("get_pending_tasks", { description: "List unfinished tasks oldest first.", inputSchema: {} }, () => result(records.pending()));
}
