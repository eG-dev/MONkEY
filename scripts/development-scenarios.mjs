import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixtureRoot = resolve(root, 'tests/fixtures/financial-snapshots');
const transferScript = resolve(root, 'scripts/scenario-volume-transfer.mjs');
const stateRoot = resolve(root, '.local/financial-scenarios/development');
const designationFile = resolve(stateRoot, 'target.json');
const scenarios = ['uninitialized', 'signed-balances', 'retained-history', 'allowance-recovery', 'clear'];

function docker(...args) {
  return execFileSync('docker', args, { encoding: 'utf8', timeout: 120_000 }).trim();
}

function inspect(kind, name) {
  return JSON.parse(docker(kind, 'inspect', name))[0];
}

function rejectLinks(path) {
  for (let current = resolve(path); current !== dirname(current); current = dirname(current)) {
    if (existsSync(current)) {
      assert(!lstatSync(current).isSymbolicLink(), 'Scenario paths must not contain links/reparse points.');
    }
  }
}

function prepareState() {
  rejectLinks(stateRoot);
  mkdirSync(stateRoot, { recursive: true, mode: 0o700 });
  chmodSync(stateRoot, 0o700);
  rejectLinks(designationFile);
}

function environment(container) {
  return Object.fromEntries(
    (container.Config.Env ?? []).map((value) => {
      const separator = value.indexOf('=');
      return [value.slice(0, separator), value.slice(separator + 1)];
    }),
  );
}

function contextIdentity() {
  const name = docker('context', 'show');
  const context = JSON.parse(docker('context', 'inspect', name))[0];
  const host = context.Endpoints?.docker?.Host;
  assert(typeof host === 'string' && host.length > 0, 'Docker context has no endpoint.');
  return { name, endpointHash: createHash('sha256').update(host).digest('hex') };
}

function targetFromContainer(container, context) {
  const labels = container.Config.Labels ?? {};
  const project = labels['com.docker.compose.project'];
  const service = labels['com.docker.compose.service'];
  const settings = environment(container);
  const mounts = container.Mounts.filter((mount) => mount.Destination === '/data');

  if (
    !project ||
    !service ||
    mounts.length !== 1 ||
    mounts[0].Type !== 'volume' ||
    !mounts[0].RW ||
    container.Mounts.length !== 1 ||
    (settings.MONKEY_DATA_PATH ?? '/data') !== '/data'
  ) {
    return null;
  }

  const volume = inspect('volume', mounts[0].Name);
  assert(volume.CreatedAt, 'The selected volume has no creation identity.');
  assert(
    volume.Driver === 'local' && Object.keys(volume.Options ?? {}).length === 0,
    'Only ordinary local Docker named volumes are supported; bind-backed and custom volumes are refused.',
  );

  return {
    context,
    project,
    service,
    volume: volume.Name,
    createdAt: volume.CreatedAt,
    containerId: container.Id,
    image: container.Image,
    settings: {
      TZ: settings.TZ ?? 'UTC',
      MONKEY_CURRENCY: settings.MONKEY_CURRENCY ?? 'EUR',
      MONKEY_TRANSACTION_RETENTION_MONTHS: settings.MONKEY_TRANSACTION_RETENTION_MONTHS ?? '6',
      MONKEY_DEFAULT_LOCALE: settings.MONKEY_DEFAULT_LOCALE ?? 'de-DE',
      MONKEY_PUBLIC_URL: settings.MONKEY_PUBLIC_URL ?? '',
    },
  };
}

function discover(context) {
  const ids = docker('ps', '--all', '--filter', 'label=com.docker.compose.project', '--format', '{{.ID}}').split('\n').filter(Boolean);
  const containers = ids.map((id) => inspect('container', id));
  const candidates = containers.map((container) => targetFromContainer(container, context)).filter(Boolean);

  return candidates.filter(
    (candidate) =>
      containers.filter(
        (container) =>
          container.Config.Labels?.['com.docker.compose.project'] === candidate.project &&
          container.Config.Labels?.['com.docker.compose.service'] === candidate.service,
      ).length === 1,
  );
}

function sameDesignation(first, second) {
  return (
    first.context.name === second.context.name &&
    first.context.endpointHash === second.context.endpointHash &&
    first.project === second.project &&
    first.service === second.service &&
    first.volume === second.volume &&
    first.createdAt === second.createdAt
  );
}

function checkTarget(target) {
  assert.deepEqual(contextIdentity(), target.context, 'Docker context changed; refusing reset.');
  const current = targetFromContainer(inspect('container', target.containerId), target.context);
  assert(current && sameDesignation(current, target) && current.image === target.image, 'Compose target or image changed; refusing reset.');
  assert.deepEqual(current.settings, target.settings, 'Compose configuration changed; refusing reset.');
  const users = docker('ps', '--all', '--filter', `volume=${target.volume}`, '--format', '{{.ID}}').split('\n').filter(Boolean);
  assert(users.length === 1 && target.containerId.startsWith(users[0]), 'Volume is attached to an unrelated container.');
  const container = inspect('container', target.containerId);
  assert(!container.State.Running, 'Stop the selected Compose service before resetting its data.');
}

const transferImage = 'node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f';

function volumeOperation(target, action, source) {
  const args = [
    'run',
    '--rm',
    '--network',
    'none',
    '--entrypoint',
    'node',
    '--mount',
    `type=volume,source=${target},target=/target`,
    '--mount',
    `type=bind,source=${transferScript},target=/scenario-volume-transfer.mjs,readonly`,
  ];

  if (source) {
    args.push('--mount', `type=volume,source=${source},target=/source,readonly`);
  }

  docker(...args, '--user', '10001:10001', transferImage, '/scenario-volume-transfer.mjs', action);
}

function environmentArgs(settings) {
  const result = ['--env', 'MONKEY_DATA_PATH=/data', '--env', 'MONKEY_EXPORT_PATH='];

  for (const [name, value] of Object.entries(settings)) {
    result.push('--env', `${name}=${value}`);
  }

  return result;
}

function removeStage(volume, stageId) {
  const details = inspect('volume', volume);
  assert.equal(details.Labels?.['org.pocketmonkey.scenario-stage'], stageId, 'Refusing to remove an unowned staging volume.');
  const users = docker('ps', '--all', '--filter', `volume=${volume}`, '--format', '{{.ID}}');
  assert.equal(users, '', 'Staging volume is in use; refusing to remove it.');
  docker('volume', 'rm', volume);
}

function stage(target, scenario, password, volume, stageId) {
  docker('volume', 'create', '--label', `org.pocketmonkey.scenario-stage=${stageId}`, volume);
  const details = inspect('volume', volume);
  assert.equal(details.Labels?.['org.pocketmonkey.scenario-stage'], stageId, 'Refusing to use an unowned staging volume.');

  try {
    docker(
      'run',
      '--rm',
      '--network',
      'none',
      '--user',
      '0:0',
      '--entrypoint',
      'sh',
      '--mount',
      `type=volume,source=${volume},target=/data`,
      target.image,
      '-c',
      'chown 10001:10001 /data && chmod 700 /data',
    );
    const args = [
      'run',
      '--rm',
      '--network',
      'none',
      '--entrypoint',
      'dotnet',
      ...environmentArgs(target.settings),
      '--mount',
      `type=volume,source=${volume},target=/data`,
    ];

    if (scenario !== 'clear') {
      rejectLinks(fixtureRoot);
      const fixturePath = resolve(fixtureRoot, `${scenario}.json`);
      rejectLinks(fixturePath);
      const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'));
      assert(
        fixture.timezone === target.settings.TZ &&
          fixture.currency === target.settings.MONKEY_CURRENCY &&
          String(fixture.transactionRetentionMonths) === target.settings.MONKEY_TRANSACTION_RETENTION_MONTHS,
        'Scenario configuration does not match the selected installation (TZ, currency or retention).',
      );
      docker(
        ...args,
        '--mount',
        `type=bind,source=${fixtureRoot},target=/fixtures,readonly`,
        target.image,
        '/app/PocketMonkey.Host.dll',
        'import-financial',
        `/fixtures/${scenario}.json`,
      );
    }

    const result = spawnSync('docker', [...args, '--interactive', target.image, '/app/PocketMonkey.Host.dll', 'bootstrap-manager'], {
      input: `manager\n${password}\n${password}\n`,
      encoding: 'utf8',
      timeout: 120_000,
    });
    assert.equal(
      result.status,
      0,
      `Manager bootstrap failed: ${result.stderr || result.stdout || result.error?.message || 'unknown error'}`,
    );
  } catch (error) {
    try {
      removeStage(volume, stageId);
    } catch (cleanupError) {
      console.error(`Staging cleanup failed: ${cleanupError.message}`);
    }
    throw error;
  }
}

function writeMarker(path, value) {
  const descriptor = openSync(path, 'wx', 0o600);

  try {
    writeFileSync(descriptor, JSON.stringify(value));
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

export async function runDevelopmentWizard() {
  prepareState();
  rejectLinks(fixtureRoot);
  rejectLinks(transferScript);
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) {
        process.stdout.write(chunk, encoding);
      }
      callback();
    },
  });
  const input = createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
  const lines = input[Symbol.asyncIterator]();

  async function prompt(message, secret = false) {
    process.stdout.write(message);
    muted = secret;

    try {
      const line = await lines.next();
      assert(!line.done, 'Input ended; no reset was performed.');
      return line.value;
    } finally {
      muted = false;
      if (secret && process.stdin.isTTY) {
        process.stdout.write('\n');
      }
    }
  }

  try {
    const context = contextIdentity();
    const targets = discover(context);
    assert(targets.length > 0, 'No eligible single-service Compose installation with a named /data volume was found.');
    console.log('Select a development Compose installation:');
    targets.forEach((target, index) =>
      console.log(`${index + 1}: ${target.project}/${target.service} volume=${target.volume} image=${target.image}`),
    );
    const selected = Number(await prompt('Installation number: '));
    assert(Number.isInteger(selected) && selected >= 1 && selected <= targets.length, 'Invalid installation selection.');
    const target = targets[selected - 1];
    checkTarget(target);

    if (existsSync(designationFile)) {
      const existing = JSON.parse(readFileSync(designationFile, 'utf8'));
      if (existing.context.name === target.context.name && existing.project === target.project && existing.service === target.service) {
        assert(
          sameDesignation(existing, target),
          'The previously designated target changed; review and remove its local designation before continuing.',
        );
      }
    }

    const existing = existsSync(designationFile) ? JSON.parse(readFileSync(designationFile, 'utf8')) : null;
    if (!existing || !sameDesignation(existing, target)) {
      console.log(`Designate ${target.project}/${target.service}, volume ${target.volume}, for destructive development resets.`);
      assert.equal(await prompt('Type DESIGNATE to continue: '), 'DESIGNATE', 'Designation cancelled.');
      writeFileSync(
        designationFile,
        JSON.stringify(
          {
            context: target.context,
            project: target.project,
            service: target.service,
            volume: target.volume,
            createdAt: target.createdAt,
          },
          null,
          2,
        ),
        { mode: 0o600 },
      );
    }

    const key = createHash('sha256').update(`${target.context.endpointHash}\n${target.volume}`).digest('hex');
    const marker = resolve(stateRoot, `${key}.incomplete.json`);
    const lock = resolve(stateRoot, `${key}.lock`);
    rejectLinks(marker);
    rejectLinks(lock);
    let lockDescriptor;

    try {
      lockDescriptor = openSync(lock, 'wx', 0o600);
    } catch (error) {
      if (error.code === 'EEXIST') {
        throw new Error(`Another reset may be running. If none is running, remove the stale lock ${lock} and retry.`);
      }
      throw error;
    }

    try {
      if (existsSync(marker)) {
        console.log('A previous reset was interrupted. The target may be incomplete and its old data may be lost. Do not start it.');
        assert.equal(await prompt('Type RETRY to stage a fresh replacement: '), 'RETRY', 'Retry cancelled; target remains incomplete.');
      }

      console.log('Select a scenario:');
      scenarios.forEach((scenario, index) => console.log(`${index + 1}: ${scenario}`));
      const selection = Number(await prompt('Scenario number: '));
      assert(Number.isInteger(selection) && selection >= 1 && selection <= scenarios.length, 'Invalid scenario selection.');
      const scenario = scenarios[selection - 1];
      console.log(`Target: ${target.project}/${target.service}; image: ${target.image}; volume: ${target.volume}; scenario: ${scenario}.`);
      console.log('ALL data in this volume will be erased, including users, financial history, images and keys. No backup will be made.');
      assert.equal(await prompt(`Type RESET ${target.volume} to continue: `), `RESET ${target.volume}`, 'Reset cancelled.');
      const password = await prompt('New manager password: ', true);
      const confirmation = await prompt('Confirm manager password: ', true);
      if (password !== confirmation) {
        throw new Error('Passwords do not match; target was not changed.');
      }
      assert(!password.includes('\n') && !password.includes('\r'), 'Password contains an unsupported line break.');

      const stagingVolume = `pm-scenario-stage-${randomUUID()}`;
      const stageId = randomUUID();
      console.log(`Temporary staging volume: ${stagingVolume}`);
      stage(target, scenario, password, stagingVolume, stageId);

      try {
        checkTarget(target);
        volumeOperation(target.volume, 'check');
        checkTarget(target);

        if (!existsSync(marker)) {
          writeMarker(marker, { project: target.project, service: target.service, volume: target.volume, createdAt: target.createdAt });
        }

        try {
          volumeOperation(target.volume, 'replace', stagingVolume);
          checkTarget(target);
          unlinkSync(marker);
        } catch (error) {
          console.error('Reset incomplete. Do not start the installation; run the wizard and explicitly retry. Previous data may be lost.');
          throw error;
        }
      } finally {
        removeStage(stagingVolume, stageId);
      }

      console.log('Scenario ready. Start the selected Compose service and sign in as manager.');
    } finally {
      closeSync(lockDescriptor);
      unlinkSync(lock);
    }
  } finally {
    input.close();
  }
}
