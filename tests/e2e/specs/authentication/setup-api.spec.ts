import { spawn } from 'node:child_process';

import { test, expect, credentials, csrfWrite, docker, containerOrigin, waitReady } from '../../fixtures';
import { runtimeChecks } from '../../helpers/runtime-checks';

test.use({ ignoreHTTPSErrors: true });

test('setup enforces CSRF, ordered validation, and persists across restart @api', async ({ request, instance }) => {
  const account = credentials('manager');
  const body = { ...account, displayName: 'Manager' };
  const initial = await request.get('/api/setup');

  expect(initial.headers()['cache-control']).toContain('no-store');
  expect(await initial.json()).toEqual({ setupAvailable: true });
  expect((await request.post('/api/setup/manager', { data: body })).status()).toBe(400);

  for (const [invalid, code] of [
    [{ username: 'bad name', displayName: '', password: 'bad' }, 'invalid_username'],
    [{ ...body, displayName: '', password: 'bad' }, 'invalid_display_name'],
    [{ ...body, password: 'bad' }, 'invalid_password'],
  ] as const) {
    const response = await csrfWrite(request, 'POST', '/api/setup/manager', invalid);

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ code });
    expect(await (await request.get('/api/setup')).json()).toEqual({ setupAvailable: true });
  }

  const created = await csrfWrite(request, 'POST', '/api/setup/manager', body);

  expect(created.status()).toBe(201);
  expect(await created.text()).toBe('');
  expect((await request.get('/api/auth/me')).status()).toBe(401);
  expect((await csrfWrite(request, 'POST', '/api/setup/manager', { username: '', displayName: '', password: '' })).status()).toBe(409);

  docker('stop', '--timeout', '25', instance.container);
  docker('start', instance.container);
  await waitReady(containerOrigin(instance.container));
  expect(await (await request.get('/api/setup')).json()).toEqual({ setupAvailable: false });
});

test('parallel setup requests create only one Manager @api', async ({ request, instance }) => {
  const token = (await (await request.get('/api/auth/csrf')).json()).token;
  const responses = await Promise.all(
    Array.from({ length: 8 }, (_, index) =>
      request.post('/api/setup/manager', {
        data: { ...credentials(`manager${index}`), displayName: `Manager ${index}` },
        headers: { 'X-Monkey-CSRF': token },
      }),
    ),
  );
  const statuses = responses.map((response) => response.status());

  expect(statuses.filter((status) => status === 201)).toHaveLength(1);
  expect(statuses.every((status) => status === 201 || status === 409 || status === 503)).toBe(true);
  expect(await (await request.get('/api/setup')).json()).toEqual({ setupAvailable: false });
  const counts = docker(...runtimeChecks(instance), 'setup-state');
  expect(JSON.parse(counts)).toEqual([1, 1, 0]);
});

test('web and host bootstrap cannot both create a Manager @api', async ({ request, instance }) => {
  const host = credentials('host');
  const web = credentials('web');
  const token = (await (await request.get('/api/auth/csrf')).json()).token;
  const command = spawn('docker', ['exec', '-i', instance.container, 'dotnet', '/app/PocketMonkey.Host.dll', 'bootstrap-manager']);
  let output = '';
  command.stdout.on('data', (data: Buffer) => {
    output += data.toString();
  });
  command.stderr.on('data', (data: Buffer) => {
    output += data.toString();
  });
  const exited = new Promise<number | null>((resolve, reject) => {
    command.once('error', reject);
    command.once('close', resolve);
  });
  command.stdin.end(`${host.username}\n${host.password}\n${host.password}\n`);

  const response = await request.post('/api/setup/manager', {
    data: { ...web, displayName: 'Web' },
    headers: { 'X-Monkey-CSRF': token },
  });
  const exitCode = await exited;

  expect((response.status() === 201 && exitCode === 1) || (response.status() === 409 && exitCode === 0)).toBe(true);
  expect(output).not.toContain(host.password);
  const counts = docker(...runtimeChecks(instance), 'setup-state');
  expect(JSON.parse(counts)).toEqual([1, 1, 0]);
});

test('setup has its own instance-wide rate limit @api', async ({ request }) => {
  const token = (await (await request.get('/api/auth/csrf')).json()).token;

  for (let attempt = 0; attempt < 20; attempt++) {
    const response = await request.post('/api/setup/manager', {
      data: { username: '', displayName: '', password: '' },
      headers: { 'X-Monkey-CSRF': token },
    });

    expect(response.status()).toBe(400);
  }

  expect(
    (
      await request.post('/api/setup/manager', {
        data: { username: '', displayName: '', password: '' },
        headers: { 'X-Monkey-CSRF': token },
      })
    ).status(),
  ).toBe(429);
  expect((await csrfWrite(request, 'POST', '/api/auth/login', credentials())).status()).toBe(401);
});

test('database contention returns retryable setup error without partial state @api', async ({ request, instance }) => {
  const account = credentials('manager');
  const token = (await (await request.get('/api/auth/csrf')).json()).token;
  const lock = spawn('docker', [...runtimeChecks(instance), 'setup-lock'], { stdio: ['pipe', 'pipe', 'pipe'] });
  let diagnostics = '';
  lock.stderr.on('data', (data: Buffer) => {
    diagnostics += data.toString();
  });
  const exited = new Promise<number | null>((resolve, reject) => {
    lock.once('error', reject);
    lock.once('close', resolve);
  });

  try {
    await new Promise<void>((resolve, reject) => {
      lock.stdout.once('data', () => resolve());
      lock.once('error', reject);
      lock.once('close', (code) => reject(new Error(`Lock process exited ${code}: ${diagnostics}`)));
    });

    const response = await request.post('/api/setup/manager', {
      data: { ...account, displayName: 'Manager' },
      headers: { 'X-Monkey-CSRF': token },
    });

    expect(response.status()).toBe(503);
    expect(await response.json()).toEqual({ code: 'setup_retry' });
  } finally {
    lock.stdin.end('\n');
    expect(await exited, diagnostics).toBe(0);
  }

  expect(await (await request.get('/api/setup')).json()).toEqual({ setupAvailable: true });
  expect((await csrfWrite(request, 'POST', '/api/setup/manager', { ...account, displayName: 'Manager' })).status()).toBe(201);
});
