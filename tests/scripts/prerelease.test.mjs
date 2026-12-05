import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { invokePrerelease } from '../../scripts/invoke-prerelease.mjs';
import { runVersionWorkflow } from '../../scripts/workflow-version.mjs';

function fixture(t) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'pocket-monkey-release-'));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const root = path.join(temporary, 'repository');
  const remote = path.join(temporary, 'remote.git');
  fs.mkdirSync(root);
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const localGit = (...args) => git('-C', root, ...args);
  git('init', '--bare', '--quiet', remote);
  localGit('init', '--quiet', '-b', 'main');
  localGit('config', 'user.name', 'Release fixture');
  localGit('config', 'user.email', 'release-fixture@example.invalid');
  localGit('config', 'commit.gpgsign', 'false');
  localGit('config', 'core.autocrlf', 'false');
  localGit('remote', 'add', 'origin', remote);
  fs.mkdirSync(path.join(root, 'app/web/scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'notices'));
  const write = (name, content) => fs.writeFileSync(path.join(root, name), content);
  write('app/web/package.json', '{"name":"fixture","version":"1.0.0-beta.1","private":true}');
  write('app/web/package-lock.json', '{"name":"fixture","version":"1.0.0-beta.1","lockfileVersion":3,"packages":{"":{"name":"fixture","version":"1.0.0-beta.1"}}}');
  write('notices/catalog.json', '{"coverage":"partial"}');
  write('THIRD-PARTY-NOTICES.txt', 'fixture');
  write('app/web/scripts/assemble-notices.mjs', `
import { readFileSync } from 'node:fs';
export function assembleNotices({ inputRoot, release }) {
  const catalog = JSON.parse(readFileSync(inputRoot + '/notices/catalog.json', 'utf8'));
  if (!release || catalog.coverage !== 'complete') throw new Error('Release notice coverage is partial.');
  return { bundle: readFileSync(inputRoot + '/THIRD-PARTY-NOTICES.txt') };
}
`);
  localGit('add', '.');
  localGit('commit', '--quiet', '-m', 'Fixture');
  localGit('push', '--quiet', '-u', 'origin', 'main');
  let answer = '';
  let conclusion = 'success';
  const options = {
    repositoryRoot: root,
    git: (repositoryRoot, args) => {
      assert.equal(repositoryRoot, root);
      if (args.join(' ') === 'remote get-url origin') return 'https://github.com/eG-dev/MONkEY.git';
      return localGit(...args);
    },
    request: async uri => {
      const revision = localGit('rev-parse', 'HEAD');
      assert(uri.includes(`head_sha=${revision}`));
      return { ok: true, json: async () => ({ workflow_runs: [{
        head_sha: revision, head_branch: 'main', event: 'push', run_number: 1,
        status: 'completed', conclusion, html_url: 'https://example.test/ci',
      }] }) };
    },
    prompt: async () => typeof answer === 'function' ? answer() : answer,
    output: () => {},
  };
  return {
    root, write, git: localGit,
    run: (action, version, overrides = {}) => invokePrerelease({ ...options, action, version, ...overrides }),
    answer: value => { answer = value; },
    conclusion: value => { conclusion = value; },
    completeCoverage: () => {
      write('notices/catalog.json', '{"coverage":"complete"}');
      localGit('add', 'notices/catalog.json');
      localGit('commit', '--quiet', '-m', 'Review fixture');
      localGit('push', '--quiet', 'origin', 'main');
    },
  };
}

test('preparation validates versions and confirmation, then pushes only the version branch', async t => {
  const f = fixture(t);
  await assert.rejects(f.run('Prepare', '1.2.3-beta.01'), /leading zeroes/);
  await assert.rejects(f.run('Prepare', '1.2.3-beta.1'), /Cancelled/);
  assert.equal(f.git('branch', '--show-current'), 'main');
  f.answer('prepare-1.2.3-beta.1');
  await f.run('Prepare', '1.2.3-beta.1');
  const manifest = JSON.parse(fs.readFileSync(path.join(f.root, 'app/web/package.json')));
  const lock = JSON.parse(fs.readFileSync(path.join(f.root, 'app/web/package-lock.json')));
  assert.equal(manifest.version, '1.2.3-beta.1');
  assert.equal(lock.version, manifest.version);
  assert.equal(lock.packages[''].version, manifest.version);
  assert(f.git('ls-remote', '--heads', 'origin', 'refs/heads/prepare-1.2.3-beta.1'));
  assert.equal(f.git('tag', '--list'), '');
});

test('tagging refuses a dirty, divergent, or non-main checkout and mismatched versions', async t => {
  const f = fixture(t);
  f.write('untracked.txt', 'fixture');
  await assert.rejects(f.run('Tag'), /worktree must be clean/);
  fs.unlinkSync(path.join(f.root, 'untracked.txt'));
  f.git('switch', '--quiet', '-c', 'fixture-branch');
  await assert.rejects(f.run('Tag'), /Switch to main/);
  f.git('switch', '--quiet', 'main');
  f.git('commit', '--quiet', '--allow-empty', '-m', 'Ahead');
  await assert.rejects(f.run('Tag'), /Local main must exactly match/);
  f.git('push', '--quiet', 'origin', 'main');
  const lock = JSON.parse(fs.readFileSync(path.join(f.root, 'app/web/package-lock.json')));
  lock.version = '1.2.3-beta.1';
  f.write('app/web/package-lock.json', JSON.stringify(lock));
  f.git('add', 'app/web/package-lock.json');
  f.git('commit', '--quiet', '-m', 'Mismatch');
  f.git('push', '--quiet', 'origin', 'main');
  await assert.rejects(f.run('Tag'), /Manifest and lockfile versions disagree/);
  assert.equal(f.git('tag', '--list'), '');
});

test('tagging requires successful latest CI, complete notices and confirmation; tags cannot be reused', async t => {
  const f = fixture(t);
  await assert.rejects(f.run('Tag'), /Release notice validation failed/);
  f.completeCoverage();
  f.conclusion('failure');
  await assert.rejects(f.run('Tag'), /No successful latest main CI run/);
  f.conclusion('success');
  await assert.rejects(f.run('Tag'), /Cancelled/);
  assert.equal(f.git('tag', '--list'), '');
  f.answer('v1.0.0-beta.1');
  await f.run('Tag');
  assert.equal(f.git('rev-parse', 'v1.0.0-beta.1^{}'), f.git('rev-parse', 'HEAD'));
  assert(f.git('ls-remote', '--tags', 'origin', 'refs/tags/v1.0.0-beta.1'));
  await assert.rejects(f.run('Tag'), /already exists/);
});

test('preparation rechecks the remote branch after confirmation', async t => {
  const f = fixture(t);
  f.answer(() => {
    f.git('push', '--quiet', 'origin', 'main:refs/heads/prepare-1.2.3-beta.1');
    return 'prepare-1.2.3-beta.1';
  });
  await assert.rejects(f.run('Prepare', '1.2.3-beta.1'), /Branch .* already exists/);
  assert.equal(f.git('branch', '--show-current'), 'main');
  assert.equal(f.git('tag', '--list'), '');
});

test('tagging rechecks the worktree and tag after confirmation', async t => {
  const f = fixture(t);
  f.completeCoverage();
  f.answer(() => {
    f.write('untracked.txt', 'fixture');
    return 'v1.0.0-beta.1';
  });
  await assert.rejects(f.run('Tag'), /worktree must be clean/);
  fs.unlinkSync(path.join(f.root, 'untracked.txt'));
  f.answer(() => {
    f.git('tag', 'v1.0.0-beta.1');
    return 'v1.0.0-beta.1';
  });
  await assert.rejects(f.run('Tag'), /already exists/);
  assert.equal(f.git('ls-remote', '--tags', 'origin', 'refs/tags/v1.0.0-beta.1'), '');
});

test('tagging rejects an untrusted origin and unavailable or superseded CI results', async t => {
  const f = fixture(t);
  await assert.rejects(f.run('Tag', undefined, { git: undefined }), /origin must point/);
  await assert.rejects(f.run('Tag', undefined, { request: async () => ({ ok: false, status: 503 }) }), /HTTP 503/);
  const revision = f.git('rev-parse', 'HEAD');
  const request = async () => ({ ok: true, json: async () => ({ workflow_runs: [
    { head_sha: revision, head_branch: 'main', event: 'push', run_number: 1, status: 'completed', conclusion: 'success' },
    { head_sha: revision, head_branch: 'main', event: 'push', run_number: 2, status: 'completed', conclusion: 'failure' },
  ] }) });
  await assert.rejects(f.run('Tag', undefined, { request }), /No successful latest main CI run/);
  assert.equal(f.git('tag', '--list'), '');
});

test('workflow preparation accepts stable versions while the local prerelease helper remains restricted', async t => {
  const f = fixture(t);
  await assert.rejects(f.run('Prepare', '1.2.3'), /strict version/);
  let pr;
  await runVersionWorkflow({
    action: 'Prepare', version: '1.2.3', confirmation: 'prepare-1.2.3',
    token: 'fixture-token', repositoryRoot: f.root,
    invoke: opts => f.run(opts.action, opts.version, { allowStable: opts.allowStable, prompt: opts.prompt }),
    run: (command, args) => { pr = [command, ...args]; return 'https://example.test/pr/1'; },
  });
  const manifest = JSON.parse(fs.readFileSync(path.join(f.root, 'app/web/package.json')));
  const lock = JSON.parse(fs.readFileSync(path.join(f.root, 'app/web/package-lock.json')));
  assert.equal(manifest.version, '1.2.3');
  assert.equal(lock.version, manifest.version);
  assert.equal(lock.packages[''].version, manifest.version);
  assert.deepEqual(pr.slice(0, 9), ['gh', 'pr', 'create', '--repo', 'eG-dev/MONkEY',
    '--base', 'main', '--head', 'prepare-1.2.3']);
  assert(f.git('ls-remote', '--heads', 'origin', 'refs/heads/prepare-1.2.3'));
});

test('workflow tags the validated main commit with an annotated GitHub App tag', async t => {
  const f = fixture(t);
  f.completeCoverage();
  const calls = [];
  const run = (command, args, options) => {
    assert.equal(command, 'git');
    assert.equal(options.env.GIT_CONFIG_KEY_0, 'http.https://github.com/.extraheader');
    assert.equal(options.env.GIT_CONFIG_VALUE_0, `AUTHORIZATION: basic ${Buffer.from('x-access-token:fixture-token').toString('base64')}`);
    calls.push(args);
    return '';
  };
  const options = {
    action: 'Tag', version: '1.0.0-beta.1', confirmation: 'v1.0.0-beta.1',
    token: 'fixture-token', repositoryRoot: f.root, run,
    invoke: opts => f.run(opts.action, opts.version, {
      allowStable: opts.allowStable, pushTag: opts.pushTag, prompt: opts.prompt,
    }),
  };
  await assert.rejects(runVersionWorkflow({ ...options, confirmation: 'v1.0.0' }), /Confirmation/);
  await assert.rejects(runVersionWorkflow({ ...options, version: '1.0.0', confirmation: 'v1.0.0' }), /must match/);
  assert.equal(calls.length, 0);
  await runVersionWorkflow(options);
  assert.deepEqual(calls, [
    ['-C', f.root, 'tag', '-a', 'v1.0.0-beta.1', '-m',
      'POCKET MONkEY 1.0.0-beta.1', f.git('rev-parse', 'HEAD')],
    ['-C', f.root, 'push', 'origin', 'refs/tags/v1.0.0-beta.1'],
  ]);
});

test('workflow surfaces a failed tag push', async t => {
  const f = fixture(t);
  f.completeCoverage();
  let calls = 0;
  await assert.rejects(runVersionWorkflow({
    action: 'Tag', version: '1.0.0-beta.1', confirmation: 'v1.0.0-beta.1',
    token: 'fixture-token', repositoryRoot: f.root,
    run: () => { calls++; if (calls === 2) throw new Error('Tag push refused'); return ''; },
    invoke: opts => f.run(opts.action, opts.version, {
      allowStable: opts.allowStable, pushTag: opts.pushTag, prompt: opts.prompt,
    }),
  }), /Tag push refused/);
  assert.equal(calls, 2);
});

test('workflow pushes an annotated tag to the selected verified commit', async t => {
  const f = fixture(t);
  f.completeCoverage();
  await runVersionWorkflow({
    action: 'Tag', version: '1.0.0-beta.1', confirmation: 'v1.0.0-beta.1',
    token: 'fixture-token', repositoryRoot: f.root,
    invoke: opts => f.run(opts.action, opts.version, {
      allowStable: opts.allowStable, pushTag: opts.pushTag, prompt: opts.prompt,
    }),
  });
  assert.equal(f.git('cat-file', '-t', 'refs/tags/v1.0.0-beta.1'), 'tag');
  assert.equal(f.git('rev-parse', 'v1.0.0-beta.1^{}'), f.git('rev-parse', 'HEAD'));
  assert(f.git('ls-remote', '--tags', 'origin', 'refs/tags/v1.0.0-beta.1'));
  assert(!f.git('config', '--local', '--list').includes('extraheader'));
});

test('workflow can tag a stable version only after the same CI and notice checks', async t => {
  const f = fixture(t);
  f.write('app/web/package.json', '{"name":"fixture","version":"1.0.0","private":true}');
  f.write('app/web/package-lock.json', '{"name":"fixture","version":"1.0.0","lockfileVersion":3,"packages":{"":{"name":"fixture","version":"1.0.0"}}}');
  f.git('add', 'app/web/package.json', 'app/web/package-lock.json');
  f.git('commit', '--quiet', '-m', 'Stable version');
  f.git('push', '--quiet', 'origin', 'main');
  let tagged = false;
  f.answer('v1.0.0');
  await assert.rejects(f.run('Tag', undefined, { allowStable: true, pushTag: () => { tagged = true; } }),
    /Release notice validation failed/);
  assert.equal(tagged, false);
  f.completeCoverage();
  await f.run('Tag', undefined, { allowStable: true, pushTag: ({ tag, revision }) => {
    assert.equal(tag, 'v1.0.0');
    assert.equal(revision, f.git('rev-parse', 'HEAD'));
    tagged = true;
  } });
  assert.equal(tagged, true);
});
