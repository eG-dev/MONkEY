import { test, expect } from '../../fixtures';

test.use({ ignoreHTTPSErrors: true });

test('German setup renders on the server and hydrates without overflow', async ({ page, instance, isMobile }) => {
  const errors: string[] = [];

  page.on('pageerror', (error) => errors.push(error.message));
  await page.context().addCookies([{ name: 'monkey-language', value: 'de', url: instance.origin }]);
  await page.emulateMedia({ colorScheme: 'dark' });

  if (isMobile) {
    await page.setViewportSize({ width: 360, height: 800 });
  }

  const response = await page.goto('/');
  const html = await response!.text();

  expect(html).toContain('lang="de"');
  expect(html).toContain('Ersten Manager erstellen');
  await expect(page.locator('#login-title')).toHaveText('Ersten Manager erstellen');
  await expect(page.locator('#setup-submit')).toBeEnabled();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.keyboard.press('Tab');
  await expect(page.locator('#login-language-de')).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('setup.png'), fullPage: true });
});
