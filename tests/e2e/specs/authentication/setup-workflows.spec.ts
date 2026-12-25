import { test, expect, credentials, csrfWrite, login } from '../../fixtures';

test.use({ ignoreHTTPSErrors: true });

test('first visitor creates a Manager without a session and can sign in', async ({ page }) => {
  const account = credentials('first-manager');
  const errors: string[] = [];

  page.on('pageerror', (error) => errors.push(error.message));
  const response = await page.goto('/');
  const html = await response!.text();

  expect(html).toContain('Create the first Manager');
  expect(html).not.toContain(account.password);
  expect(response!.headers()['cache-control']).toContain('no-store');
  await expect(page.locator('#setup-submit')).toBeEnabled();
  await page.locator('#setup-submit').click();
  await expect(page.locator('#setup-username-error')).toBeVisible();
  await expect(page.locator('#setup-username')).toBeFocused();

  await page.locator('#setup-username').fill(account.username);
  await page.locator('#setup-display-name').fill('First Manager');
  await page.locator('#setup-password').fill(account.password);
  await page.locator('#setup-confirmation').fill('Different-Aa1');
  await page.locator('#setup-submit').click();
  await expect(page.locator('#setup-confirmation-error')).toBeVisible();

  await page.locator('#login-language-de').click();
  await expect(page.locator('#login-title')).toHaveText('Ersten Manager erstellen');
  await expect(page.locator('#setup-password')).toHaveValue(account.password);
  await expect(page.locator('#setup-confirmation')).toHaveValue('Different-Aa1');
  await page.locator('#login-language-en').click();
  await page.locator('#setup-confirmation').fill(account.password);
  await page.locator('#setup-submit').click();

  await expect(page.locator('#login-notice')).toHaveText('Manager created. Please sign in.');
  await expect(page.locator('#login-username')).toHaveValue(account.username);
  expect((await page.request.get('/api/auth/me')).status()).toBe(401);
  await page.locator('#login-password').fill(account.password);
  await page.locator('#login-submit').click();
  await expect.poll(async () => (await page.request.get('/api/auth/me')).status()).toBe(200);
  expect(errors).toEqual([]);
});

test('another visitor finishing setup switches the stale form to sign-in @desktop', async ({ page, request }) => {
  const account = credentials('winner');

  await page.goto('/');
  await expect(page.locator('#setup-submit')).toBeEnabled();
  await page.locator('#setup-username').fill('other');
  await page.locator('#setup-display-name').fill('Other');
  await page.locator('#setup-password').fill(account.password);
  await page.locator('#setup-confirmation').fill(account.password);
  expect((await csrfWrite(request, 'POST', '/api/setup/manager', { ...account, displayName: 'Winner' })).status()).toBe(201);
  await page.locator('#setup-submit').click();

  await expect(page.locator('#login-notice')).toHaveText('Setup has already been completed. Please sign in.');
  await expect(page.locator('#login-password')).toHaveValue('');
  expect((await login(request, account)).role).toBe('Manager');
});

test('setup retains input when creation cannot be confirmed @desktop', async ({ page }) => {
  const account = credentials('retry');

  await page.goto('/');
  await expect(page.locator('#setup-submit')).toBeEnabled();
  await page.locator('#setup-username').fill(account.username);
  await page.locator('#setup-display-name').fill('Retry Manager');
  await page.locator('#setup-password').fill(account.password);
  await page.locator('#setup-confirmation').fill(account.password);
  await page.route('**/api/setup/manager', (route) => route.abort());
  await page.locator('#setup-submit').click();

  await expect(page.locator('#setup-error')).toContainText('could not be confirmed');
  await expect(page.locator('#setup-password')).toHaveValue(account.password);
  await expect(page.locator('#setup-confirmation')).toHaveValue(account.password);
  await page.unroute('**/api/setup/manager');
  await page.locator('#setup-submit').click();
  await expect(page.locator('#login-notice')).toHaveText('Manager created. Please sign in.');
});
