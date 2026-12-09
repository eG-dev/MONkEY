import { spawnSync } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import { resolve } from 'node:path';

import {
  test,
  expect,
  bootstrapManager,
  credentials,
  createUser,
  csrfWrite,
  login,
  docker,
  containerOrigin,
  waitReady,
  image,
} from '../../fixtures';
import { picture, upload } from '../../helpers/images';

test.use({ ignoreHTTPSErrors: true });

test('private account images validate content, limits, access and persistence @api', async ({ page, request, instance }) => {
  await page.goto('/');

  const png = await picture(page);
  const manager = bootstrapManager(instance);

  await login(request, manager);

  const created = await csrfWrite(request, 'POST', '/api/accounts', { name: 'Image account' });
  const account = await created.json();
  const path = `/api/accounts/${account.id}/image`;

  expect((await request.get(path)).status()).toBe(404);
  expect((await request.put(path, { data: png, headers: { 'Content-Type': 'image/png' } })).status()).toBe(400);

  await new Promise<void>((resolve, reject) => {
    const interrupted = httpRequest(`${containerOrigin(instance.container)}${path}`, {
      method: 'PUT',
      headers: { 'Content-Length': '1000000', 'Content-Type': 'image/png' },
    });

    interrupted.on('error', (error) => {
      if ('code' in error && error.code === 'ECONNRESET') {
        resolve();
      } else {
        reject(error);
      }
    });
    interrupted.write(Buffer.alloc(1024), () => interrupted.destroy());
  });

  await expect.poll(() => {
    const logs = spawnSync('docker', ['logs', instance.container], { encoding: 'utf8' });

    if (logs.status !== 0) {
      throw new Error(`Could not read container logs: ${logs.stderr}`);
    }

    return `${logs.stdout ?? ''}${logs.stderr ?? ''}`.includes('"event":"image_request_incomplete"');
  }).toBe(true);
  expect((await request.get(path)).status()).toBe(404);

  const oversized = await upload(request, path, Buffer.alloc(20 * 1024 * 1024 + 1));
  const muchTooLarge = Buffer.alloc(40 * 1024 * 1024);
  const transportRejected = await upload(request, path, muchTooLarge);
  const directRejected = await upload(request, `${containerOrigin(instance.container)}${path}`, muchTooLarge);

  expect(oversized.status()).toBe(413);
  expect(await oversized.json()).toEqual({ code: 'image_too_large' });
  expect(transportRejected.status()).toBe(413);
  expect(await transportRejected.json()).toEqual({ code: 'image_too_large' });
  expect(directRejected.status()).toBe(413);
  expect(await directRejected.json()).toEqual({ code: 'image_too_large' });

  const chunkedUpload = (size: number) =>
    new Promise<{ status: number | undefined; body: string }>((resolve, reject) => {
      const upstream = httpRequest(
        `${containerOrigin(instance.container)}${path}`,
        { method: 'PUT', headers: { 'Content-Type': 'image/png' } },
        (response) => {
          const chunks: Buffer[] = [];

          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('error', reject);
          response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString() }));
        },
      );

      upstream.on('error', reject);

      const chunk = Buffer.alloc(1_000_000);

      for (let sent = 0; sent < size; sent += chunk.length) {
        upstream.write(chunk.subarray(0, Math.min(chunk.length, size - sent)));
      }

      upstream.end();
    });

  const atTransportLimit = await chunkedUpload(30_000_000);
  const chunked = await chunkedUpload(30_000_001);

  expect(atTransportLimit.status).toBe(401);
  expect(chunked.status).toBe(413);
  expect(JSON.parse(chunked.body)).toEqual({ code: 'image_too_large' });
  expect((await upload(request, path, await picture(page, 16385, 1))).status()).toBe(400);
  expect((await upload(request, path, await picture(page, 1, 16385))).status()).toBe(400);
  expect((await upload(request, path, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).status()).toBe(400);
  expect((await upload(request, path, png, 'image/jpeg')).status()).toBe(400);
  expect((await upload(request, '/api/accounts/missing/image', png)).status()).toBe(404);
  expect((await upload(request, '/api/accounts/..%2f..%2fkeys/image', png)).status()).toBe(404);

  const padded = Buffer.alloc(20 * 1024 * 1024);

  png.copy(padded);
  Buffer.from('private metadata marker').copy(padded, png.length);

  expect((await upload(request, path, padded)).status()).toBe(204);

  const stored = await request.get(path);

  expect(stored.status()).toBe(200);
  expect(stored.headers()['content-type']).toContain('image/png');
  expect(stored.headers()['cache-control']).toBe('no-store');
  expect(stored.headers()['x-content-type-options']).toBe('nosniff');
  expect((await stored.body()).includes(Buffer.from('private metadata marker'))).toBe(false);

  const photo = await picture(page, 2000, 1000, 'image/jpeg');

  expect((await upload(request, path, photo, 'image/jpeg')).status()).toBe(204);

  const scaled = await (await request.get(path)).body();

  expect([scaled.readUInt32BE(16), scaled.readUInt32BE(20)]).toEqual([512, 256]);

  const firstUrl = (await (await request.get(`/api/accounts/${account.id}`)).json()).imageUrl;

  for (const type of ['image/jpeg', 'image/webp']) {
    expect((await upload(request, path, await picture(page, 200, 100, type), type)).status()).toBe(204);
    expect((await request.get(path)).headers()['content-type']).toContain('image/png');
  }

  const current = await (await request.get(`/api/accounts/${account.id}`)).json();

  expect(current.imageUrl).not.toBe(firstUrl);

  const lastImage = await (await request.get(path)).body();

  expect((await upload(request, path, Buffer.from('not an image'))).status()).toBe(400);
  expect(await (await request.get(path)).body()).toEqual(lastImage);

  docker('restart', instance.container);
  await waitReady(containerOrigin(instance.container));

  expect(await (await request.get(path)).body()).toEqual(lastImage);

  const member = await createUser(request, 'image-reader', 'Image Reader', 'Member');
  expect((await csrfWrite(request, 'PUT', `/api/users/${member.profile.id}/account-assignments`, { accountIds: [account.id] })).status()).toBe(200);

  await login(request, member.account);

  const permanent = credentials('image-reader');

  expect(
    (
      await csrfWrite(request, 'POST', '/api/auth/password', { currentPassword: member.account.password, newPassword: permanent.password })
    ).status(),
  ).toBe(204);

  await login(request, permanent);

  expect((await request.get(path)).status()).toBe(200);
  expect((await upload(request, path, png)).status()).toBe(403);
  expect((await upload(request, path, muchTooLarge)).status()).toBe(413);
  expect((await request.delete(path)).status()).toBe(403);

  await csrfWrite(request, 'POST', '/api/auth/logout', {});

  expect((await request.get(path)).status()).toBe(401);
  expect((await request.put(path, { data: png })).status()).toBe(401);
  expect((await request.put(path, { data: muchTooLarge })).status()).toBe(413);
  expect((await request.delete(path)).status()).toBe(401);
  expect((await request.get(`/images/${current.imageUrl.split('v=')[1]}`)).status()).toBe(404);

  await login(request, manager);

  const token = await request.get('/api/auth/csrf');

  expect((await request.delete(path, { headers: { 'X-Monkey-CSRF': (await token.json()).token } })).status()).toBe(204);
  expect((await request.get(path)).status()).toBe(404);
  expect((await (await request.get(`/api/accounts/${account.id}`)).json()).imageUrl).toBeNull();
});

test('image filesystem failures, atomic audit rollback and orphan recovery hold @api', async () => {
  const output = docker(
    'run',
    '--rm',
    '--network',
    'none',
    '--user',
    '10001:10001',
    '--entrypoint',
    'dotnet',
    '--mount',
    `type=bind,source=${resolve(__dirname, '../../../integration/RuntimeChecks/bin/Release/net11.0')},target=/tests,readonly`,
    image,
    '/tests/RuntimeChecks.dll',
    'image-persistence',
  );

  expect(output).toBe('image_persistence_passed');
});
