import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

import { test, expect, image } from '../../fixtures';

test('populated audit-trail migration backfills deletion state and rolls back failures @api', async () => {
  const probePath = resolve(__dirname, '../../../integration/RuntimeChecks/bin/Release/net11.0');

  const result = spawnSync(
    'docker',
    [
      'run',
      '--rm',
      '--network',
      'none',
      '--user',
      '10001:10001',
      '--entrypoint',
      'dotnet',
      '--mount',
      `type=bind,source=${probePath},target=/checks,readonly`,
      image,
      '/checks/RuntimeChecks.dll',
      'audit-trail-upgrade',
    ],
    { encoding: 'utf8', timeout: 60_000 },
  );

  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout.trim()).toBe('audit_trail_upgrade_passed');
});
