import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { accessSync, chmodSync, constants, copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

function entries(root, relative = '') {
  const result = [];

  for (const name of readdirSync(join(root, relative)).sort()) {
    const path = join(relative, name);
    const absolute = join(root, path);
    const stat = lstatSync(absolute);

    assert(!stat.isSymbolicLink(), 'Scenario volumes must not contain symbolic links.');

    if (stat.isDirectory()) {
      result.push({ path, directory: true, mode: stat.mode & 0o777 });
      result.push(...entries(root, path));
    } else {
      assert(stat.isFile(), 'Scenario volumes must contain only regular files and directories.');
      result.push({ path, directory: false, mode: stat.mode & 0o777 });
    }
  }

  return result;
}

function digest(root, entry) {
  return createHash('sha256').update(readFileSync(join(root, entry.path))).digest('hex');
}

const [action] = process.argv.slice(2);
const target = '/target';
const source = '/source';

if (action === 'check') {
  accessSync(target, constants.R_OK | constants.W_OK | constants.X_OK);

  for (const entry of entries(target)) {
    accessSync(join(target, entry.path), entry.directory ? constants.R_OK | constants.W_OK | constants.X_OK : constants.R_OK);
  }
} else if (action === 'replace') {
  const sourceEntries = entries(source);
  const targetEntries = entries(target);
  accessSync(target, constants.R_OK | constants.W_OK | constants.X_OK);

  for (const entry of targetEntries) {
    accessSync(join(target, entry.path), entry.directory ? constants.R_OK | constants.W_OK | constants.X_OK : constants.R_OK);
  }

  for (const name of readdirSync(target)) {
    rmSync(join(target, name), { recursive: true });
  }

  for (const entry of sourceEntries) {
    const destination = join(target, entry.path);

    if (entry.directory) {
      mkdirSync(destination, { mode: entry.mode });
    } else {
      copyFileSync(join(source, entry.path), destination);
    }

    chmodSync(destination, entry.mode);
  }

  const actual = entries(target);
  assert.equal(actual.length, sourceEntries.length, 'Scenario copy is incomplete.');

  for (let index = 0; index < sourceEntries.length; index += 1) {
    const expected = sourceEntries[index];
    const copied = actual[index];
    assert.equal(copied.path, expected.path, 'Scenario copy contains unexpected paths.');
    assert.equal(copied.directory, expected.directory, 'Scenario copy has an unexpected file type.');
    assert.equal(copied.mode, expected.mode, 'Scenario copy has unexpected permissions.');

    if (!expected.directory) {
      assert.equal(statSync(join(target, copied.path)).size, statSync(join(source, expected.path)).size);
      assert.equal(digest(target, copied), digest(source, expected), 'Scenario copy verification failed.');
    }
  }
} else {
  throw new Error('Unknown scenario volume operation.');
}
