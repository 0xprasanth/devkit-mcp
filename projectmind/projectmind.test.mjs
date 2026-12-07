import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, mkdir, writeFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const entry = join(import.meta.dirname, 'server.ts');

async function fixture(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'projectmind-'));
  async function connect() {
    const client = new Client({ name: 'test', version: '1' });
    await client.connect(new StdioClientTransport({
      // This sandbox blocks Node's socket-backed child stdio. POSIX pipes work here.
      ...(process.env.CODEX_SANDBOX_NETWORK_DISABLED && process.platform === 'linux'
        ? { command: 'sh', args: ['-c', 'cat | "$0" "$1" | cat', process.execPath, entry] }
        : { command: process.execPath, args: [entry] }),
      cwd: options.cwd ?? directory,
      env: options.env ?? { PROJECTMIND_DB_PATH: join(directory, 'test.sqlite') }
    }));
    return client;
  }
  let client = await connect();
  t.after(async () => { await client.close(); await rm(directory, { recursive: true, force: true }); });
  const call = (name, args = {}) => client.callTool({ name, arguments: args });
  async function read(name, args) {
    const result = await call(name, args);
    assert.ok(!result.isError, result.content[0].text);
    return result.content[0].text;
  }
  const data = async (name, args) => JSON.parse(await read(name, args));
  async function restart() { await client.close(); client = await connect(); }
  return { call, read, data, restart, tools: () => client.listTools() };
}
test('1. knowledge and decisions', async t => {
    const { call, data } = await fixture(t);
    const note = await data('save_knowledge', { title:'Tokens', body:'Expire soon', module:'auth' });
    assert.deepEqual(await data('search_knowledge',{query:'TOKENS'}), [note]);
    assert.deepEqual(await data('search_knowledge',{query:'absent'}), []);
    assert.ok((await call('save_knowledge',{title:' ', body:'test'})).isError);
    await data('record_decision',{title:'SQLite', rationale:'Offline'});
  });
test('2. sessions and persistence', async t => {
    const { data, restart } = await fixture(t);
    const decision = await data('record_decision',{title:'SQLite', rationale:'Offline'});
    assert.equal(await data('get_last_session'), null);
    await data('save_session',{summary:'First'});
    const last = await data('save_session',{summary:'Second', next_step:'Test auth'});
    await restart();
    assert.deepEqual(await data('get_last_session'),last);
    assert.deepEqual(await data('list_decisions'),[decision]);
  });
test('3. task status', async t => {
    const { data, read, call } = await fixture(t);
    let task = await data('create_task',{title:'Review tokens', module:'auth'});
    const other = await data('create_task',{title:'Completed example'});
    task = await data('update_task',{id:task.id,status:'in_progress'});
    await data('update_task',{id:other.id,status:'done'});
    assert.ok((await call('update_task',{id:999,status:'done'})).isError);
    assert.deepEqual(await data('get_pending_tasks'),[task]);
    assert.match(await read('get_project_context'),/Pending tasks: 1/);
  });
test('4. modules and standards', async t => {
    const { data } = await fixture(t);
    await data('save_knowledge',{title:'Token',body:'Expiry',module:'auth'});
    for (const module of [undefined,'auth','billing']) await data('save_knowledge',{title:'Convention',body:'Document APIs',kind:'standard',module});
    await data('record_bug',{title:'Timeout',details:'Intermittent',module:'auth'});
    assert.equal((await data('get_coding_standards',{module:'AUTH'})).length,2);
    const context = await data('get_module_context',{module:'Auth'});
    assert.equal(context.knowledge.length,2);
    assert.equal(context.bugs[0].title,'Timeout');
  });
test('5. links and handoff', async t => {
    const { data, read, tools } = await fixture(t);
    const note = await data('save_knowledge',{title:'Storage',body:'Local'});
    const decision = await data('record_decision',{title:'SQLite',rationale:'Offline'});
    const task = await data('create_task',{title:'Review tokens'});
    const completed = await data('create_task',{title:'Completed example'});
    await data('update_task',{id:completed.id,status:'done'});
    await data('save_session',{summary:'Session',next_step:'Test auth'});
    await data('record_bug',{title:'Timeout',details:'Retry'});
    for (const [type,id] of [['task',task.id],['decision',decision.id],['task',task.id]]) {
      await data('link_knowledge',{knowledge_id:note.id,target_type:type,target_id:id});
    }
    const related = await data('get_related_context',{knowledge_id:note.id});
    assert.deepEqual(related.tasks,[task]);
    assert.deepEqual(related.decisions,[decision]);
    const brief = await read('generate_handoff');
    for (const text of ['Test auth','Review tokens','SQLite','Timeout']) assert.ok(brief.includes(text));
    assert.ok(!brief.includes('Completed example'));
    assert.equal((await tools()).tools.length,16);
  });

async function workspace(t) {
  const path = await mkdtemp(join(tmpdir(), 'projectmind-workspace-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test('project roots isolate overviews, decisions, tasks and sessions across restarts', async t => {
  const cwd = await workspace(t);
  const projects = [];
  for (const name of ['TaskMesh', 'AgentForge']) {
    const root = join(cwd, name);
    await mkdir(root);
    await writeFile(join(root, 'PROJECT.md'), `# ${name} overview`);
    const client = await fixture(t, { cwd, env: { PROJECTMIND_ROOT: name === 'TaskMesh' ? name : root } });
    await client.data('record_decision', { title: name, rationale: 'Test isolation' });
    await client.data('create_task', { title: name });
    await client.data('save_session', { summary: `${name} session` });
    projects.push({ name, client });
  }
  await projects[0].client.restart();
  for (const { name, client } of projects) {
    for (const tool of ['get_project_context', 'generate_handoff']) {
      const text = await client.read(tool);
      assert.ok(text.includes(`# ${name} overview`));
      assert.ok(text.includes(`${name} session`));
      assert.ok(!text.includes(name === 'TaskMesh' ? 'AgentForge' : 'TaskMesh'));
    }
    for (const tool of ['list_decisions', 'get_pending_tasks']) {
      assert.deepEqual((await client.data(tool)).map(row => row.title), [name]);
    }
    await access(join(cwd, name, '.projectmind', 'projectmind.sqlite'));
  }
});

test('database override and missing overview are independent', async t => {
  const root = await workspace(t);
  const db = join(root, 'external.sqlite');
  const client = await fixture(t, { env: { PROJECTMIND_ROOT: root, PROJECTMIND_DB_PATH: db } });
  for (const tool of ['get_project_context', 'generate_handoff']) {
    const result = await client.call(tool);
    assert.ok(result.isError);
    assert.ok(result.content[0].text.includes(join(root, 'PROJECT.md')));
  }
  await client.data('create_task', { title: 'Write overview' });
  await client.data('save_knowledge', { title: 'Goal', body: 'Isolation' });
  await access(db);
  await assert.rejects(access(join(root, '.projectmind')), { code: 'ENOENT' });
  await writeFile(join(root, 'PROJECT.md'), '# External database project');
  assert.match(await client.read('get_project_context'), /External database project[\s\S]+Pending tasks: 1/);
});

test('invalid project roots fail at startup before creating a database', async t => {
  const directory = await workspace(t);
  const file = join(directory, 'file');
  await writeFile(file, '');
  const db = join(directory, 'override.sqlite');
  for (const root of [join(directory, 'missing'), file]) {
    const run = spawnSync(process.execPath, [entry], {
      env: { ...process.env, PROJECTMIND_ROOT: root, PROJECTMIND_DB_PATH: db }, encoding: 'utf8'
    });
    assert.equal(run.status, 1);
    assert.ok(run.stderr.includes(root));
  }
  await assert.rejects(access(db), { code: 'ENOENT' });
});
