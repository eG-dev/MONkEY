import { test, expect, docker } from '../../fixtures';

test.use({ ignoreHTTPSErrors: true });

test('ASP.NET Core host crash stops the container with a failure status', async ({ instance }) => {
  docker('exec', instance.container, 'sh', '-c', 'kill -KILL $(cat /proc/1/task/1/children)');

  await expect.poll(() => JSON.parse(docker('inspect', instance.container))[0].State.Running, { timeout: 25_000 }).toBe(false);
  expect(JSON.parse(docker('inspect', instance.container))[0].State.ExitCode).not.toBe(0);
});
