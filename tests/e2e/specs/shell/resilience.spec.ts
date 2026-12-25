import { test, expect, docker, waitReady, containerOrigin } from '../../fixtures';

test.use({ ignoreHTTPSErrors: true });

test('setup becomes available again after the host restarts @desktop', async ({ page, instance }) => {
  await page.goto('/');
  await expect(page.locator('#setup-submit')).toBeEnabled();

  docker('stop', instance.container);
  expect(JSON.parse(docker('inspect', instance.container))[0].State.Running).toBe(false);

  docker('start', instance.container);
  const origin = containerOrigin(instance.container);
  await waitReady(origin);
  await page.reload();
  await expect(page.locator('#setup-submit')).toBeEnabled();
});
