import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { invokePrerelease } from './invoke-prerelease.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repository = 'eG-dev/MONkEY';

export async function runVersionWorkflow({ action, version, confirmation, token, repositoryRoot = root,
  invoke = invokePrerelease, run = execFileSync, request = fetch }) {
  assert(action === 'Prepare' || action === 'Tag', 'Choose Prepare or Tag.');
  assert(version, 'Provide the version without a v prefix.');
  assert(token, 'The workflow token is missing.');
  assert.equal(confirmation, action === 'Prepare' ? `prepare-${version}` : `v${version}`,
    'Confirmation must exactly match the version branch or tag.');

  if (action === 'Tag') {
    const manifest = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'app/web/package.json'), 'utf8'));
    assert.equal(version, manifest.version, 'The requested version must match the merged application version.');
  }

  const gh = args => run('gh', args, {
    cwd: repositoryRoot, encoding: 'utf8', env: { ...process.env, GH_TOKEN: token },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  const authenticatedRequest = (url, options) => request(url, {
    ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
  const git = (directory, args) => run('git', ['-C', directory, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
      GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}` },
  }).trim();
  const pushTag = async ({ tag, version: tagVersion, revision }) => {
    git(repositoryRoot, ['tag', '-a', tag, '-m', `POCKET MONkEY ${tagVersion}`, revision]);
    git(repositoryRoot, ['push', 'origin', `refs/tags/${tag}`]);
  };
  await invoke({
    action, version: action === 'Prepare' ? version : undefined, repositoryRoot,
    allowStable: true, request: authenticatedRequest, pushTag, ...(action === 'Tag' ? { git } : {}),
    prompt: async () => confirmation,
  });

  if (action === 'Prepare') {
    const url = gh(['pr', 'create', '--repo', repository, '--base', 'main',
      '--head', `prepare-${version}`, '--title', `Prepare ${version} version`,
      '--body', 'Review the version change and merge it after the required checks pass. Tag the verified main commit separately.']);
    console.log(`Created pull request: ${url}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await runVersionWorkflow({
      action: process.env.VERSION_ACTION, version: process.env.VERSION,
      confirmation: process.env.VERSION_CONFIRMATION, token: process.env.GH_TOKEN,
    });
  } catch (error) {
    console.error(error.message);
    if (error.stderr) console.error(String(error.stderr).trim());
    process.exitCode = 1;
  }
}
