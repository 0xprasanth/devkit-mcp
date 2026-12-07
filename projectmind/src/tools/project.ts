import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as records from "../storage/records.ts";
import { optionalModule, result, text } from "./shared.ts";
import { readFile } from "node:fs/promises";
import { overviewPath } from "../../project-paths.ts";

const overview = () => readFile(overviewPath, "utf8");

export function registerProjectTools(server: McpServer) {
  server.registerTool("get_project_context", { description: "Read project overview and current status.", inputSchema: {} }, async () =>
    result(`${await overview()}\nPending tasks: ${records.pending().length}\nLatest session: ${records.latest()?.summary ?? "None"}`));

  server.registerTool("get_module_context", { description: "Retrieve project records assigned to a module.", inputSchema: { module: text } },
    ({ module }) => result(records.moduleContext(module)));

  server.registerTool("record_bug", { description: "Record a bug or known limitation.", inputSchema: { title: text, details: text, module: optionalModule } },
    ({ title, details, module }) => result(records.recordBug(title, details, module)));

  server.registerTool("generate_handoff", { description: "Build a Markdown brief for the next development session.", inputSchema: {} }, async () => {
    const project = await overview();
    const session = records.latest();
    const section = (heading: string, lines: string[]) => `## ${heading}\n\n${lines.join("\n") || "None"}`;
    return result([
      project.trimEnd(),
      section("Latest session", session ? [String(session.summary), ...(session.next_step ? [`Next step: ${session.next_step}`] : [])] : []),
      section("Pending tasks", records.pending().map(t => `- [${t.status}] ${t.title}`)),
      section("Decisions", records.decisions().map(d => `- ${d.title}: ${d.rationale}`)),
      section("Known bugs", records.bugs().map(b => `- ${b.title}: ${b.details}`)),
    ].join("\n\n"));
  });
}
