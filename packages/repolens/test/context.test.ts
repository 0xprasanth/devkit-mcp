import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { analyze } from "../src/analyze.ts";
import { context } from "../src/context.ts";

function project(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "context-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "rates.ts"), 'export const tax = "PRIVATE_VALUE";');
  writeFileSync(join(root, "sum.ts"), 'import {tax} from "./rates";');
  writeFileSync(join(root, "sum.test.ts"), 'import "./sum";');
  writeFileSync(join(root, ".env"), "HIDDEN");
  return root;
}

test("context bounds UTF-8 output and only includes excerpts on request", t => {
  const root = project(t);
  writeFileSync(join(root, "large.ts"), "export const " + "料金".repeat(200) + " = 1;");
  const report = analyze(root);
  const text = context(report, ".", 128);
  assert.ok(Buffer.byteLength(text) <= 512);
  assert.match(text, /omitted/);
  assert.doesNotMatch(text, /PRIVATE_VALUE|HIDDEN/);
  assert.match(context(report, "rates.ts", 8000, root), /PRIVATE_VALUE/);
  assert.throws(() => context(report, "../"), /No scanned files/);
  assert.throws(() => context(report, ".", -1), /Budget/);
});

test("stdio tools stay within their selected root and see subsequent edits", async t => {
  const root = project(t);
  const client = new Client({ name: "test", version: "1" });
  const entry = join(import.meta.dirname, "../../../apps/cli/index.ts");
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry, "mcp", root] }));
  t.after(() => client.close());
  assert.equal((await client.listTools()).tools.length, 5);
  const call = (name: string, args: Record<string, unknown> = { path: "rates.ts" }) =>
    client.callTool({ name: "repolens_" + name, arguments: args });
  for (const [name, match] of [["get_context", "tax"], ["analyze_impact", "sum.ts"],
    ["find_related_tests", "sum.test.ts"], ["explain_structure", "tour"]]) {
    const result = await call(name, name === "explain_structure" ? {} : undefined);
    assert.ok(!result.isError);
    assert.ok(JSON.stringify(result.content).includes(match));
    assert.doesNotMatch(JSON.stringify(result.content), /PRIVATE_VALUE|HIDDEN/);
  }
  writeFileSync(join(root, "other.ts"), 'import "./rates";');
  assert.match(JSON.stringify((await call("find_dependents")).content), /other.ts/);
  assert.equal((await call("get_context", { path: "../package.json" })).isError, true);
});
