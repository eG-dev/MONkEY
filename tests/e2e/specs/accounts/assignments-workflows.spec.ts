import { test, expect, bootstrapManager, createUser, csrfWrite, login, signIn } from '../../fixtures';
import { createMember } from '../../helpers/accounts';
import { withWriteFailure } from '../../helpers/runtime-checks';

test.use({ ignoreHTTPSErrors: true });

test('account details hide the Members tab when no Members exist @desktop', async ({ page, request, instance }) => {
  const manager = bootstrapManager(instance);
  await login(request, manager);
  const account = await (await csrfWrite(request, 'POST', '/api/accounts', { name: 'Solo account' })).json();

  await signIn(page, manager, `/accounts/${account.id}`);
  await expect(page.locator('#account-details-title')).toHaveText('Solo account');
  await expect(page.locator('#account-details-members-loading')).not.toBeVisible();
  await expect(page.locator('#account-details-tab-members')).toHaveCount(0);
});

test('managers retry a failed assignment and members gain read access @desktop', async ({ page, request, browser, instance }) => {
  const manager = bootstrapManager(instance);
  await login(request, manager);
  const account = await (await csrfWrite(request, 'POST', '/api/accounts', { name: 'Family account' })).json();
  const member = await createMember(request);
  await login(request, manager);
  const disabled = await createUser(request, 'reader-disabled', 'Reader', 'Member');
  expect(
    (
      await csrfWrite(request, 'PUT', `/api/users/${disabled.profile.id}`, {
        displayName: 'Reader',
        role: 'Member',
        isActive: false,
      })
    ).status(),
  ).toBe(204);

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await signIn(page, manager, `/accounts/${account.id}`);
  await page.locator('#account-details-tab-members').click();
  await expect(page.locator('#account-details-members-info')).toContainText('Members cannot make changes');

  const inactiveRow = page.locator('[data-testid="account-detail-member"][data-username="reader-disabled"]');
  const inactiveSwitch = inactiveRow.getByTestId('account-detail-member-switch');
  await expect(inactiveRow).toContainText('Reader (reader-disabled)');
  await expect(inactiveRow).toContainText('Inactive');
  await expect(inactiveSwitch).toHaveAttribute('aria-checked', 'false');

  await withWriteFailure(instance, 'assignment', async () => {
    await inactiveSwitch.click();
    await expect(page.locator('#account-details-members-save-error')).toHaveRole('alert');
    await expect(inactiveSwitch).toBeDisabled();
  });

  await page.locator('#account-details-members-reload').click();
  await expect(inactiveSwitch).toBeEnabled();
  await expect(inactiveSwitch).not.toBeChecked();
  await inactiveSwitch.click();
  await expect(inactiveSwitch).toHaveAttribute('aria-checked', 'true');
  await inactiveSwitch.click();
  await expect(inactiveSwitch).toHaveAttribute('aria-checked', 'false');

  const activeSwitch = page
    .locator('[data-testid="account-detail-member"][data-username="reader"]')
    .getByTestId('account-detail-member-switch');
  await activeSwitch.click();
  await expect(activeSwitch).toHaveAttribute('aria-checked', 'true');

  const memberContext = await browser.newContext({
    ...test.info().project.use,
    baseURL: instance.origin,
    ignoreHTTPSErrors: true,
  });

  try {
    const memberPage = await memberContext.newPage();
    memberPage.on('pageerror', (error) => errors.push(error.message));
    await signIn(memberPage, member, `/accounts/${account.id}`);
    await expect(memberPage.locator('#account-details-no-opening')).toBeVisible();
    await expect(memberPage.locator('#account-details-tab-members')).toHaveCount(0);
    expect((await memberPage.request.get('/api/users')).status()).toBe(403);
  } finally {
    await memberContext.close();
  }

  expect(errors).toEqual([]);
});

test('role changes invalidate an open assignment form @desktop', async ({ page, request, instance }) => {
  const manager = bootstrapManager(instance);
  await login(request, manager);
  const account = await (await csrfWrite(request, 'POST', '/api/accounts', { name: 'Assignment recovery' })).json();
  const member = await createUser(request, 'reader-role-change', 'Role change', 'Member');
  await login(request, manager);

  await signIn(page, manager, `/accounts/${account.id}`);
  await page.locator('#account-details-tab-members').click();

  const memberSwitch = page
    .locator('[data-testid="account-detail-member"][data-username="reader-role-change"]')
    .getByTestId('account-detail-member-switch');
  await expect(memberSwitch).toBeVisible();

  expect(
    (
      await csrfWrite(request, 'PUT', `/api/users/${member.profile.id}`, {
        displayName: 'Role change',
        role: 'Manager',
        isActive: true,
      })
    ).status(),
  ).toBe(204);
  await memberSwitch.click();
  await expect(page.locator('#account-details-members-save-error')).toContainText('Accounts can only be assigned to Members.');
  await expect(memberSwitch).toHaveAttribute('aria-checked', 'false');
  await page.locator('#account-details-members-reload').click();
  await expect(page.locator('#account-details-tab-members')).toHaveCount(0);
});
