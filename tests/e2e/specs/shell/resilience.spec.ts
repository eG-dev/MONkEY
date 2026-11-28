import { test, expect, docker, waitReady } from '../../fixtures';

test('backend failure shows retryable setup status and fails readiness @desktop', async ({ page, request, instance }) => {
  docker('exec', instance.container, 'supervisorctl', '-c', '/app/supervisord.conf', 'stop', 'backend');

  const readiness = await request.get('/health/ready');
  const failure = await request.get('/api/auth/me');

  expect(readiness.status()).toBe(503);

  expect(failure.status()).toBe(502);
  expect((await failure.json()).code).toBe('backend_unavailable');

  await page.goto('/');

  await expect(page.locator('#setup-status-error')).toContainText('Setup availability could not be checked');
  await expect(page.locator('#setup-retry')).toBeEnabled();
  await page.locator('#setup-retry').click();
  await expect(page.locator('#setup-status-error')).toBeVisible();
  await expect(page.getByTestId('sample-id')).toHaveCount(0);

  docker('exec', instance.container, 'supervisorctl', '-c', '/app/supervisord.conf', 'start', 'backend');
  await waitReady(instance.origin);
  await page.locator('#setup-retry').click();
  await expect(page.locator('#setup-submit')).toBeEnabled();
});
