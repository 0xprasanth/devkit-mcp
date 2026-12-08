import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, mkdir, writeFile, access, open, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const entry = join(import.meta.dirname, 'server.ts');

/**
 * Start a real MCP server and return helpers for calling it over stdio. By default each fixture uses
 * its own temporary database. Teardown closes the current client and removes the fixture directory.
 */
async function fixture(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'projectmind-'));
  /** Launch a server with the fixture’s working directory and environment and return its connected MCP client. */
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
  /** Call a tool and return the raw MCP response so tests can inspect errors as well as content. */
  const call = (name, args = {}) => client.callTool({ name, arguments: args });
  /** Assert the tool call succeeded and return the text of its first content item. */
  async function read(name, args) {
    const result = await call(name, args);
    assert.ok(!result.isError, result.content[0].text);
    return result.content[0].text;
  }
  /** Parse a successful tool response as JSON for assertions on records and lists. */
  const data = async (name, args) => JSON.parse(await read(name, args));
  /** Close the client and start a fresh server with the same database to test persistence across processes. */
  async function restart() { await client.close(); client = await connect(); }
  return {
    call, read, data, restart,
    /** List the tools advertised by the current server connection. */
    tools: () => client.listTools(),
    /** Access the connected client for MCP resource and prompt requests. */
    protocol: () => client
  };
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
    const names = (await tools()).tools.map(tool => tool.name);
    for (const name of ['save_knowledge', 'get_knowledge', 'update_knowledge', 'delete_knowledge']) {
      assert.ok(names.includes(name), name);
    }
  });

/** Create a temporary directory for project roots and remove it after the test. */
async function workspace(t) {
  const path = await mkdtemp(join(tmpdir(), 'projectmind-workspace-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test('knowledge edits persist and deletion removes incoming and outgoing links', async t => {
  const path = join(await workspace(t), 'notes.sqlite');
  const { data, call, restart } = await fixture(t, { env: { PROJECTMIND_DB_PATH: path } });
  const first = await data('save_knowledge', { title: 'First', body: 'Keep' });
  const note = await data('save_knowledge', { title: 'Draft', body: 'Old', module: 'auth' });
  const last = await data('save_knowledge', { title: 'Last', body: 'Keep' });
  for (const other of [first, last]) {
    await data('link_knowledge', { knowledge_id: note.id, target_type: 'knowledge', target_id: other.id });
  }
  const task = await data('create_task', { title: 'Keep task' });
  await data('link_knowledge', { knowledge_id: note.id, target_type: 'task', target_id: task.id });
  const edited = { ...note, body: 'Édit', module: null, kind: 'standard' };
  assert.deepEqual(await data('update_knowledge', { id: note.id, body: 'Édit', module: null, kind: 'standard' }), edited);
  await restart();
  assert.deepEqual(await data('get_knowledge', { id: note.id }), edited);
  assert.deepEqual(await data('search_knowledge', { query: 'édit' }), [edited]);
  assert.deepEqual(await data('get_coding_standards', { module: 'api' }), [edited]);
  for (const patch of [{}, { title: ' ' }]) {
    assert.ok((await call('update_knowledge', { id: note.id, ...patch })).isError);
  }
  assert.deepEqual(await data('delete_knowledge', { id: note.id }), edited);
  for (const name of ['get_knowledge', 'update_knowledge', 'delete_knowledge']) {
    const args = name === 'update_knowledge' ? { id: note.id, title: 'Absent' } : { id: note.id };
    assert.match((await call(name, args)).content[0].text, /Unknown knowledge ID/);
  }
  for (const other of [first, last]) {
    assert.deepEqual((await data('get_related_context', { knowledge_id: other.id })).knowledge, []);
  }
  assert.deepEqual(await data('get_pending_tasks'), [task]);
  const db = new DatabaseSync(path);
  try {
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM links').get().n, 0);
  } finally {
    db.close();
  }
});

test('concurrent startups adopt an existing SQLite database and record the migration once', async t => {
  const root = await workspace(t);
  const path = join(root, 'legacy.sqlite');
  const legacy = new DatabaseSync(path);
  t.after(() => legacy.close());
  legacy.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE knowledge (id INTEGER PRIMARY KEY, title TEXT, body TEXT, module TEXT COLLATE NOCASE, kind TEXT);
    INSERT INTO knowledge VALUES (42, 'Existing', 'Keep this note', 'auth', 'note');
  `);
  /** Open another server on the same legacy database to exercise concurrent migration startup. */
  const connect = () => fixture(t, { env: { PROJECTMIND_ROOT: root, PROJECTMIND_DB_PATH: path } });
  const [client, second] = await Promise.all([connect(), connect()]);
  await client.restart();
  const counts = legacy.prepare('SELECT COUNT(*) AS n FROM __drizzle_migrations GROUP BY name').all();
  assert.ok(counts.length > 0 && counts.every(row => row.n === 1));
  assert.equal((await client.data('get_knowledge', { id: 42 })).body, 'Keep this note');
  const task = await second.data('create_task', { title: 'New task' });
  assert.deepEqual(await client.data('get_pending_tasks'), [task]);
});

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
    const log = await client.protocol().readResource({ uri: 'projectmind://project/decisions' });
    assert.deepEqual(JSON.parse(log.contents[0].text).map(row => row.title), [name]);
    const matches = await client.data('search_engineering_knowledge', { query: 'isolation' });
    assert.deepEqual(matches.map(row => row.title), [name]);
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
    assert.equal(result.structuredContent.error.details.path, join(root, 'PROJECT.md'));
  }
  await assert.rejects(
    client.protocol().readResource({ uri: 'projectmind://project/overview' }),
    error => error.data?.error?.code === 'OVERVIEW_MISSING'
  );
  await client.data('create_task', { title: 'Write overview' });
  await client.data('save_knowledge', { title: 'Goal', body: 'Isolation' });
  await access(db);
  await assert.rejects(access(join(root, '.projectmind')), { code: 'ENOENT' });
  await writeFile(join(root, 'PROJECT.md'), '# External database project');
  assert.match(await client.read('get_project_context'), /External database project[\s\S]+Pending tasks: 1/);
});

/** Capture fatal startup diagnostics without opening socket-backed child stdio. */
async function failedStartup(directory, env) {
  const stdout = await open(join(directory, 'stdout.log'), 'w+');
  const stderr = await open(join(directory, 'stderr.log'), 'w+');
  try {
    const run = spawnSync(process.execPath, [entry], {
      env: { ...process.env, ...env },
      stdio: ['ignore', stdout.fd, stderr.fd],
      timeout: 10000
    });
    assert.ifError(run.error);
    assert.equal(run.status, 1);
    assert.equal((await stdout.stat()).size, 0);
    const diagnostics = await readFile(join(directory, 'stderr.log'), 'utf8');
    return { error: JSON.parse(diagnostics).error, diagnostics };
  } finally {
    await stdout.close();
    await stderr.close();
  }
}

test('invalid project roots fail at startup before creating a database', async t => {
  const directory = await workspace(t);
  const file = join(directory, 'file');
  await writeFile(file, '');
  const db = join(directory, 'override.sqlite');
  for (const root of [join(directory, 'missing'), file]) {
    const { error } = await failedStartup(directory, {
      PROJECTMIND_ROOT: root, PROJECTMIND_DB_PATH: db
    });
    assert.equal(error.code, 'INVALID_PROJECT_ROOT');
    assert.equal(error.details.path, root);
  }
  await assert.rejects(access(db), { code: 'ENOENT' });
});

test('architectural decisions retain their identity through review and restart', async t => {
  const { data, call, restart } = await fixture(t);
  const legacy = await data('record_decision', { title: 'Use SQLite', rationale: 'Local storage' });
  assert.equal(legacy.status, 'accepted');
  const proposal = await data('record_decision', {
    title: 'Use WAL', rationale: 'Concurrent reads', context: 'Multiple clients',
    consequences: 'Checkpoint management', module: 'storage', status: 'proposed'
  });
  const accepted = await data('update_decision', { id: proposal.id, status: 'accepted' });
  assert.deepEqual(accepted, { ...proposal, status: 'accepted' });
  assert.ok((await call('update_decision', { id: proposal.id })).isError);
  assert.ok((await call('update_decision', { id: proposal.id, status: 'maybe' })).isError);
  assert.ok((await call('get_decision', { id: 999 })).isError);
  await restart();
  assert.deepEqual(await data('get_decision', { id: proposal.id }), accepted);
  assert.deepEqual(await data('list_decisions'), [accepted, legacy]);
});

test('full-text search backfills legacy rows and tracks knowledge and decision changes', async t => {
  const path = join(await workspace(t), 'legacy.sqlite');
  const legacy = new DatabaseSync(path);
  legacy.exec(`
    CREATE TABLE decisions (id INTEGER PRIMARY KEY, title TEXT, rationale TEXT, module TEXT COLLATE NOCASE);
    INSERT INTO decisions VALUES (1, 'Cache policy', 'Use disk', 'storage');
    CREATE TABLE knowledge (id INTEGER PRIMARY KEY, title TEXT, body TEXT, module TEXT COLLATE NOCASE, kind TEXT);
    INSERT INTO knowledge VALUES (1, 'Disk notes', 'Cache fallback', 'storage', 'standard');
  `);
  legacy.close();
  const { data, restart } = await fixture(t, { env: { PROJECTMIND_DB_PATH: path } });
  /** Run ranked text searches against the migrated database through MCP. */
  const search = query => data('search_engineering_knowledge', { query });
  const hits = await search('disk CACHE');
  assert.deepEqual(hits.map(row => row.type).sort(), ['decision', 'knowledge']);
  assert.ok(hits.every(row => row.id === 1 && row.module === 'storage'));
  assert.deepEqual(await search('("*")'), []);
  const decision = await data('get_decision', { id: 1 });
  assert.equal(decision.status, 'accepted');
  await data('update_decision', { id: 1, rationale: 'Use memory', consequences: 'Volatile entries' });
  await data('update_knowledge', { id: 1, body: 'Mémoire volatile' });
  assert.deepEqual(await search('cache disk'), []);
  assert.equal((await search('memoire'))[0].type, 'knowledge');
  await data('delete_knowledge', { id: 1 });
  await restart();
  assert.deepEqual((await search('volatile')).map(row => row.type), ['decision']);
  assert.equal((await data('record_decision', { title: 'Journaling', rationale: 'Durability' })).id, 2);
  const note = await data('save_knowledge', { title: 'Journaling', body: 'Recovery' });
  assert.deepEqual((await search('journaling')).map(row => row.type).sort(), ['decision','knowledge']);
  assert.deepEqual(await data('search_knowledge', { query: 'nali' }), [note]);
  await data('save_knowledge', { title: 'Capacity', body: 'Threshold' });
  await data('record_decision', { title: 'Threshold', rationale: 'Capacity' });
  const [top] = await data('search_engineering_knowledge', { query: 'threshold', limit: 1 });
  assert.equal(top.title, 'Threshold');
});

test('clients discover and read project resources and reuse decision prompts', async t => {
  const root = await workspace(t);
  await writeFile(join(root, 'PROJECT.md'), '# Example project');
  const { data, protocol } = await fixture(t, { env: { PROJECTMIND_ROOT: root } });
  const client = protocol();
  const resources = await client.listResources();
  const overview = 'projectmind://project/overview';
  const log = 'projectmind://project/decisions';
  assert.deepEqual(resources.resources.map(item => item.uri).sort(), [log, overview]);
  assert.equal((await client.readResource({ uri: overview })).contents[0].text, '# Example project');
  const decision = await data('record_decision', { title: 'Use SQLite', rationale: 'Offline' });
  const contents = (await client.readResource({ uri: log })).contents[0];
  assert.equal(contents.mimeType, 'application/json');
  assert.deepEqual(JSON.parse(contents.text), [decision]);
  const { prompts } = await client.listPrompts();
  assert.deepEqual(prompts.map(item => item.name).sort(), ['draft_decision', 'review_decisions']);
  await assert.rejects(client.getPrompt({ name: 'draft_decision', arguments: {} }));
  const draft = await client.getPrompt({ name: 'draft_decision', arguments: { topic: 'Queue persistence' } });
  assert.match(draft.messages[0].content.text, /Queue persistence/);
  const review = await client.getPrompt({ name: 'review_decisions' });
  assert.deepEqual(review.messages[1].content.resource, contents);
  assert.deepEqual(await data('list_decisions'), [decision]);
});

test('a fresh agent resumes an identified task and can read earlier session summaries', async t => {
  const root = await workspace(t);
  await writeFile(join(root, 'PROJECT.md'), '# Ledger');
  const { data, read, call, restart } = await fixture(t, { env: { PROJECTMIND_ROOT: root } });
  assert.deepEqual(await data('list_sessions'), []);
  assert.deepEqual(await data('list_tasks'), []);
  const task = await data('create_task', { title: 'Reconcile checkpoint', module: 'ledger' });
  const done = await data('create_task', { title: 'Import snapshot', module: 'ingest' });
  await data('update_task', { id: done.id, status: 'done' });
  const started = await data('update_task', { id: task.id, status: 'in_progress' });
  const first = await data('save_session', { summary: 'Snapshot imported' });
  const second = await data('save_session', { summary: 'Read checkpoint 47', next_step: 'Compare ledger totals' });

  await restart();
  const brief = await read('generate_handoff');
  assert.ok(brief.includes(second.summary) && brief.includes(second.next_step));
  assert.ok(brief.includes(`#${task.id} [in_progress] ${task.title}`));
  assert.ok(!brief.includes(done.title));
  assert.deepEqual(await data('list_tasks', { module: 'LEDGER', status: 'in_progress' }), [started]);
  assert.deepEqual(await data('list_sessions'), [second, first]);
  assert.deepEqual(await data('list_sessions', { limit: 1 }), [second]);
  assert.ok((await call('list_sessions', { limit: 0 })).isError);
  await data('update_task', { id: task.id, status: 'done' });
  assert.deepEqual(await data('get_pending_tasks'), []);
  assert.deepEqual((await data('list_tasks', { status: 'done' })).map(row => row.id), [task.id, done.id]);
});

test('tool failures expose stable application codes while SDK input validation remains compatible', async t => {
  const root = await workspace(t);
  const client = await fixture(t, { env: { PROJECTMIND_ROOT: root } });
  const note = await client.data('save_knowledge', { title: 'Note', body: 'Body' });
  for (const [name, args, code] of [
    ['get_knowledge', { id: 999 }, 'NOT_FOUND'],
    ['get_decision', { id: 999 }, 'NOT_FOUND'],
    ['update_task', { id: 999, status: 'done' }, 'NOT_FOUND'],
    ['update_knowledge', { id: note.id }, 'INVALID_OPERATION'],
    ['update_decision', { id: 999 }, 'INVALID_OPERATION'],
    ['link_knowledge', { knowledge_id: note.id, target_type: 'knowledge', target_id: note.id }, 'INVALID_OPERATION'],
    ['generate_handoff', {}, 'OVERVIEW_MISSING']
  ]) {
    const response = await client.call(name, args);
    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.error.code, code);
    assert.equal(response.structuredContent.error.message, response.content[0].text);
  }
  const invalid = await client.call('get_knowledge', { id: '999' });
  assert.equal(invalid.isError, true);
  assert.equal(invalid.structuredContent, undefined);
  assert.deepEqual(await client.data('get_knowledge', { id: note.id }), note);
});

test('database failure diagnostics omit SQL and bound values', async t => {
  const root = await workspace(t);
  const path = join(root, 'test.sqlite');
  const client = await fixture(t, { env: { PROJECTMIND_ROOT: root, PROJECTMIND_DB_PATH: path } });
  const connection = new DatabaseSync(path);
  try {
    connection.exec("CREATE TRIGGER reject_task BEFORE INSERT ON tasks BEGIN SELECT RAISE(ABORT, 'private SQL details'); END");
    const failure = await client.call('create_task', { title: 'private bound value' });
    assert.equal(failure.isError, true);
    assert.equal(failure.structuredContent.error.code, 'STORAGE_ERROR');
    assert.doesNotMatch(JSON.stringify(failure), /private SQL details|private bound value|INSERT/i);
    connection.exec('DROP TRIGGER reject_task');
    assert.ok((await client.data('create_task', { title: 'Working again' })).id);
  } finally {
    connection.close();
  }
});

test('a failed migration emits one structured stderr diagnostic and rolls back', async t => {
  const root = await workspace(t);
  const path = join(root, 'failed.sqlite');
  const connection = new DatabaseSync(path);
  try {
    connection.exec('CREATE TABLE decisions (id INTEGER PRIMARY KEY, status TEXT)');
    const { error, diagnostics } = await failedStartup(root, {
      PROJECTMIND_ROOT: root, PROJECTMIND_DB_PATH: path
    });
    assert.equal(error.code, 'STORAGE_ERROR');
    assert.equal(error.details.path, path);
    assert.doesNotMatch(diagnostics, /ALTER TABLE|duplicate column|at file:/);
    assert.equal(connection.prepare("SELECT name FROM sqlite_schema WHERE name = '__drizzle_migrations'").get(), undefined);
  } finally {
    connection.close();
  }
});
