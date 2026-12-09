import { spawnSync } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import { resolve } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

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

function pngChunk(type: string, data: Buffer): Buffer {
  const chunk = Buffer.alloc(data.length + 12);

  chunk.writeUInt32BE(data.length);
  chunk.write(type, 4, 'ascii');
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, data.length + 8)), data.length + 8);
  return chunk;
}

test('private account images validate content, limits, access and persistence @api', async ({ page, request, instance }) => {
  await page.goto('/');

  const png = await picture(page);
  const manager = bootstrapManager(instance);

  await login(request, manager);

  const created = await csrfWrite(request, 'POST', '/api/accounts', { name: 'Image account' });
  const account = await created.json();
  const path = `/api/accounts/${account.id}/image`;
  const expectRejected = async (data: Buffer, code: string, type = 'image/png') => {
    const response = await upload(request, path, data, type);

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ code });
  };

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
  await expectRejected(await picture(page, 513, 1), 'image_dimensions');
  await expectRejected(await picture(page, 1, 513), 'image_dimensions');
  expect((await upload(request, path, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).status()).toBe(400);
  expect((await upload(request, path, png, 'image/jpeg')).status()).toBe(400);
  expect((await upload(request, '/api/accounts/missing/image', png)).status()).toBe(404);
  expect((await upload(request, '/api/accounts/..%2f..%2fkeys/image', png)).status()).toBe(404);

  const animated = Buffer.concat([png.subarray(0, 33), pngChunk('acTL', Buffer.alloc(8)), png.subarray(33)]);
  const malformedChunk = Buffer.concat([png.subarray(0, 33), Buffer.from([0x7f, 0xff, 0xff, 0xff]), Buffer.from('tEXt')]);
  const malformedTransparency = Buffer.concat([png.subarray(0, 33), pngChunk('tRNS', Buffer.alloc(1)), png.subarray(33)]);
  const header = Buffer.alloc(13);

  header.writeUInt32BE(2);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 3;
  const compressedPixels = deflateSync(Buffer.from([0, 0, 1]));
  const indexed = (pixels: Buffer) => Buffer.concat([
    png.subarray(0, 8),
    pngChunk('IHDR', header),
    pngChunk('PLTE', Buffer.from([255, 0, 0, 0, 0, 255])),
    pngChunk('tRNS', Buffer.from([0, 255])),
    pngChunk('IDAT', pixels),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  const corruptPixels = Buffer.from(compressedPixels);

  corruptPixels[corruptPixels.length - 1] ^= 1;

  await expectRejected(animated, 'invalid_image');
  await expectRejected(malformedChunk, 'invalid_image');
  await expectRejected(malformedTransparency, 'invalid_image');
  await expectRejected(indexed(corruptPixels), 'invalid_image');
  await expectRejected(indexed(deflateSync(Buffer.from([0, 0, 2]))), 'invalid_image');
  expect((await upload(request, path, indexed(compressedPixels))).status()).toBe(204);

  const indexedResult = await (await request.get(path)).body();
  const indexedPixels = await page.evaluate(async (base64) => {
    const image = new Image();

    image.src = `data:image/png;base64,${base64}`;
    await image.decode();

    const canvas = document.createElement('canvas');

    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;

    context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(0, 0, 2, 1).data);
  }, indexedResult.toString('base64'));

  expect(indexedPixels).toEqual([0, 0, 0, 0, 0, 0, 255, 255]);

  const marker = Buffer.from('Comment\0private metadata marker');
  const withMetadata = Buffer.concat([png.subarray(0, 33), pngChunk('tEXt', marker), png.subarray(33)]);
  const padded = Buffer.alloc(20 * 1024 * 1024);

  withMetadata.copy(padded);

  expect((await upload(request, path, padded)).status()).toBe(204);

  const stored = await request.get(path);

  expect(stored.status()).toBe(200);
  expect(stored.headers()['content-type']).toContain('image/png');
  expect(stored.headers()['cache-control']).toBe('no-store');
  expect(stored.headers()['x-content-type-options']).toBe('nosniff');
  expect((await stored.body()).includes(Buffer.from('private metadata marker'))).toBe(false);

  expect((await upload(request, path, await picture(page, 512, 256))).status()).toBe(204);

  const firstUrl = (await (await request.get(`/api/accounts/${account.id}`)).json()).imageUrl;

  for (const type of ['image/jpeg', 'image/webp']) {
    await expectRejected(await picture(page, 200, 100, type), 'invalid_image', type);
  }

  expect((await upload(request, path, await picture(page, 16, 16, 'image/png', '#00000000'))).status()).toBe(204);
  const current = await (await request.get(`/api/accounts/${account.id}`)).json();

  expect(current.imageUrl).not.toBe(firstUrl);

  const lastImage = await (await request.get(path)).body();
  const alpha = await page.evaluate(async (base64) => {
    const image = new Image();

    image.src = `data:image/png;base64,${base64}`;
    await image.decode();

    const canvas = document.createElement('canvas');

    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;

    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, 1, 1).data[3];
  }, lastImage.toString('base64'));

  expect(alpha).toBe(0);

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

test('image filesystem failures, atomic reference rollback and orphan recovery hold @api', async () => {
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
