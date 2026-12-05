import { test, expect } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';

import { bootstrapManager, containerOrigin, csrfWrite, docker, image, login, secureOrigin, waitReady } from '../../fixtures';

test('Compose initializes bind storage and preserves application data across replacement @desktop', async ({ playwright }) => {
  test.setTimeout(120_000);
  const directory = mkdtempSync(join(tmpdir(), 'monkey-compose-storage-'));
  const project = `monkey-storage-${randomUUID()}`;
  const compose = parse(readFileSync(resolve(__dirname, '../../../../deploy/compose.yaml'), 'utf8'));
  const exports = readFileSync(resolve(__dirname, '../../../../deploy/compose.exports.yaml'), 'utf8');
  compose.services.app.image = image;
  delete compose.services.app.build;
  compose.services.app.ports = ['127.0.0.1::8080'];
  compose.services.app.environment.USERMAP_UID = '10001';
  compose.services.app.environment.USERMAP_GID = '10001';
  compose.services.app.environment.MONKEY_PUBLIC_URL = 'https://localhost';
  writeFileSync(join(directory, 'compose.yaml'), stringify(compose));
  writeFileSync(join(directory, 'compose.exports.yaml'), exports);
  const args = ['compose', '--project-name', project, '-f', join(directory, 'compose.yaml'), '-f', join(directory, 'compose.exports.yaml')];
  const run = (...command: string[]) => execFileSync('docker', [...args, ...command], { encoding: 'utf8', timeout: 60_000 }).trim();

  try {
    run('up', '-d', '--no-build');
    let container = run('ps', '-q', 'app');
    let origin = containerOrigin(container);
    await waitReady(origin);
    const account = bootstrapManager({ container, origin, volume: '' });
    const proxy = await secureOrigin({ container, origin, volume: '' });
    const client = await playwright.request.newContext({ baseURL: proxy.origin, ignoreHTTPSErrors: true });

    try {
      await login(client, account);
      const created = await csrfWrite(client, 'POST', '/api/accounts', { name: 'Bind mount account' });
      expect(created.status()).toBe(201);
      const saved = await created.json();

      expect(docker('exec', '--user', '10001:10001', container, 'stat', '-c', '%a %u:%g', '/storage/data', '/storage/exports').split('\n'))
        .toEqual(['700 10001:10001', '700 10001:10001']);
      expect(docker('exec', '--user', '10001:10001', container, 'sh', '-c', "awk '/^Uid:/ { print $2 }' /proc/1/status")).toBe('10001');
      expect(docker('exec', '--user', '10001:10001', container, 'sh', '-c', "awk '/^CapEff:/ { print $2 }' /proc/1/status")).toBe('0000000000000000');
      await expect.poll(() => docker('exec', '--user', '10001:10001', container, 'sh', '-c',
        'find /storage/exports -maxdepth 1 -name "pocket-monkey-*.json" -type f | wc -l')).not.toBe('0');
      run('up', '-d', '--no-build', '--force-recreate', 'app');
      container = run('ps', '-q', 'app');
      origin = containerOrigin(container);
      await waitReady(origin);

      const newProxy = await secureOrigin({ container, origin, volume: '' });
      const after = await playwright.request.newContext({ baseURL: newProxy.origin, ignoreHTTPSErrors: true });
      try {
        await login(after, account);
        expect(await (await after.get(`/api/accounts/${saved.id}`)).json()).toEqual(saved);
      } finally {
        await after.dispose();
        await newProxy.close();
      }
    } finally {
      await client.dispose();
      await proxy.close();
    }
  } finally {
    if (test.info().status !== test.info().expectedStatus) {
      const logs = spawnSync('docker', [...args, 'logs', '--no-color'], { encoding: 'utf8', timeout: 30_000 });
      await test.info().attach('compose-storage.log', { body: logs.stdout + logs.stderr, contentType: 'text/plain' });
    }

    const result = spawnSync('docker', [...args, 'down', '--volumes', '--remove-orphans'], { encoding: 'utf8', timeout: 60_000 });
    const cleanup = spawnSync('docker', ['run', '--rm', '--user', '0:0', '--entrypoint', 'sh', '-v', `${directory}:/cleanup`, image, '-c',
      'rm -rf /cleanup/storage'], { encoding: 'utf8', timeout: 60_000 });
    rmSync(directory, { recursive: true, force: true });
    expect(result.status, result.stderr).toBe(0);
    expect(cleanup.status, cleanup.stderr).toBe(0);
  }
});

test('container entrypoint uses configured UID/GID and rejects root mappings @desktop', async () => {
  test.setTimeout(90_000);
  const volume = `monkey-usermap-${randomUUID()}`;
  const container = `${volume}-app`;
  const mount = `type=volume,source=${volume},target=/storage`;
  docker('volume', 'create', volume);
  const appOptions = ['--network', 'none', '--user', '0:0',
    '--cap-drop', 'ALL', '--cap-add', 'CHOWN', '--cap-add', 'SETUID', '--cap-add', 'SETGID', '--cap-add', 'SETPCAP',
    '--env', 'MONKEY_DATA_PATH=/storage/data', '--env', 'MONKEY_PUBLIC_URL=https://localhost',
    '--mount', mount];

  try {
    const rootMapping = spawnSync('docker', ['run', '--rm', ...appOptions,
      '--env', 'USERMAP_UID=0', '--env', 'USERMAP_GID=10003', image], { encoding: 'utf8', timeout: 30_000 });

    expect(rootMapping.status).not.toBe(0);
    expect(rootMapping.stderr).toContain('USERMAP_UID must be a positive decimal ID');
    expect(docker('run', '--rm', '--entrypoint', 'sh', '--mount', mount, image, '-c', 'test ! -e /storage/data')).toBe('');

    docker('run', '--detach', '--name', container, ...appOptions,
      '--env', 'USERMAP_UID=10002', '--env', 'USERMAP_GID=10003', image);

    await expect.poll(() => docker('inspect', '--format', '{{.State.Running}}', container)).toBe('true');
    expect(docker('exec', '--user', '10002:10003', container, 'sh', '-c', "awk '/^Uid:/ { print $2 }' /proc/1/status")).toBe('10002');
    expect(docker('exec', '--user', '10002:10003', container, 'sh', '-c', "awk '/^Gid:/ { print $2 }' /proc/1/status")).toBe('10003');
    expect(docker('exec', '--user', '10002:10003', container, 'stat', '-c', '%a %u:%g', '/storage/data')).toBe('700 10002:10003');
    expect(docker('exec', '--user', '10002:10003', container, 'sh', '-c', "awk '/^CapEff:/ { print $2 }' /proc/1/status")).toBe('0000000000000000');
  } finally {
    spawnSync('docker', ['rm', '--force', container], { encoding: 'utf8', timeout: 30_000 });
    docker('volume', 'rm', volume);
  }
});

test('container entrypoint refuses existing unusable directories and symbolic links without changing them @desktop', async () => {
  const volume = `monkey-init-${randomUUID()}`;
  const container = `${volume}-app`;
  const mount = `type=volume,source=${volume},target=/storage`;
  docker('volume', 'create', volume);

  try {
    docker('run', '--rm', '--user', '0:0', '--entrypoint', 'sh', '--mount', mount, image, '-c',
      'mkdir -m 700 /storage/data; touch /storage/data/keep');
    const appOptions = ['--network', 'none', '--user', '0:0',
      '--cap-drop', 'ALL', '--cap-add', 'CHOWN', '--cap-add', 'SETUID', '--cap-add', 'SETGID', '--cap-add', 'SETPCAP',
      '--env', 'MONKEY_DATA_PATH=/storage/data', '--env', 'MONKEY_PUBLIC_URL=https://localhost',
      '--mount', mount];
    const denied = spawnSync('docker', ['run', '--rm', ...appOptions, image], { encoding: 'utf8', timeout: 30_000 });

    expect(denied.status).not.toBe(0);
    expect(denied.stderr).toContain('must be writable and accessible');
    expect(docker('run', '--rm', '--user', '0:0', '--entrypoint', 'sh', '--mount', mount, image, '-c',
      'stat -c "%a %u:%g" /storage/data; test -f /storage/data/keep')).toBe('700 0:0');

    docker('run', '--rm', '--user', '0:0', '--entrypoint', 'sh', '--mount', mount, image, '-c',
      'chown 10001:10001 /storage/data; chmod 750 /storage/data');
    docker('run', '--detach', '--name', container, ...appOptions, image);

    await expect.poll(() => docker('inspect', '--format', '{{.State.Running}}', container)).toBe('true');
    expect(docker('exec', '--user', '10001:10001', container, 'sh', '-c', "awk '/^Uid:/ { print $2 }' /proc/1/status")).toBe('10001');
    expect(docker('exec', '--user', '10001:10001', container, 'stat', '-c', '%a %u:%g', '/storage/data')).toBe('750 10001:10001');
    docker('stop', '--time', '1', container);
    docker('rm', container);

    docker('run', '--rm', '--user', '0:0', '--entrypoint', 'sh', '--mount', mount, image, '-c',
      'mv /storage/data /storage/original; ln -s original /storage/data');
    const linked = spawnSync('docker', ['run', '--rm', ...appOptions, image], { encoding: 'utf8', timeout: 30_000 });

    expect(linked.status).not.toBe(0);
    expect(linked.stderr).toContain('symbolic link');
    expect(docker('run', '--rm', '--user', '0:0', '--entrypoint', 'test', '--mount', mount, image,
      '-f', '/storage/original/keep')).toBe('');
  } finally {
    spawnSync('docker', ['rm', '--force', container], { encoding: 'utf8', timeout: 30_000 });
    docker('volume', 'rm', volume);
  }
});
