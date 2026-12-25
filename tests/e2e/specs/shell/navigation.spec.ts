import { bootstrapManager, expect, signIn, test } from '../../fixtures';

test.use({ ignoreHTTPSErrors: true });

test('sidebar follows the current page and switches to a temporary drawer below 1440px @desktop', async ({ instance, page }) => {
  await signIn(page, bootstrapManager(instance));

  const drawer = page.locator('#shell-navigation');
  const toggle = page.locator('#shell-navigation-toggle');
  const overview = drawer.getByRole('link', { name: 'Overview' });
  const accounts = drawer.getByRole('link', { name: 'Accounts' });

  await expect(overview).toHaveAttribute('aria-current', 'page');
  await accounts.click();
  await expect(page.locator('#accounts-title')).toBeVisible();
  await expect(accounts).toHaveAttribute('aria-current', 'page');
  await overview.click();
  await expect(page.locator('#overview-title')).toBeVisible();

  await page.setViewportSize({ width: 375, height: 720 });
  await expect(drawer).toBeHidden();
  await toggle.click();
  await accounts.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(toggle).toBeFocused();

  await toggle.click();
  await accounts.click();
  await expect(drawer).toBeHidden();
  await expect(page.locator('#accounts-title')).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(accounts).toBeVisible();
});
