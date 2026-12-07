import { readFile } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const server = new McpServer({ name: "projectmind", version: "0.1.0" });

server.registerTool("get_project_context", { description: "Read the project overview.", inputSchema: {} }, async () => ({
  content: [{ type: "text", text: await readFile(new URL("./PROJECT.md", import.meta.url), "utf8") }],
}));

await server.connect(new StdioServerTransport());
