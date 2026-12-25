import { request as apiRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';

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
  startContainer,
  waitReady,
} from '../../fixtures';
import { runtimeChecks } from '../../helpers/runtime-checks';
import { createAccount } from '../../helpers/ledger';
import { createMember } from '../../helpers/accounts';

test.use({ ignoreHTTPSErrors: true });

test('real SQLite ledger migration, exact arithmetic, constraints and complete rollback hold @api', async () => {
  const output = docker(...runtimeChecks(), 'ledger-persistence');

  expect(output).toBe('ledger_persistence_passed');
});

test('maximum exact balances, current actor names and private SSR survive restart @api', async ({ request, instance }) => {
  const manager = bootstrapManager(instance);
  const profile = await login(request, manager);
  const account = await createAccount(request, 'Exact private ledger');
  const payload = {
    amount: '92233720368547758.07',
    idempotencyKey: randomUUID(),
    comment: 'Private opening comment',
  };
  const posted = await csrfWrite(request, 'POST', `/api/accounts/${account.id}/opening`, payload);
  const entry = await posted.json();

  expect(posted.status()).toBe(200);
  expect(entry.amount).toBe(payload.amount);
  expect(entry.actorId).toBe(profile.id);
  expect(entry.actorDisplayName).toBe(profile.displayName);

  expect(
    (
      await csrfWrite(request, 'PUT', `/api/users/${profile.id}`, {
        displayName: 'Renamed Manager',
        role: 'Manager',
        isActive: true,
      })
    ).status(),
  ).toBe(204);

  await login(request, manager);

  const replay = await csrfWrite(request, 'POST', `/api/accounts/${account.id}/opening`, payload);
  const resolvedEntry = { ...entry, actorDisplayName: 'Renamed Manager' };

  expect(await replay.json()).toEqual(resolvedEntry);
  expect((await (await request.get(`/api/accounts/${account.id}`)).json()).openingEntry).toEqual(resolvedEntry);
  expect((await (await request.get('/api/accounts')).json()).find((item: { id: string }) => item.id === account.id).openingEntry).toEqual(
    resolvedEntry,
  );
  expect((await (await request.get(`/api/accounts/${account.id}/transactions`)).json()).entries).toEqual([resolvedEntry]);

  const updated = await csrfWrite(request, 'PUT', `/api/accounts/${account.id}`, { name: 'Exact private ledger renamed' });

  expect(updated.status()).toBe(200);
  expect((await updated.json()).openingEntry).toEqual(resolvedEntry);

  await createMember(request, [account.id]);

  expect((await (await request.get(`/api/accounts/${account.id}`)).json()).openingEntry).toEqual(resolvedEntry);
  expect((await (await request.get('/api/accounts')).json()).find((item: { id: string }) => item.id === account.id).openingEntry).toEqual(
    resolvedEntry,
  );
  expect((await (await request.get(`/api/accounts/${account.id}/transactions`)).json()).entries).toEqual([resolvedEntry]);

  await login(request, manager);

  const { account: secondManager } = await createUser(request, 'othermanager', 'Other Manager', 'Manager');

  await login(request, secondManager);

  const permanent = credentials(secondManager.username);

  expect(
    (
      await csrfWrite(request, 'POST', '/api/auth/password', {
        currentPassword: secondManager.password,
        newPassword: permanent.password,
      })
    ).status(),
  ).toBe(204);

  await login(request, permanent);

  const actorConflict = await csrfWrite(request, 'POST', `/api/accounts/${account.id}/opening`, payload);

  expect(actorConflict.status()).toBe(409);
  expect(await actorConflict.json()).toEqual({ code: 'idempotency_conflict' });

  await login(request, manager);

  const anonymous = await apiRequest.newContext({
    baseURL: instance.origin,
    ignoreHTTPSErrors: true,
  });

  try {
    const [privatePage, publicPage] = await Promise.all([request.get(`/accounts/${account.id}`), anonymous.get(`/accounts/${account.id}`)]);

    expect(privatePage.headers()['cache-control']).toContain('no-store');
    const privateHtml = await privatePage.text();
    const publicHtml = await publicPage.text();
    const formattedBalance = '92,233,720,368,547,758.07';

    expect(privateHtml).toContain('Exact private ledger');
    expect(privateHtml).toContain(formattedBalance);
    expect(privateHtml).toContain('Renamed Manager');
    expect(publicHtml).not.toContain('Exact private ledger');
    expect(publicHtml).not.toContain(formattedBalance);
    expect(publicHtml).not.toContain(payload.amount);
    expect(publicHtml).not.toContain(payload.comment);
  } finally {
    await anonymous.dispose();
  }

  docker('restart', instance.container);
  await waitReady(containerOrigin(instance.container));

  const persisted = await (await request.get(`/api/accounts/${account.id}`)).json();

  expect(persisted.balance).toBe(payload.amount);
  expect(persisted.openingEntry).toEqual(resolvedEntry);

  docker('rm', '--force', instance.container);
  await waitReady(startContainer(instance.container, instance.volume, 'USD'));

  const relabeled = await (await request.get(`/api/accounts/${account.id}`)).json();

  expect(relabeled.balance).toBe(payload.amount);
  expect(relabeled.currency).toBe('USD');
  expect(relabeled.openingEntry).toEqual({ ...resolvedEntry, currency: 'USD' });

  const replayed = await csrfWrite(request, 'POST', `/api/accounts/${account.id}/opening`, payload);

  expect(replayed.status()).toBe(200);
  expect(await replayed.json()).toEqual({ ...resolvedEntry, currency: 'USD' });
});
