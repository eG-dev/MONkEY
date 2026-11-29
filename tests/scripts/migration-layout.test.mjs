import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { testMigrationLayout } from '../../scripts/test-migration-layout.mjs';

test('migration layout accepts valid artifacts and rejects invalid layouts', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pocket-monkey-migrations-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const directory = path.join(root, 'app/backend/PocketMonkey.Storage/Migrations');
  fs.mkdirSync(directory, { recursive: true });
  const write = (name, source) => fs.writeFileSync(path.join(directory, name), source);
  const valid = 'namespace PocketMonkey.Storage.Migrations; class Example {}';
  write('Example.cs', valid);
  write('Example.Designer.cs', valid);
  write('Snapshot.cs', 'namespace PocketMonkey.Storage.Migrations; class Snapshot : ModelSnapshot {}');
  assert.doesNotThrow(() => testMigrationLayout(root));

  fs.unlinkSync(path.join(directory, 'Example.Designer.cs'));
  assert.throws(() => testMigrationLayout(root), /missing/);
  write('Example.Designer.cs', valid);
  write('Example.cs', 'namespace Wrong; class Example {}');
  assert.throws(() => testMigrationLayout(root), /wrong EF namespace/);
  write('Example.cs', valid);
  write('Other.cs', 'namespace PocketMonkey.Storage.Migrations; class Other : ModelSnapshot {}');
  assert.throws(() => testMigrationLayout(root), /exactly one EF model snapshot/);
  fs.unlinkSync(path.join(directory, 'Other.cs'));
  fs.mkdirSync(path.join(directory, 'Nested'));
  assert.throws(() => testMigrationLayout(root), /directly in Migrations/);
});
