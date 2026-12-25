import { resolve } from 'node:path';

import { docker, image } from '../fixtures';
import type { Instance } from '../instance';

type Write = 'allowance' | 'assignment' | 'delete';

export function runtimeChecks(instance?: Instance): string[] {
  if (instance && !/^monkey-e2e-[a-f0-9-]+-data$/.test(instance.volume)) {
    throw new Error('Database probes require a disposable E2E volume.');
  }

  const checks = resolve(__dirname, '../../integration/RuntimeChecks/bin/Release/net11.0');

  return [
    'run',
    '--rm',
    '-i',
    '--network',
    'none',
    '--user',
    '10001:10001',
    '--entrypoint',
    'dotnet',
    '--mount',
    'type=bind,source=' + checks + ',target=/checks,readonly',
    ...(instance ? ['--mount', 'type=volume,source=' + instance.volume + ',target=/data'] : []),
    image,
    '/checks/RuntimeChecks.dll',
  ];
}

export async function withWriteFailure(instance: Instance, operation: Write, action: () => Promise<void>): Promise<void> {
  docker(...runtimeChecks(instance), 'write-failure', operation);

  try {
    await action();
  } finally {
    docker(...runtimeChecks(instance), 'write-failure', 'restore');
  }
}
