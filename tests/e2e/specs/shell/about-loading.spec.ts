import { test, expect, bootstrapManager } from '../../fixtures';

test.use({ ignoreHTTPSErrors: true });

test('About renders the license on demand even when the standalone file is unavailable @desktop', async ({ page, instance }) => {
  bootstrapManager(instance);

  const license = await page.request.get('/licenses/AGPL-3.0-only.txt');

  expect(license.status()).toBe(200);
  await page.route('**/licenses/AGPL-3.0-only.txt', (route) => route.abort('failed'));

  const response = await page.goto('/');

  expect(await response!.text()).not.toContain('GNU AFFERO GENERAL PUBLIC LICENSE');
  await expect(page.locator('#about-dialog')).toHaveCount(0);
  await page.locator('#login-username').fill('Unfinished form');

  for (let attempt = 0; attempt < 2; attempt++) {
    await page.locator('#login-about').click();
    await expect(page.locator('#about-dialog')).toBeVisible();
    await expect(page.locator('#about-license-text')).toHaveCount(0);

    await page.locator('#about-tab-license').click();
    await expect(page.locator('#about-license-text')).toBeVisible();
    expect(await page.locator('#about-license-text').textContent()).toBe(await license.text());

    await page.locator('#about-dialog-close').click();
    await expect(page.locator('#login-about')).toBeFocused();
    await expect(page.locator('#login-username')).toHaveValue('Unfinished form');
  }
});
