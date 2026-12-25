import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as standalone } from '@playwright/test';

import { test, expect, docker, image } from '../../fixtures';

test.use({ ignoreHTTPSErrors: true });

standalone('runtime works with networking disabled and no development executables', async () => {
  const name = `monkey-offline-${randomUUID()}`;

  try {
    docker(
      'run',
      '--detach',
      '--name',
      name,
      '--network',
      'none',
      '--env',
      'MONKEY_PUBLIC_URL=https://localhost',
      '--env',
      'MONKEY_DATA_PATH=/data',
      '--env',
      'MONKEY_DEFAULT_LOCALE=en-US',
      '--env',
      'MONKEY_LOG_LEVEL=Information',
      image,
    );

    await expect
      .poll(
        () => {
          const check = spawnSync(
            'docker',
            [
              'exec',
              name,
              'curl',
              '--fail',
              '--silent',
              '--fail-early',
              ...[
                '/health/ready',
                '/favicon.png',
                '/assets/lucide/lucide.woff2',
                '/assets/lucide/LICENSE',
                '/about/build-info.json',
                '/licenses/AGPL-3.0-only.txt',
                '/licenses/THIRD-PARTY-NOTICES.txt',
                '/',
              ].flatMap((path) => ['-o', '/dev/null', 'http://127.0.0.1:8080' + path]),
            ],
            { encoding: 'utf8', timeout: 10_000 },
          );

          return check.status;
        },
        { timeout: 30_000, intervals: [100, 250, 500] },
      )
      .toBe(0);

    const notices = readFileSync(resolve(__dirname, '../../../../THIRD-PARTY-NOTICES.txt'));
    const noticeHash = docker('exec', name, 'sh', '-c', 'curl -fsS http://127.0.0.1:8080/licenses/THIRD-PARTY-NOTICES.txt | sha256sum');

    expect(noticeHash.split(' ')[0]).toBe(createHash('sha256').update(notices).digest('hex'));

    const sbom: {
      creationInfo: { created: string };
      packages: { SPDXID: string }[];
      relationships: { spdxElementId: string; relationshipType: string; relatedSpdxElement: string }[];
    } = JSON.parse(readFileSync(resolve(__dirname, '../../../../notices/dependency-graph.spdx.json'), 'utf8'));
    const rootIds = new Set(
      sbom.relationships
        .filter((relationship) => relationship.spdxElementId === 'SPDXRef-DOCUMENT' && relationship.relationshipType === 'DESCRIBES')
        .map((relationship) => relationship.relatedSpdxElement),
    );
    const overview = JSON.parse(docker('exec', name, 'curl', '-fsS', 'http://127.0.0.1:8080/about/third-party.json'));
    const entries = overview.entries.map((entry: { id: string }) => entry.id).sort();

    expect({ created: overview.created, entries }).toEqual({
      created: sbom.creationInfo.created,
      entries: sbom.packages
        .filter((entry) => !rootIds.has(entry.SPDXID))
        .map((entry) => entry.SPDXID)
        .sort(),
    });

    const html = docker('exec', name, 'curl', '-fsS', '-H', 'Accept-Language: en-US', 'http://127.0.0.1:8080/');

    expect(html).toContain('lang="en"');
    expect(html).toContain('Create the first Manager');
    expect(docker('logs', name)).toContain('Now listening');
    expect(docker('logs', name)).not.toMatch(/"LogLevel":"(?:Trace|Debug|Information)","Category":"Microsoft\.EntityFrameworkCore/);

    expect(docker('exec', name, 'dotnet', '--list-sdks')).toBe('');

    docker('exec', name, '/bin/sh', '-c', '! command -v node && ! command -v npm && ! command -v ng && ! command -v playwright');
  } finally {
    docker('rm', '--force', '--volumes', name);
  }
});

standalone('Linux .NET handles time changes at DST boundaries with German/English globalization', async () => {
  const probe = resolve(__dirname, '../../../integration/RuntimeChecks/bin/Release/net11.0');

  const result = JSON.parse(
    docker(
      'run',
      '--rm',
      '--network',
      'none',
      '--env',
      'TZ=Europe/Berlin',
      '--entrypoint',
      '/usr/bin/dotnet',
      '--mount',
      `type=bind,source=${probe},target=/probe,readonly`,
      image,
      '/probe/RuntimeChecks.dll',
    ),
  );

  expect(result.timezone).toBe('Europe/Berlin');

  expect(result.samples.map((sample: { local: string }) => sample.local)).toEqual([
    '2026-03-29 01:59:59',
    '2026-03-29 03:00:00',
    '2026-10-25 02:59:59',
    '2026-10-25 02:00:00',
  ]);
  expect(result.samples.map((sample: { offsetMinutes: number }) => sample.offsetMinutes)).toEqual([60, 120, 120, 60]);

  expect(result.englishMonth).toBe('March');
  expect(result.englishDate).toBe('12/31/2026');
  expect(result.germanMonth).toBe('M\u00e4rz');
});
