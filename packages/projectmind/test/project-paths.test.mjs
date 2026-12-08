import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { resolveProjectPaths } from '../resolve-project-paths.ts';

const packageRoot = join(import.meta.dirname, '..');
const consumerRoot = import.meta.dirname;

test('source launch defaults to the package directory', () => {
  assert.deepEqual(resolveProjectPaths({}, consumerRoot, packageRoot), {
    overviewPath: join(packageRoot, 'PROJECT.md'),
    databasePath: join(packageRoot, '.projectmind', 'projectmind.sqlite'),
  });
});

test('installed launch uses its working directory as the project', () => {
  assert.deepEqual(resolveProjectPaths({}, consumerRoot, consumerRoot), {
    overviewPath: join(consumerRoot, 'PROJECT.md'),
    databasePath: join(consumerRoot, '.projectmind', 'projectmind.sqlite'),
  });
});

test('a relative project root and database override resolve independently', () => {
  assert.deepEqual(resolveProjectPaths({
    PROJECTMIND_ROOT: '..',
    PROJECTMIND_DB_PATH: './memory.sqlite',
  }, consumerRoot, consumerRoot), {
    overviewPath: join(packageRoot, 'PROJECT.md'),
    databasePath: './memory.sqlite',
  });
});

test('invalid roots are rejected with their expected location', () => {
  const missing = join(consumerRoot, 'missing');
  for (const [root, path] of [['', consumerRoot], [missing, missing]]) {
    assert.throws(() => resolveProjectPaths({ PROJECTMIND_ROOT: root }, consumerRoot, packageRoot), {
      code: 'INVALID_PROJECT_ROOT',
      details: { path },
    });
  }
});
