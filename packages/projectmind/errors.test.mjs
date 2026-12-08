import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { DrizzleQueryError } from 'drizzle-orm/errors';
import { errorPayload, ProjectMindError } from './src/errors.ts';
import { result, withToolErrors } from './src/tools/shared.ts';

test('expected failures serialize to safe messages and context', () => {
  const failure = new ProjectMindError('NOT_FOUND', 'Unknown task ID 42', { id: 42, entity: 'task' }, new Error('private'));
  assert.deepEqual(errorPayload(failure), {
    error: { code: 'NOT_FOUND', message: 'Unknown task ID 42', details: { id: 42, entity: 'task' } }
  });
});

test('storage and unexpected failures omit query details and stack traces', () => {
  const db = new DatabaseSync(':memory:');
  try {
    assert.throws(() => db.prepare('SELECT * FROM private_table'), error => {
      assert.equal(errorPayload(error).error.code, 'STORAGE_ERROR');
      return true;
    });
  } finally {
    db.close();
  }
  const wrapped = new DrizzleQueryError('SELECT * FROM private_table', ['private-value'], new Error('private'));
  assert.deepEqual(errorPayload(wrapped), {
    error: { code: 'STORAGE_ERROR', message: 'Could not access the ProjectMind database.' }
  });
  for (const failure of [new Error('private'), 'private', undefined]) {
    assert.deepEqual(errorPayload(failure), {
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected ProjectMind error occurred.' }
    });
  }
});

test('the tool adapter catches synchronous and asynchronous failures', async () => {
  const failure = new ProjectMindError('INVALID_OPERATION', 'Provide a field to update');
  const sync = withToolErrors(() => { throw failure; });
  const asyncFailure = withToolErrors(async () => { throw failure; });
  for (const handler of [sync, asyncFailure]) {
    assert.deepEqual(await handler(), {
      content: [{ type: 'text', text: 'Provide a field to update' }],
      structuredContent: errorPayload(failure),
      isError: true
    });
  }
  assert.deepEqual(await withToolErrors(result)({ id: 42 }), result({ id: 42 }));
});
