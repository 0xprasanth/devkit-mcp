import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { decisions } from "./storage/records.ts";
import { overview } from "./tools/project.ts";
import { text, withProtocolErrors } from "./tools/shared.ts";

const decisionLogUri = "projectmind://project/decisions";

/** Read a fresh decision log for both resource readers and the review prompt. */
function decisionLog() {
  return { uri: decisionLogUri, mimeType: "application/json", text: JSON.stringify(decisions(), null, 2) };
}

/** Publish read-only project resources and reusable prompts for working with architectural decisions. */
export function registerEngineeringContext(server: McpServer) {
  /** Read the selected project's current overview from disk on each request. */
  server.registerResource("overview", "projectmind://project/overview", {
    description: "The current project's PROJECT.md", mimeType: "text/markdown",
  }, withProtocolErrors(async uri => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: await overview() }] })));

  /** Expose the full decision log, newest first, even when the overview file is missing. */
  server.registerResource("decision-log", decisionLogUri, {
    description: "Architectural decision records for this project", mimeType: "application/json",
  }, withProtocolErrors(() => ({ contents: [decisionLog()] })));

  /** Prepare an ADR drafting request for a client, including the topic and fields to consider. */
  server.registerPrompt("draft_decision", {
    description: "Draft an architectural decision record for a topic.",
    argsSchema: { topic: text.describe("The architectural choice to evaluate") },
  }, ({ topic }) => ({ messages: [{ role: "user", content: { type: "text", text: [
    `Draft a proposed architectural decision record about: ${topic}`,
    "Consult projectmind://project/decisions for related decisions. Describe the context, alternatives, chosen approach, rationale, and consequences. Identify open questions.",
  ].join("\n") } }] }));

  /** Attach the current decision log as source material for a read-only review. */
  server.registerPrompt("review_decisions", {
    description: "Review the project's current architectural decision log.",
  }, withProtocolErrors(() => ({ messages: [
    { role: "user", content: { type: "text", text: "Review the attached decision log. Summarize accepted choices, flag unresolved proposals or conflicting assumptions, and cite decision IDs. If the log is empty, say so." } },
    { role: "user", content: { type: "resource", resource: decisionLog() } },
  ] })));
}
