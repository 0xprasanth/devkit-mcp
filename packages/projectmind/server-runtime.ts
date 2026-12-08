import { readFileSync } from "node:fs";
import { findPackageJSON } from "node:module";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerProjectTools } from "./src/tools/project.ts";
import { registerKnowledgeTools } from "./src/tools/knowledge.ts";
import { registerWorkflowTools } from "./src/tools/workflow.ts";
import { registerEngineeringContext } from "./src/engineering-context.ts";

/** Register ProjectMind's tools, resources, and prompts and open the stdio connection. */
export function startServer() {
  const manifest = findPackageJSON(import.meta.url, import.meta.url);
  if (!manifest) throw new Error("ProjectMind package manifest is missing");
  const { version } = JSON.parse(readFileSync(manifest, "utf8")) as { version: string };
  const server = new McpServer({ name: "projectmind", version });
  registerProjectTools(server);
  registerKnowledgeTools(server);
  registerWorkflowTools(server);
  registerEngineeringContext(server);
  return server.connect(new StdioServerTransport());
}
