import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

import { bootstrapManager, containerOrigin, createUser, csrfWrite, docker, image, login, secureOrigin, waitReady } from '../../fixtures';
import { picture, upload } from '../../helpers/images';

test('guided development scenarios replace only the selected stopped Compose volume @desktop', async ({ playwright, page }) => {
  test.setTimeout(240_000);
  const root = mkdtempSync(resolve(tmpdir(), 'monkey-scenario-wizard-'));
  const project = `pmwizard${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const volume = `${project}-data`;
  const compose = resolve(root, 'compose.yaml');
  const scripts = resolve(root, 'scripts');
  const fixtures = resolve(root, 'tests/fixtures/financial-snapshots');
  const password = `Wizard-Aa1-${randomUUID().slice(0, 8)}`;
  mkdirSync(scripts, { recursive: true });
  mkdirSync(fixtures, { recursive: true });

  for (const file of ['financial-scenarios.mjs', 'development-scenarios.mjs', 'scenario-volume-transfer.mjs']) {
    copyFileSync(resolve('../../scripts', file), resolve(scripts, file));
  }

  cpSync(resolve('../fixtures/financial-snapshots'), fixtures, { recursive: true });
  writeFileSync(
    compose,
    JSON.stringify({
      services: {
        app: {
          image,
          environment: {
            MONKEY_PUBLIC_URL: 'https://localhost',
            TZ: 'UTC',
            MONKEY_CURRENCY: 'EUR',
            MONKEY_TRANSACTION_RETENTION_MONTHS: '24',
          },
          ports: ['127.0.0.1::8080'],
          volumes: [`${volume}:/data`],
        },
      },
      volumes: { [volume]: { name: volume } },
    }),
  );
  const composeArgs = ['compose', '-p', project, '-f', compose];

  function databaseDigest() {
    return docker(
      'run',
      '--rm',
      '--network',
      'none',
      '--entrypoint',
      'sha256sum',
      '--mount',
      `type=volume,source=${volume},target=/data,readonly`,
      image,
      '/data/monkey.db',
    );
  }

  async function wizard(
    scenario: number,
    options: {
      designate?: boolean;
      retry?: boolean;
      password?: string;
      confirmation?: string;
      cancel?: boolean;
    } = {},
  ) {
    const child = spawn(process.execPath, [resolve(scripts, 'financial-scenarios.mjs')], { stdio: 'pipe' });
    const suppliedPassword = options.password ?? password;
    const prompts: { text: string; answer: (output: string) => string }[] = [
      {
        text: 'Installation number: ',
        answer: (output) => {
          const selection = output.match(new RegExp(`(?:^|\\n)(\\d+): ${project}/app `));
          expect(selection).not.toBeNull();
          return selection![1];
        },
      },
      ...(options.designate ? [{ text: 'Type DESIGNATE to continue: ', answer: () => 'DESIGNATE' }] : []),
      ...(options.retry ? [{ text: 'Type RETRY to stage a fresh replacement: ', answer: () => 'RETRY' }] : []),
      { text: 'Scenario number: ', answer: () => String(scenario) },
      { text: `Type RESET ${volume} to continue: `, answer: () => (options.cancel ? 'cancel' : `RESET ${volume}`) },
      ...(options.cancel
        ? []
        : [
            { text: 'New manager password: ', answer: () => suppliedPassword },
            { text: 'Confirm manager password: ', answer: () => options.confirmation ?? suppliedPassword },
          ]),
    ];
    let output = '';
    let error = '';
    let next = 0;
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString();

      while (next < prompts.length && output.includes(prompts[next].text)) {
        child.stdin.write(`${prompts[next].answer(output)}\n`);
        next += 1;
      }
    });
    child.stderr.on('data', (chunk: Buffer) => {
      error += chunk.toString();
    });
    const status = await new Promise<number | null>((resolveExit, reject) => {
      child.on('error', reject);
      child.on('exit', resolveExit);
    });
    expect(output + error).not.toContain(suppliedPassword);
    if (options.confirmation) {
      expect(output + error).not.toContain(options.confirmation);
    }
    return { status, output, error };
  }

  let proxy: Awaited<ReturnType<typeof secureOrigin>> | undefined;

  try {
    docker(...composeArgs, 'up', '--detach');
    const container = docker(...composeArgs, 'ps', '--quiet', 'app');
    const instance = { container, volume, origin: containerOrigin(container) };
    await waitReady(instance.origin);
    const oldManager = bootstrapManager(instance);
    proxy = await secureOrigin(instance);
    const original = await playwright.request.newContext({ baseURL: proxy.origin, ignoreHTTPSErrors: true });
    await login(original, oldManager);
    const account = await (await csrfWrite(original, 'POST', '/api/accounts', { name: 'Before reset' })).json();
    const member = await createUser(original, 'old-member', 'Old Member', 'Member');
    expect(
      (await csrfWrite(original, 'PUT', `/api/users/${member.profile.id}/account-assignments`, { accountIds: [account.id] })).status(),
    ).toBe(200);
    expect((await upload(original, `/api/accounts/${account.id}/image`, await picture(page, 4, 4))).status()).toBe(204);
    const oldState = await original.storageState();

    const running = await wizard(2);
    expect(running.status).not.toBe(0);
    expect(running.error).toContain('Stop the selected Compose service');
    await original.dispose();
    await proxy.close();
    proxy = undefined;
    docker(...composeArgs, 'stop', 'app');
    const originalDatabase = databaseDigest();

    const rejected = await wizard(2, { designate: true, password: 'short' });
    expect(rejected.status).not.toBe(0);
    expect(rejected.error).toContain('Manager bootstrap failed');

    const mismatch = await wizard(2, { confirmation: 'Different-Aa1-password' });
    expect(mismatch.status).not.toBe(0);
    expect(mismatch.error).toContain('Passwords do not match');

    const unrelated = `${project}-unrelated`;
    docker('create', '--name', unrelated, '--mount', `type=volume,source=${volume},target=/unrelated`, image);

    try {
      const refused = await wizard(2);
      expect(refused.status).not.toBe(0);
      expect(refused.error).toContain('Volume is attached to an unrelated container');
    } finally {
      docker('rm', unrelated);
    }

    const fixture = resolve(fixtures, 'signed-balances.json');
    const snapshot = readFileSync(fixture, 'utf8');
    writeFileSync(fixture, JSON.stringify({ ...JSON.parse(snapshot), timezone: 'Europe/Berlin' }));
    const incompatible = await wizard(2);
    expect(incompatible.status).not.toBe(0);
    expect(incompatible.error).toContain('Scenario configuration does not match');
    writeFileSync(fixture, snapshot);
    expect(databaseDigest()).toBe(originalDatabase);

    const loaded = await wizard(2);
    expect(loaded.status, loaded.error).toBe(0);
    expect(loaded.output).toContain('Scenario ready');
    docker(...composeArgs, 'start', 'app');
    instance.origin = containerOrigin(container);
    await waitReady(instance.origin);
    proxy = await secureOrigin(instance);
    const current = await playwright.request.newContext({ baseURL: proxy.origin, ignoreHTTPSErrors: true });
    await login(current, { username: 'manager', password });
    const accounts = await (await current.get('/api/accounts')).json();
    expect(accounts.map((account: { name: string }) => account.name).sort()).toEqual(['Negative', 'Positive', 'Zero']);
    expect(await (await current.get('/api/users')).json()).toHaveLength(1);
    expect(docker('exec', container, 'ls', '-A', '/data/images')).toBe('');
    const oldSession = await playwright.request.newContext({ baseURL: proxy.origin, ignoreHTTPSErrors: true, storageState: oldState });
    expect((await oldSession.get('/api/accounts')).status()).toBe(401);
    await oldSession.dispose();
    await current.dispose();
    await proxy.close();
    proxy = undefined;
    docker(...composeArgs, 'stop', 'app');

    const cancelled = await wizard(5, { cancel: true });
    expect(cancelled.status).not.toBe(0);
    expect(cancelled.error).toContain('Reset cancelled');

    const transfer = resolve(scripts, 'scenario-volume-transfer.mjs');
    const originalTransfer = readFileSync(transfer, 'utf8');
    writeFileSync(
      transfer,
      `if (process.argv[2] === 'replace') { (await import('node:fs')).unlinkSync('/target/monkey.db'); throw new Error('injected interruption'); }\n${originalTransfer}`,
    );
    const interrupted = await wizard(5);
    expect(interrupted.status).not.toBe(0);
    expect(interrupted.error).toContain('Reset incomplete');
    copyFileSync(resolve('../../scripts/scenario-volume-transfer.mjs'), transfer);

    const cleared = await wizard(5, { retry: true });
    expect(cleared.status, cleared.error).toBe(0);
    expect(cleared.output).toContain('previous reset was interrupted');
    docker(...composeArgs, 'start', 'app');
    instance.origin = containerOrigin(container);
    await waitReady(instance.origin);
    proxy = await secureOrigin(instance);
    const empty = await playwright.request.newContext({ baseURL: proxy.origin, ignoreHTTPSErrors: true });
    await login(empty, { username: 'manager', password });
    expect(await (await empty.get('/api/accounts')).json()).toEqual([]);
    await empty.dispose();
  } finally {
    await proxy?.close();
    docker(...composeArgs, 'down', '--volumes', '--remove-orphans');
    rmSync(root, { recursive: true, force: true });
  }
});
