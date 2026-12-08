import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

// Run against a disposable consumer project that contains PROJECT.md and a local npm install.
if (!process.argv[2]) throw new Error("Usage: node scripts/check-installed.mjs <consumer-project>");
const project = resolve(process.argv[2]);
const installed = join(project, "node_modules", "projectmind-mcp");
const bin = join(project, "node_modules", ".bin", "projectmind-mcp");
const manifest = JSON.parse(await readFile(join(installed, "package.json"), "utf8"));
const overview = await readFile(join(project, "PROJECT.md"), "utf8");

/** Start a fresh installed server using its default project root and close it after the assertions. */
async function session(check) {
  const client = new Client({ name: "release-check", version: "1" });
  const transport = new StdioClientTransport({ command: bin, cwd: project });
  try {
    await client.connect(transport);
    assert.equal(client.getServerVersion().version, manifest.version);
    await check(client);
  } finally {
    await client.close();
  }
}

/** Check a successful MCP tool response before reading its text or JSON payload. */
async function call(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, result.content[0].text);
  return result.content[0].text;
}

const title = "Verify packaged migrations";
await session(async client => {
  const tools = (await client.listTools()).tools.map(tool => tool.name);
  for (const name of ["create_task", "save_session", "generate_handoff", "search_engineering_knowledge"]) {
    assert.ok(tools.includes(name), name);
  }
  const uri = "projectmind://project/overview";
  assert.ok((await client.listResources()).resources.some(resource => resource.uri === uri));
  assert.equal((await client.readResource({ uri })).contents[0].text, overview);
  assert.ok((await client.listPrompts()).prompts.some(prompt => prompt.name === "draft_decision"));
  assert.ok((await client.getPrompt({ name: "draft_decision", arguments: { topic: title } })).messages.length);
  const note = JSON.parse(await call(client, "save_knowledge", { title, body: "Release checkpoint" }));
  const hits = JSON.parse(await call(client, "search_engineering_knowledge", { query: "packaged migrations" }));
  assert.ok(hits.some(hit => hit.type === "knowledge" && hit.id === note.id));
  await call(client, "create_task", { title });
  await call(client, "save_session", { summary: "Packaged server started", next_step: "Review the artifact" });
});

await session(async client => {
  const handoff = await call(client, "generate_handoff");
  for (const expected of [title, "Packaged server started", "Review the artifact"]) assert.ok(handoff.includes(expected));
  const absent = await client.callTool({ name: "get_knowledge", arguments: { id: 999999 } });
  assert.equal(absent.isError, true);
  assert.equal(absent.structuredContent.error.code, "NOT_FOUND");
});

await access(join(project, ".projectmind", "projectmind.sqlite"));
for (const dir of [installed, join(installed, "dist")]) {
  await assert.rejects(access(join(dir, ".projectmind")), { code: "ENOENT" });
}
console.log(`Verified installed ${manifest.name}@${manifest.version} across two MCP sessions.`);
