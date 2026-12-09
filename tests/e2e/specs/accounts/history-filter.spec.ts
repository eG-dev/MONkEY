import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import { test, expect, bootstrapManager, containerOrigin, csrfWrite, docker, image, login, signIn, waitReady } from '../../fixtures';
import { createAccount, createReader } from '../../helpers/ledger';

test.use({ ignoreHTTPSErrors: true, retentionMonths: 24 });

test('allowance-only history is snapshot-bounded and paginated across retained entries', async ({ page, request, instance }) => {
  const manager = bootstrapManager(instance);
  await login(request, manager);
  const account = await createAccount(request, 'History filter');
  const reader = await createReader(request);
  await login(request, manager);
  const other = await createAccount(request, 'Unassigned history');
  const path = `/api/accounts/${account.id}/transactions`;
  expect((await csrfWrite(request, 'POST', `/api/accounts/${account.id}/opening`, {
    amount: '10.00',
    idempotencyKey: randomUUID(),
  })).status()).toBe(200);

  const empty = await (await request.get(`${path}?source=allowance`)).json();
  expect(empty.entries).toEqual([]);
  expect(empty.totalCount).toBe(0);
  expect(empty.nextCursor).toBeNull();
  await signIn(page, manager, `/accounts/${account.id}`);
  await page.locator('#account-details-tab-bookings').click();
  await page.locator('#account-details-allowance-filter').click();
  await expect(page.locator('#account-details-history-empty')).toBeVisible();
  await expect(page.locator('#account-details-history-page')).toHaveCount(0);

  docker('stop', instance.container);
  expect(docker(
    'run', '--rm', '--network', 'none', '--user', '10001:10001', '--entrypoint', 'dotnet',
    '--mount', `type=bind,source=${resolve(__dirname, '../../../integration/RuntimeChecks/bin/Release/net11.0')},target=/checks,readonly`,
    '--mount', `type=volume,source=${instance.volume},target=/data`,
    image, '/checks/RuntimeChecks.dll', 'allowance-fixture', '/data/monkey.db', account.id, 'seed-long-history',
  )).toBe('allowance_fixture_ready');
  docker('start', instance.container);
  await waitReady(containerOrigin(instance.container));
  await expect.poll(async () => (await (await request.get(`${path}?source=allowance`)).json()).totalCount).toBe(12);

  for (let index = 0; index < 11; index++) {
    expect((await csrfWrite(request, 'POST', path, {
      amount: '0.01', source: 'deposit', comment: `Manual ${index}`, idempotencyKey: randomUUID(),
    })).status()).toBe(200);
  }

  const first = await (await request.get(`${path}?pageSize=10&source=allowance`)).json();
  expect(first.totalCount).toBe(12);
  expect(first.entries).toHaveLength(10);
  expect(first.entries.every((entry: { source: string }) => entry.source === 'allowance')).toBe(true);
  expect((await request.get(`${path}?pageSize=10&cursor=${encodeURIComponent(first.nextCursor)}`)).status()).toBe(400);
  expect(await (await request.get(`${path}?source=deposit`)).json()).toEqual({ code: 'invalid_history_source' });

  expect((await csrfWrite(request, 'POST', path, {
    amount: '0.01', source: 'withdrawal', idempotencyKey: randomUUID(),
  })).status()).toBe(200);
  const second = await (await request.get(`${path}?pageSize=10&source=allowance&cursor=${encodeURIComponent(first.nextCursor)}`)).json();
  expect(second.totalCount).toBe(12);
  expect(second.entries).toHaveLength(2);
  expect(new Set([...first.entries, ...second.entries].map((entry: { id: string }) => entry.id)).size).toBe(12);
  expect(second.nextCursor).toBeNull();

  const unfiltered = await (await request.get(`${path}?pageSize=10`)).json();
  const legacy = JSON.parse(Buffer.from(unfiltered.nextCursor, 'base64').toString('utf8'));
  delete legacy.Source;
  const legacyCursor = Buffer.from(JSON.stringify(legacy)).toString('base64');
  expect((await request.get(`${path}?cursor=${encodeURIComponent(legacyCursor)}`)).status()).toBe(200);
  expect((await request.get(`${path}?source=allowance&cursor=${encodeURIComponent(unfiltered.nextCursor)}`)).status()).toBe(400);

  await login(request, reader);
  expect((await request.get(`${path}?source=allowance`)).status()).toBe(200);
  expect((await request.get(`/api/accounts/${other.id}/transactions?source=allowance`)).status()).toBe(404);

  await page.goto(`/accounts/${account.id}`);
  await page.locator('#account-details-tab-overview').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#account-details-tab-bookings')).toBeFocused();
  await expect(page.locator('#account-details-tab-bookings')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('ledger-entry')).toHaveCount(10);
  await page.locator('#account-details-allowance-filter').click();
  await expect(page.locator('#account-details-allowance-filter')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('ledger-entry')).toHaveCount(10);
  await expect(page.locator('#account-details-history-page')).toHaveText('Page 1 of 2');
  await expect(page.getByTestId('ledger-entry').first()).toContainText('Allowance');
  await page.locator('#account-details-history-next').click();
  await expect(page.getByTestId('ledger-entry')).toHaveCount(2);
  await expect(page.locator('#account-details-history-page')).toHaveText('Page 2 of 2');
  await page.locator('#account-details-tab-overview').click();
  await page.locator('#account-details-tab-bookings').click();
  await expect(page.locator('#account-details-allowance-filter')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#account-details-history-page')).toHaveText('Page 2 of 2');
  await page.locator('#account-details-allowance-filter').click();
  await expect(page.locator('#account-details-history-page')).toHaveText('Page 1 of 3');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.locator('#account-details-allowance-filter').click();
  await expect(page.locator('#account-details-history-page')).toHaveText('Page 1 of 2');
  docker('stop', instance.container);
  expect(docker(
    'run', '--rm', '--network', 'none', '--user', '10001:10001', '--entrypoint', 'dotnet',
    '--mount', `type=bind,source=${resolve(__dirname, '../../../integration/RuntimeChecks/bin/Release/net11.0')},target=/checks,readonly`,
    '--mount', `type=volume,source=${instance.volume},target=/data`,
    image, '/checks/RuntimeChecks.dll', 'retention-fixture', '/data/monkey.db', account.id,
  )).toBe('retention_fixture_ready');
  docker('start', instance.container);
  await waitReady(containerOrigin(instance.container));
  await expect.poll(async () => (await (await request.get(`${path}?source=allowance`)).json()).totalCount).toBe(0);

  const conflict = await request.get(`${path}?source=allowance&cursor=${encodeURIComponent(first.nextCursor)}`);
  expect(conflict.status()).toBe(409);
  expect(await conflict.json()).toEqual({ code: 'history_retention_changed' });
  const statuses: number[] = [];
  page.on('response', (response) => {
    if (response.request().method() === 'GET' && new URL(response.url()).pathname === path) {
      statuses.push(response.status());
    }
  });
  await page.locator('#account-details-history-next').click();
  await expect(page.locator('#account-details-history-empty')).toBeVisible();
  await expect(page.locator('#account-details-allowance-filter')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#account-details-history-page')).toHaveCount(0);
  expect(statuses).toEqual([409, 200]);
});
