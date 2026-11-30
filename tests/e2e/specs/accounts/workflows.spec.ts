import { test, expect, bootstrapManager, createUser, csrfWrite, login, signIn } from '../../fixtures';
import { createMember } from '../../helpers/accounts';

test.use({ ignoreHTTPSErrors: true });

test('manager creates the first account directly from the overview', async ({ page, request, browser, instance }) => {
  const manager = bootstrapManager(instance);
  const errors: string[] = [];

  page.on('pageerror', (error) => errors.push(error.message));

  await login(request, manager);
  const member = await createMember(request);
  await login(request, manager);
  await signIn(page, manager);

  const create = page.locator('#overview-create-first');
  const dialog = page.locator('#overview-create-dialog');
  const name = page.locator('#overview-create-name');

  await expect(create).toHaveText('Create the first account');
  await expect(create).toBeEnabled();
  await create.focus();
  await create.press('Enter');

  await expect(dialog).toHaveAccessibleName('Create account');
  await expect(name).toHaveAccessibleName('Account name');
  await expect(name).toBeFocused();
  await page.locator('#overview-create-cancel').click();
  await expect(create).toBeFocused();

  await create.click();
  await name.fill('   ');
  await page.locator('#overview-create-submit').click();
  await expect(page.locator('#overview-create-error')).toHaveRole('alert');

  await name.fill('Already taken');
  const existing = await csrfWrite(request, 'POST', '/api/accounts', { name: 'Already taken' });
  expect(existing.status()).toBe(201);
  await page.locator('#overview-create-submit').click();

  await expect(page.locator('#overview-create-error')).toHaveText('An account with this name already exists.');
  await expect(name).toHaveValue('Already taken');

  await name.fill('  First account  ');
  await page.locator('#overview-create-submit').click();

  await expect(page).toHaveURL(/\/accounts\/[\w-]+$/);
  await expect(page.locator('#account-details-title')).toHaveText('First account');
  await page.reload();
  await expect(page.locator('#account-details-title')).toHaveText('First account');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const context = await browser.newContext({ ...test.info().project.use, baseURL: instance.origin, ignoreHTTPSErrors: true });

  try {
    const memberPage = await context.newPage();

    memberPage.on('pageerror', (error) => errors.push(error.message));
    await signIn(memberPage, member);
    await expect(memberPage.locator('#overview-empty')).toBeVisible();
    await expect(memberPage.locator('#overview-create-first')).toHaveCount(0);
    await expect(memberPage.locator('#overview-create-dialog')).toHaveCount(0);
  } finally {
    await context.close();
  }

  expect(errors).toEqual([]);
});

test('manager account creation/editing and member read-only workflow', async ({ page, request, browser, instance }) => {
  const manager = bootstrapManager(instance);
  const labels = {
    username: 'Username',
    password: 'Password',
    login: 'Sign in',
    title: 'Accounts',
    empty: 'No accounts yet',
    missing: 'This account does not exist.',
    refresh: 'Try again',
    create: 'Create account',
    name: 'Account name',
    edit: 'Edit account',
    editNamed: (name: string) => `Edit ${name}`,
    open: (name: string) => `Open ${name}`,
    save: 'Save',
    saved: (name: string) => `${name} saved`,
    managersOnly: 'Only managers can manage accounts.',
    noOpening: 'This account has no opening balance yet. A manager must post it first.',
    duplicate: 'An account with this name already exists.',
  };
  const errors: string[] = [];

  page.on('pageerror', (error) => errors.push(error.message));

  await login(request, manager);

  const member = await createMember(request);

  await page.goto('/accounts');

  await expect(page.locator('#login-username')).toHaveAccessibleName(labels.username);
  await expect(page.locator('#login-password')).toHaveAccessibleName(labels.password);
  await expect(page.locator('#login-submit')).toHaveText(labels.login);

  await signIn(page, manager, '/accounts');

  await expect(page.locator('#accounts-title')).toHaveText(labels.title);
  await expect(page.locator('#accounts-empty')).toHaveText(labels.empty);
  await expect(page.locator('#accounts-create')).toHaveText(labels.create);

  await page.locator('#accounts-create').click();

  const createDialog = page.locator('#accounts-create-dialog');
  const createName = page.locator('#accounts-create-name');

  await expect(createDialog).toHaveAccessibleName(labels.create);
  await expect(createName).toHaveAccessibleName(labels.name);
  await expect(createName).toHaveAttribute('maxlength', '40');

  await createName.fill('  Ida  ');
  await page.locator('#accounts-create-submit').click();

  await expect(page).toHaveURL(/\/accounts\/[\w-]+$/);
  await expect(page.locator('#account-details-title')).toHaveText('Ida');
  await expect(page.locator('#account-details-rename')).toHaveAccessibleName(labels.editNamed('Ida'));

  await page.locator('#account-details-rename').click();

  await expect(page.locator('#account-details-rename-dialog')).toHaveAccessibleName(labels.editNamed('Ida'));
  await expect(page.locator('#account-details-rename-save')).toHaveText(labels.save);

  await page.locator('#account-details-rename-name').fill('N'.repeat(40));
  await page.locator('#account-details-rename-save').click();

  await expect(page.locator('#account-details-title')).toHaveText('N'.repeat(40));

  await page.reload();

  await expect(page.locator('#account-details-title')).toHaveText('N'.repeat(40));

  await page.goto('/accounts');

  await expect(page.getByTestId('account-row')).toHaveCount(1);
  await expect(page.getByTestId('account-row-link')).toHaveAccessibleName(`Open ${'N'.repeat(40)}`);
  await expect(page.getByTestId('account-row-link')).toBeVisible();
  await expect(page.getByTestId('account-row')).toContainText('Set the opening balance to initialize this account first.');

  await page.reload();

  await expect(page.getByTestId('account-row-link')).toBeVisible();
  await expect(page.getByTestId('account-row-link')).toHaveCSS('text-decoration-line', 'none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  if (test.info().project.name === 'desktop') {
    const originalViewport = page.viewportSize();
    const row = page.getByTestId('account-row');

    await expect(row.locator('td.members')).toBeVisible();

    for (const width of [600, 899, 900, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });

      await expect
        .poll(async () => {
          return row.evaluate((element) => {
            const cells = element.querySelectorAll('td');
            const account = cells[0].getBoundingClientRect();
            const members = cells[1].getBoundingClientRect();
            const actions = cells[2].getBoundingClientRect();

            return {
              accountBeforeMembers: Math.abs(account.right - members.left) < 1,
              membersBeforeActions: Math.abs(members.right - actions.left) < 1,
              noOverflow: document.documentElement.scrollWidth <= innerWidth,
            };
          });
        })
        .toEqual({ accountBeforeMembers: true, membersBeforeActions: true, noOverflow: true });
    }

    await page.setViewportSize(originalViewport!);
  }

  if (test.info().project.name === 'mobile') {
    const originalViewport = page.viewportSize();

    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 800 });

      const row = page.getByTestId('account-row');
      const accountLink = row.getByTestId('account-row-link');

      await expect(row.locator('td.members')).toBeVisible();
      await expect(row.getByTestId('account-row-open')).toBeHidden();
      await expect(row.locator('.account .avatar')).toBeVisible();

      const layout = await row.evaluate((element) => {
        const link = element.querySelector('.row-cell-link')!.getBoundingClientRect();
        const account = element.querySelector('td.account')!.getBoundingClientRect();
        const title = element.querySelector('.row-cell-title')!.getBoundingClientRect();
        const meta = element.querySelector('.row-cell-meta')!.getBoundingClientRect();
        const members = element.querySelector('td.members')!.getBoundingClientRect();

        return {
          targetHeight: link.height,
          metaBelowTitle: meta.top >= title.bottom,
          membersOnRight: Math.abs(account.right - members.left) < 1,
          noOverflow: document.documentElement.scrollWidth <= innerWidth,
        };
      });

      expect(layout.targetHeight).toBeGreaterThanOrEqual(44);
      expect(layout.metaBelowTitle).toBe(true);
      expect(layout.membersOnRight).toBe(true);
      expect(layout.noOverflow).toBe(true);

      await page.screenshot({ path: test.info().outputPath(`accounts-${width}.png`), fullPage: true });
    }

    await page.setViewportSize(originalViewport!);
  }

  await page.screenshot({ path: test.info().outputPath('accounts.png'), fullPage: true });

  const accountLink = page.getByTestId('account-row-link');

  await accountLink.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');

  await expect(accountLink).toBeFocused();
  await expect(accountLink).toHaveCSS('outline-style', 'solid');

  await accountLink.press('Enter');

  await expect(page.locator('#account-details-title')).toHaveText('N'.repeat(40));

  await page.goto('/accounts');
  await expect(page.locator('#accounts-create')).toBeEnabled();

  await page.locator('#accounts-create').click();
  await createName.fill('n'.repeat(40));
  await page.locator('#accounts-create-submit').click();

  await expect(page.locator('#accounts-create-error')).toHaveRole('alert');
  await expect(page.locator('#accounts-create-error')).toHaveText(labels.duplicate);

  const usersBeforeMember = await (await page.request.get('/api/users')).json();
  const memberBeforeLogin = usersBeforeMember.find((entry: { user: { username: string } }) => entry.user.username === member.username);
  const accountsBeforeMember = await (await page.request.get('/api/accounts')).json();
  expect((await csrfWrite(page.request, 'PUT', `/api/users/${memberBeforeLogin.user.id}/account-assignments`, {
    accountIds: accountsBeforeMember.map((account: { id: string }) => account.id),
  })).status()).toBe(200);

  const context = await browser.newContext({ ...test.info().project.use, baseURL: instance.origin, ignoreHTTPSErrors: true });

  try {
    const memberPage = await context.newPage();

    memberPage.on('pageerror', (error) => errors.push(error.message));
    await signIn(memberPage, member, '/accounts');

    await expect(memberPage.locator('#accounts-managers-only')).toContainText(labels.managersOnly);
    await expect(memberPage.locator('#accounts-create')).toHaveCount(0);

    await memberPage.goto('/');

    const card = memberPage.getByTestId('account-card');

    await expect(card).toHaveCount(1);
    await expect(card).toHaveAccessibleName(labels.open('N'.repeat(40)));

    await card.focus();
    await card.press('Enter');

    await expect(memberPage.locator('#account-details-title')).toHaveText('N'.repeat(40));
    await expect(memberPage.locator('#account-details-no-opening')).toHaveText(labels.noOpening);
    await expect(memberPage.getByRole('textbox')).toHaveCount(0);
    expect(await memberPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await memberPage.screenshot({ path: test.info().outputPath('member-account.png'), fullPage: true });

    await memberPage.goto('/accounts/missing');

    await expect(memberPage.locator('#account-details-error')).toHaveRole('alert');
    await expect(memberPage.locator('#account-details-error')).toContainText(labels.missing);

    await login(request, manager);

    const users = await (await request.get('/api/users')).json();
    const reader = users.find((entry: { user: { username: string } }) => entry.user.username === member.username);
    const disabled = await csrfWrite(request, 'PUT', `/api/users/${reader.user.id}`, {
      displayName: 'Reader',
      role: 'Member',
      isActive: false,
    });

    expect(disabled.status()).toBe(204);

    await expect(memberPage.locator('#account-details-retry')).toHaveText(labels.refresh);

    await memberPage.locator('#account-details-retry').click();

    await expect(memberPage.locator('#login-submit')).toHaveText(labels.login);
    await expect(memberPage.locator('#shell-main')).toHaveCount(0);
    await expect(memberPage.locator('main')).not.toContainText('N'.repeat(40));
  } finally {
    await context.close();
  }

  expect(errors).toEqual([]);
});

test('managers can filter account rows by assigned Member', async ({ page, request, instance }) => {
  const manager = bootstrapManager(instance);
  await login(request, manager);

  const assigned = await (await csrfWrite(request, 'POST', '/api/accounts', { name: 'Assigned account' })).json();
  await csrfWrite(request, 'POST', '/api/accounts', { name: 'Unassigned account' });
  const member = await createUser(request, 'filter-member', 'Filter member', 'Member');

  expect(
    (
      await csrfWrite(request, 'PUT', `/api/users/${member.profile.id}/account-assignments`, {
        accountIds: [assigned.id],
      })
    ).status(),
  ).toBe(200);

  await signIn(page, manager, '/accounts');

  const filter = page.locator('#accounts-member-filter');
  await expect(page.getByTestId('account-row')).toHaveCount(2);
  await expect(filter.locator('option')).toHaveCount(2);
  await filter.selectOption(member.profile.id);

  await expect(page.getByTestId('account-row')).toHaveCount(1);
  await expect(page.getByTestId('account-row')).toContainText('Assigned account');
  await expect(page.getByTestId('account-row')).not.toContainText('Unassigned account');
  await expect(page.getByTestId('account-row').locator('td.members')).toContainText('Filter member');

  await filter.selectOption('');
  await expect(page.getByTestId('account-row')).toHaveCount(2);
});
