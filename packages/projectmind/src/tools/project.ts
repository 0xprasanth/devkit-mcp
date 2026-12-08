import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { platformErrorCode, ProjectMindError } from "../errors.ts";
import * as records from "../storage/records.ts";
import { optionalModule, result, text, withToolErrors } from "./shared.ts";
import { readFile } from "node:fs/promises";
import { overviewPath } from "../../project-paths.ts";

/** Read the selected project’s PROJECT.md as UTF-8 on each request so edits appear immediately. */
export async function overview() {
  try {
    return await readFile(overviewPath, "utf8");
  } catch (cause) {
    if (platformErrorCode(cause) === "ENOENT") {
      throw new ProjectMindError("OVERVIEW_MISSING", `Project overview not found at ${overviewPath}`, { path: overviewPath }, cause);
    }
    throw cause;
  }
}

/** Register tools for reading project context, recording bugs, and preparing a session handoff. */
export function registerProjectTools(server: McpServer) {
  /** Return the text of PROJECT.md followed by the pending-task count and latest session summary. A missing overview raises a tool error. */
  server.registerTool("get_project_context", { description: "Read project overview and current status.", inputSchema: {} }, withToolErrors(async () =>
    result(`${await overview()}\nPending tasks: ${records.pending().length}\nLatest session: ${records.latest()?.summary ?? "None"}`)));

  /** Return the matching module’s knowledge, decisions, tasks, and bugs as four lists. Module matching ignores case. */
  server.registerTool("get_module_context", { description: "Retrieve project records assigned to a module.", inputSchema: { module: text } },
    withToolErrors(({ module }) => result(records.moduleContext(module))));

  /** Record the bug details under the optional module and return the saved entry with its ID. */
  server.registerTool("record_bug", { description: "Record a bug or known limitation.", inputSchema: { title: text, details: text, module: optionalModule } },
    withToolErrors(({ title, details, module }) => result(records.recordBug(title, details, module))));

  /** Build a Markdown brief from PROJECT.md, the latest session and next step, pending tasks, decisions, and known bugs. */
  server.registerTool("generate_handoff", { description: "Build a Markdown brief for the next development session.", inputSchema: {} }, withToolErrors(async () => {
    const project = await overview();
    const session = records.latest();
    /** Render a Markdown heading and its lines, using “None” when the section is empty. */
    const section = (heading: string, lines: string[]) => `## ${heading}\n\n${lines.join("\n") || "None"}`;
    return result([
      project.trimEnd(),
      section("Latest session", session ? [String(session.summary), ...(session.next_step ? [`Next step: ${session.next_step}`] : [])] : []),
      section("Pending tasks", records.pending().map(t => `- #${t.id} [${t.status}] ${t.title}`)),
      section("Decisions", records.decisions().map(d => `- ${d.title} [${d.status}]: ${d.rationale}`)),
      section("Known bugs", records.bugs().map(b => `- ${b.title}: ${b.details}`)),
    ].join("\n\n"));
  }));
}
