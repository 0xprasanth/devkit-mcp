import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as records from "../storage/records.ts";
import { decisionStatuses } from "../storage/schema.ts";
import { id, optionalModule, result, text, withToolErrors } from "./shared.ts";

/** Register decision, session, and task tools that track work between coding sessions. */
export function registerWorkflowTools(server: McpServer) {
  const status = z.enum(decisionStatuses);
  const taskStatus = z.enum(["todo", "in_progress", "done"]);
  /** Save a new ADR. Omitting status records an accepted decision, as in earlier versions. */
  server.registerTool("record_decision", {
    description: "Record an architectural decision, its rationale, context, consequences, and status.",
    inputSchema: { title: text, rationale: text, module: optionalModule, status: status.optional(),
      context: text.optional(), consequences: text.optional() },
  }, withToolErrors(fields => result(records.recordDecision(fields))));

  /** Fetch one decision for review, including its current status and rationale. */
  server.registerTool("get_decision", { description: "Read an architectural decision by ID.", inputSchema: { id } },
    withToolErrors(({ id }) => result(records.getDecision(id))));

  /** Edit the decision in place so existing references continue to resolve to its current revision. */
  server.registerTool("update_decision", {
    description: "Edit supplied ADR fields or change its status. Use null to clear module, context, or consequences.",
    inputSchema: { id, title: text.optional(), rationale: text.optional(), status: status.optional(),
      module: text.nullable().optional(), context: text.nullable().optional(), consequences: text.nullable().optional() },
  }, withToolErrors(({ id, ...changes }) => result(records.updateDecision(id, changes))));

  /** Return recorded decisions in descending ID order so the latest choice appears first. */
  server.registerTool("list_decisions", { description: "List decisions newest first.", inputSchema: {} }, withToolErrors(() => result(records.decisions())));

  /** Save a session summary and optional next step for the next handoff and return the saved session. */
  server.registerTool("save_session", { description: "Save a development summary and next action.", inputSchema: { summary: text, next_step: text.optional() } },
    withToolErrors(({ summary, next_step }) => result(records.saveSession(summary, next_step))));

  /** Return the most recently saved session, or JSON null before the first session is saved. */
  server.registerTool("get_last_session", { description: "Read the most recent development session.", inputSchema: {} }, withToolErrors(() => result(records.latest())));

  /** Retrieve earlier summaries and next steps when a handoff spans several sessions. */
  server.registerTool("list_sessions", {
    description: "Read recent session summaries and next steps, newest first.",
    inputSchema: { limit: z.number().int().min(1).max(100).default(20) },
  }, withToolErrors(({ limit }) => result(records.listSessions(limit))));

  /** Create a task with todo status and return its ID, title, module, and status. */
  server.registerTool("create_task", { description: "Create a pending development task.", inputSchema: { title: text, module: optionalModule } },
    withToolErrors(({ title, module }) => result(records.createTask(title, module))));

  /** Set an existing task to todo, in_progress, or done and return the updated task. An unknown ID raises a tool error. */
  server.registerTool("update_task", { description: "Set a task's progress.", inputSchema: { id, status: taskStatus } },
    withToolErrors(({ id, status }) => result(records.updateTask(id, status))));

  /** Include completed work in task history and support filtering by module or status. */
  server.registerTool("list_tasks", {
    description: "List tasks including completed work. Optionally filter by status and module.",
    inputSchema: { status: taskStatus.optional(), module: optionalModule },
  }, withToolErrors(({ status, module }) => result(records.listTasks(status, module))));

  /** List todo and in-progress tasks in ascending ID order for the next session. */
  server.registerTool("get_pending_tasks", { description: "List unfinished tasks oldest first.", inputSchema: {} }, withToolErrors(() => result(records.pending())));
}
