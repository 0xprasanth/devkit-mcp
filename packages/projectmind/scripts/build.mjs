import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const output = join(root, 'dist');
await rm(output, { recursive: true, force: true });
execFileSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.build.json'], {
  cwd: root,
  stdio: 'inherit',
});

const migrations = join(root, 'drizzle');
for (const migration of await readdir(migrations, { withFileTypes: true })) {
  if (!migration.isDirectory()) continue;
  const destination = join(output, 'drizzle', migration.name);
  await mkdir(destination, { recursive: true });
  await copyFile(join(migrations, migration.name, 'migration.sql'), join(destination, 'migration.sql'));
}
