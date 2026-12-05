import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function gitCommand(repositoryRoot, args) {
  return execFileSync('git', ['-C', repositoryRoot, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function assertVersion(version, allowStable) {
  const match = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(version);
  assert(match && (allowStable || match[4]), 'Use a strict version such as 0.3.0-beta.1, without a v prefix.');
  assert(!match[4]?.split('.').some(identifier => /^0[0-9]+$/.test(identifier)), 'Numeric prerelease identifiers must not have leading zeroes.');
}

export async function invokePrerelease({ action, version, repositoryRoot = root, git = gitCommand,
  request = fetch, prompt, output = console.log, allowStable = false, pushTag }) {
  assert(action === 'Prepare' || action === 'Tag', 'Choose Prepare or Tag.');
  const runGit = (...args) => git(repositoryRoot, args);
  function cleanMain() {
    assert(!runGit('status', '--porcelain', '--untracked-files=normal'), 'The worktree must be clean.');
    assert.equal(runGit('branch', '--show-current'), 'main', 'Switch to main first.');
    const remote = runGit('remote', 'get-url', 'origin');
    assert(/^(https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)eG-dev\/MONkEY(?:\.git)?\/?$/i.test(remote),
      'origin must point to the eG-dev/MONkEY GitHub repository.');
    const revision = runGit('rev-parse', 'HEAD');
    const remoteMain = runGit('ls-remote', '--heads', 'origin', 'refs/heads/main').split('\n').filter(Boolean);
    assert(remoteMain.length === 1 && remoteMain[0].split('\t')[0] === revision,
      'Local main must exactly match origin/main. Fetch and update it first.');
    return revision;
  }
  function tagAvailable(tag) {
    assert(!runGit('tag', '--list', tag) && !runGit('ls-remote', '--tags', 'origin', `refs/tags/${tag}`),
      `Tag ${tag} already exists locally or on origin; this helper does not move or reuse tags.`);
  }
  function branchAvailable(branch) {
    assert(!runGit('branch', '--list', branch) && !runGit('ls-remote', '--heads', 'origin', `refs/heads/${branch}`),
      `Branch ${branch} already exists locally or on origin.`);
  }

  const revision = cleanMain();
  const manifest = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'app/web/package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'app/web/package-lock.json'), 'utf8'));
  assert(lock.version === manifest.version && lock.packages?.['']?.version === manifest.version,
    'Manifest and lockfile versions disagree.');

  if (action === 'Prepare') {
    assert(version, 'Prepare requires --version.');
    assertVersion(version, allowStable);
    tagAvailable(`v${version}`);
    const branch = `prepare-${version}`;
    branchAvailable(branch);
    output(`Create and push ${branch} from main (${revision}) with version ${version}.`);
    assert.equal(await prompt(`Type ${branch} to continue: `), branch, 'Cancelled; no changes made.');
    assert.equal(cleanMain(), revision, 'main changed during confirmation; restart the check.');
    tagAvailable(`v${version}`);
    branchAvailable(branch);
    runGit('switch', '-c', branch);
    const npmArgs = ['--prefix', 'app/web', 'version', version, '--no-git-tag-version', '--ignore-scripts'];
    const npm = process.platform === 'win32'
      ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `npm ${npmArgs.join(' ')}`],
        { cwd: repositoryRoot, stdio: 'inherit' })
      : spawnSync('npm', npmArgs, { cwd: repositoryRoot, stdio: 'inherit' });
    assert.equal(npm.status, 0, `npm version failed; inspect the branch before retrying. ${npm.error?.message ?? ''}`);
    runGit('add', '--', 'app/web/package.json', 'app/web/package-lock.json');
    runGit('commit', '-m', `Prepare ${version} version`);
    runGit('push', '--set-upstream', 'origin', branch);
    output(`Open and merge a PR for ${branch}. Tag the reviewed main commit afterwards.`);
  } else {
    assert(!version, 'Tag reads the version from the manifest; do not pass --version.');
    version = manifest.version;
    assertVersion(version, allowStable);
    const tag = `v${version}`;
    tagAvailable(tag);
    const uri = `https://api.github.com/repos/eG-dev/MONkEY/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=${revision}&per_page=10`;
    const response = await request(uri, { headers: { 'User-Agent': 'POCKET-MONkEY-release-helper', Accept: 'application/vnd.github+json' } });
    assert(response.ok, `GitHub CI query failed with HTTP ${response.status}.`);
    const runs = await response.json();
    const run = runs.workflow_runs.filter(item => item.head_sha === revision && item.head_branch === 'main' && item.event === 'push')
      .sort((left, right) => right.run_number - left.run_number)[0];
    assert(run && run.status === 'completed' && run.conclusion === 'success', `No successful latest main CI run found for ${revision}.`);
    output(`Verified main CI: ${run.html_url}`);

    const { assembleNotices } = await import(pathToFileURL(path.join(repositoryRoot, 'app/web/scripts/assemble-notices.mjs')).href);
    try {
      const result = assembleNotices({ inputRoot: repositoryRoot, release: true });
      assert(fs.readFileSync(path.join(repositoryRoot, 'THIRD-PARTY-NOTICES.txt')).equals(result.bundle), 'Stale assembled THIRD-PARTY-NOTICES.txt.');
    } catch (error) {
      throw new Error(`Release notice validation failed; review and resolve the reported inputs before tagging: ${error.message}`, { cause: error });
    }
    output(`Tag and push ${tag} at ${revision}.${version.includes('-') ? ' Pushing starts the prerelease workflow.' : ' Stable publication is not enabled.'}`);
    output('Confirm that rights, source delivery, security, tag protection and remaining release gates have been reviewed.');
    assert.equal(await prompt(`Type ${tag} to continue: `), tag, 'Cancelled; no tag created.');
    assert.equal(cleanMain(), revision, 'main changed during confirmation; restart the check.');
    tagAvailable(tag);
    if (pushTag) {
      await pushTag({ tag, version, revision });
    } else {
      runGit('tag', '-a', tag, '-m', `POCKET MONkEY ${version}`);
      runGit('push', 'origin', `refs/tags/${tag}`);
    }
    output(`Pushed ${tag}.${version.includes('-') ? ' Review the draft and approve publication separately.' : ' No release was published.'}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const { values } = parseArgs({ options: { action: { type: 'string' }, version: { type: 'string' } } });
    await invokePrerelease({ action: values.action, version: values.version, prompt: message => input.question(message) });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    input.close();
  }
}
