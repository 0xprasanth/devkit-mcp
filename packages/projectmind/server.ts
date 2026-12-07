/** Start ProjectMind by registering its three tool groups and connecting the MCP server to standard input and output. */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerProjectTools } from "./src/tools/project.ts";
import { registerKnowledgeTools } from "./src/tools/knowledge.ts";
import { registerWorkflowTools } from "./src/tools/workflow.ts";

const server = new McpServer({ name: "projectmind", version: "0.2.0" });
registerProjectTools(server);
registerKnowledgeTools(server);
registerWorkflowTools(server);
await server.connect(new StdioServerTransport());
