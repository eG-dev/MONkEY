import { test, expect, bootstrapManager, credentials, operator, signIn, submitLogin } from '../../fixtures';
import { createAccount } from '../../helpers/ledger';
import { expectFeedbackAligned } from '../../helpers/feedback';

test.use({ ignoreHTTPSErrors: true });

test('manager browser login, theme preference, and logout survive SSR', async ({ page, instance }) => {
  const manager = bootstrapManager(instance);
  const errors: string[] = [];
  const lightPanelColor = 'rgb(239, 239, 239)';

  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#login-submit')).toBeEnabled();
  await page.locator('#login-username').fill(manager.username);
  await page.locator('#login-password').fill('A'.repeat(33));
  await page.locator('#login-submit').click();

  await expect(page.locator('#login-password-error')).toHaveText('Use no more than 32 characters.');
  await expect(page.locator('#login-password')).toHaveValue('A'.repeat(33));
  await expect(page.locator('#login-password')).toBeFocused();

  await signIn(page, manager);

  await expect(page.locator('#overview-title')).toHaveText('Overview');
  await expect(page.locator('#shell-user-toggle')).toHaveAccessibleName(`${manager.username}, Manager`);

  await createAccount(page.request, 'Tonal account');
  await page.reload();

  const card = page.getByTestId('account-card');

  await expect(card).toHaveAccessibleName('Open Tonal account');
  await expect(card).toHaveCSS('border-top-width', '0px');
  await expect.poll(() => card.evaluate((element) => getComputedStyle(element, '::before').backgroundColor)).toBe(lightPanelColor);
  await card.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');

  await expect(card).toBeFocused();
  expect(await card.evaluate((element) => element.matches(':focus-visible'))).toBe(true);
  expect(await card.evaluate((element) => parseFloat(getComputedStyle(element).outlineWidth))).toBeGreaterThan(0);

  await page.locator('#shell-user-toggle').click();

  await expect(page.locator('#shell-user-menu')).toHaveRole('menu');
  await expect(page.locator('#shell-user-menu-profile')).toHaveRole('menuitem');
  await expect(page.locator('#shell-user-menu-profile')).toHaveAccessibleName('Profile');

  await page.locator('#shell-user-menu-profile').click();

  await expect(page.locator('#administration-title')).toHaveText('Administration');
  await expect(page.locator('.profile-identity-title .badge')).toHaveText('Manager');
  await expect(page.locator('#profile-theme-light')).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Light' })).toBeVisible();

  const passwordButton = page.locator('#profile-change-password');

  for (const name of ['Language', 'Appearance', 'Password']) {
    const pane = page.getByRole('region', { name, exact: true });

    await expect(pane).toHaveCSS('border-top-width', '0px');
    await expect(pane).toHaveCSS('background-color', lightPanelColor);
  }

  await expect(passwordButton).toHaveCSS('background-color', 'rgb(235, 235, 235)');
  await passwordButton.click();

  await expect(page.locator('#profile-password-dialog')).toHaveCSS('border-top-width', '0px');
  expect(
    await page.locator('#profile-current-password').evaluate((element) => parseFloat(getComputedStyle(element).borderTopWidth)),
  ).toBeGreaterThan(0);

  await page.locator('#profile-password-dialog-close').click();

  const themeSaved = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/auth/theme' && response.request().method() === 'PUT',
  );

  await page.getByRole('radio', { name: 'Dark' }).check({ force: true });

  expect((await themeSaved).status()).toBe(204);
  await expect(page.locator('html')).toHaveAttribute('tuiTheme', 'dark');

  await page.reload();

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('tuiTheme', 'dark');
  await expect(page.locator('#profile-theme-dark')).toBeChecked();
  await expect(page.getByRole('region', { name: 'Appearance' })).toHaveCSS('background-color', 'rgb(37, 37, 37)');
  await expect(passwordButton).toHaveCSS('background-color', 'rgb(51, 51, 51)');

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.screenshot({ path: test.info().outputPath('authenticated.png'), fullPage: true });

  await page.locator('#shell-user-toggle').click();

  await expect(page.locator('#shell-user-menu-logout')).toHaveAccessibleName('Sign out');

  await page.locator('#shell-user-menu-logout').click();

  await expect(page.locator('#login-submit')).toHaveText('Sign in');

  expect(errors).toEqual([]);
});

test('manager browser creates a user and temporary password requires change', async ({ page, browser, instance }) => {
  const manager = bootstrapManager(instance);
  const permanent = credentials('member');

  await signIn(page, manager);

  await expect(page.locator('#overview-title')).toHaveText('Overview');

  await page.goto('/administration/users');

  await expect(page.locator('#administration-tab-users')).toHaveText('Users');
  await expect(page.locator('#administration-tab-users')).toHaveAttribute('aria-current', 'page');

  await page.locator('#users-create').click();

  const createDialog = page.locator('#users-create-dialog');

  await expect(createDialog).toHaveAccessibleName('Create user');
  await expect(page.locator('#users-create-username')).toHaveAccessibleName('Username');
  await expect(page.locator('#users-create-display-name')).toHaveAccessibleName('Display name');

  await page.locator('#users-create-username').fill('member');
  await page.locator('#users-create-display-name').fill('Member display');
  await page.locator('#users-create-submit').click();

  const passwordDialog = page.locator('#users-password-dialog');
  const temporaryPassword = page.locator('#users-temporary-password');

  await expect(passwordDialog).toHaveAccessibleName('Temporary password');
  await expect(temporaryPassword).toHaveText(/^[A-Za-z2-9]{4}(-[A-Za-z2-9]{4}){3}$/);

  const created = (await temporaryPassword.textContent())!;

  await page.locator('#users-password-done').click();

  const memberRow = page.locator('[data-testid="user-row"][data-username="member"]');

  await expect(passwordDialog).not.toBeVisible();
  await expect(memberRow).toContainText('Must change password');
  await memberRow.locator('.user-actions-trigger').click();
  await expect(memberRow.getByTestId('user-row-edit')).toHaveAccessibleName('Edit member');

  await memberRow.getByTestId('user-row-edit').click();

  const editDialog = page.locator('#users-edit-dialog');

  await expect(editDialog).toHaveAccessibleName('Edit member');
  await expect(page.locator('#users-edit-active')).toHaveAccessibleName('Active');

  await page.locator('#users-edit-active').click();
  await page.locator('#users-edit-save').click();

  await expect(memberRow).toContainText('Inactive');

  await memberRow.locator('.user-actions-trigger').click();
  await memberRow.getByTestId('user-row-edit').click();
  await page.locator('#users-edit-active').click();
  await page.locator('#users-edit-save').click();

  await expect(memberRow).not.toContainText('Inactive');
  await memberRow.locator('.user-actions-trigger').click();
  await expect(memberRow.getByTestId('user-row-reset')).toHaveAccessibleName('Reset password for member');

  await memberRow.getByTestId('user-row-reset').click();

  await expect(page.locator('#users-reset-dialog')).toHaveAccessibleName('Reset password for member');
  await expect(page.locator('#users-reset-submit')).toHaveText('Reset password');

  const resetResponse = page.waitForResponse((response) => /\/api\/users\/[\w-]+\/password$/.test(new URL(response.url()).pathname));

  await page.locator('#users-reset-submit').click();

  expect((await resetResponse).status()).toBe(200);
  await expect(temporaryPassword).not.toHaveText(created);

  const temporary = { username: 'member', password: (await temporaryPassword.textContent())! };

  await page.locator('#users-password-done').click();

  const context = await browser.newContext({ ...test.info().project.use, baseURL: instance.origin, ignoreHTTPSErrors: true });

  try {
    const memberPage = await context.newPage();

    await submitLogin(memberPage, { username: 'member', password: created });

    await expect(memberPage.locator('#login-error')).toHaveRole('alert');
    await expect(memberPage.locator('#login-error')).toHaveText('Username or password is incorrect.');
    await expectFeedbackAligned(memberPage.locator('#login-error'));
    await memberPage.screenshot({ path: test.info().outputPath('login-feedback.png') });

    await signIn(memberPage, temporary);

    await expect(memberPage.locator('#login-title')).toHaveText('Choose a new password');
    await expect(memberPage.locator('#login-current-password')).toHaveAccessibleName('Current password');
    await expect(memberPage.locator('#login-new-password')).toHaveAccessibleName('New password');
    await expect(memberPage.locator('#login-confirm-password')).toHaveAccessibleName('Confirm new password');
    await expect(memberPage.locator('#login-confirm-password')).toHaveAttribute('autocomplete', 'new-password');
    await expect(memberPage.locator('#login-confirm-password')).toHaveAttribute('required', '');
    await expect(memberPage.locator('#login-change-password-submit')).toBeEnabled();

    let passwordWrites = 0;

    memberPage.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/auth/password' && request.method() === 'POST') {
        passwordWrites++;
      }
    });

    await memberPage.locator('#login-current-password').fill(temporary.password);
    await memberPage.locator('#login-new-password').fill(permanent.password);
    await memberPage.locator('#login-change-password-submit').click();

    await expect(memberPage.locator('#login-confirm-password-error')).toHaveText('Confirm your new password.');
    await expect(memberPage.locator('#login-confirm-password')).toHaveAttribute('aria-invalid', 'true');
    await expect(memberPage.locator('#login-confirm-password')).toHaveAttribute('aria-describedby', 'login-confirm-password-error');
    await expect(memberPage.locator('#login-confirm-password')).toBeFocused();
    await memberPage.locator('#login-confirm-password').fill(`${permanent.password} `);
    await memberPage.locator('#login-confirm-password').press('Enter');

    await expect(memberPage.locator('#login-confirm-password-error')).toHaveText('The passwords do not match.');
    await expect(memberPage.locator('#login-confirm-password')).toBeFocused();
    await expect(memberPage.locator('#login-current-password')).toHaveValue(temporary.password);
    await expect(memberPage.locator('#login-new-password')).toHaveValue(permanent.password);
    await expect(memberPage.locator('#login-confirm-password')).toHaveValue(`${permanent.password} `);
    expect(passwordWrites).toBe(0);

    await memberPage.locator('#login-language-de').click();

    await expect(memberPage.locator('html')).toHaveAttribute('lang', 'de');
    await expect(memberPage.locator('#login-language-de')).toHaveAttribute('aria-pressed', 'true');
    await expect(memberPage.locator('#login-confirm-password-error')).toHaveText('Die Passwörter stimmen nicht überein.');
    await expect(memberPage.locator('#login-current-password')).toHaveValue(temporary.password);
    await expect(memberPage.locator('#login-new-password')).toHaveValue(permanent.password);
    await expect(memberPage.locator('#login-confirm-password')).toHaveValue(`${permanent.password} `);
    expect(passwordWrites).toBe(0);

    await memberPage.locator('#login-language-en').click();

    await expect(memberPage.locator('html')).toHaveAttribute('lang', 'en');
    await expect(memberPage.locator('#login-confirm-password-error')).toHaveText('The passwords do not match.');
    await expect(memberPage.locator('#login-current-password')).toHaveValue(temporary.password);
    await expect(memberPage.locator('#login-new-password')).toHaveValue(permanent.password);
    await expect(memberPage.locator('#login-confirm-password')).toHaveValue(`${permanent.password} `);

    await memberPage.locator('#login-current-password').fill('Incorrect-current-Aa1');
    await memberPage.locator('#login-confirm-password').fill(permanent.password);

    const failed = memberPage.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/auth/password' && response.request().method() === 'POST',
    );

    await memberPage.locator('#login-confirm-password').press('Enter');

    expect((await failed).status()).toBe(400);
    await expect(memberPage.locator('#login-error')).toContainText('Check the current password.');
    await expect(memberPage.locator('#login-current-password')).toHaveValue('Incorrect-current-Aa1');
    await expect(memberPage.locator('#login-new-password')).toHaveValue(permanent.password);
    await expect(memberPage.locator('#login-confirm-password')).toHaveValue(permanent.password);
    await expect(memberPage.locator('#login-confirm-password')).not.toHaveAttribute('aria-invalid', 'true');
    await memberPage.locator('#login-current-password').fill(temporary.password);
    await memberPage.locator('#login-confirm-password').press('Enter');

    await expect(memberPage.locator('#login-notice')).toHaveText('Password changed. Sign in again.');
    expect(passwordWrites).toBe(2);

    await signIn(memberPage, { username: 'member', password: permanent.password });

    await expect(memberPage.locator('#overview-title')).toHaveText('Overview');

    await memberPage.goto('/administration/users');

    await expect(memberPage.locator('#users-managers-only')).toHaveText('Only managers can manage users.');
    await expect(memberPage.locator('#users-create')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('recovered manager can switch language without losing the password-change form @desktop', async ({ page, instance }) => {
  const manager = bootstrapManager(instance);
  const temporary = credentials(manager.username);
  const permanent = credentials(manager.username);

  expect(operator(instance, 'recover-manager', temporary).status).toBe(0);
  await signIn(page, temporary);
  await expect(page.locator('#login-change-password-submit')).toBeEnabled();
  await page.locator('#login-current-password').fill(temporary.password);
  await page.locator('#login-new-password').fill(permanent.password);
  await page.locator('#login-confirm-password').fill(permanent.password);
  await page.locator('#login-language-de').click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('#login-current-password')).toHaveValue(temporary.password);
  await expect(page.locator('#login-new-password')).toHaveValue(permanent.password);
  await expect(page.locator('#login-confirm-password')).toHaveValue(permanent.password);
  await page.locator('#login-language-en').click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#login-confirm-password')).toHaveValue(permanent.password);
  await page.locator('#login-confirm-password').press('Enter');

  await expect(page.locator('#login-notice')).toHaveText('Password changed. Sign in again.');
  await signIn(page, permanent);
  await expect(page.locator('#shell-user-toggle')).toHaveAccessibleName(`${manager.username}, Manager`);
});
