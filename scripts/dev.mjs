import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { developmentEnvironment } from './dev-environment.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch (error) {
    if (error.code !== 'ESRCH') {
      throw error;
    }
  }
}

async function stopChild({ child, closed }) {
  if (!child.pid) {
    return;
  }

  if (process.platform === 'win32') {
    if (child.exitCode === null && child.signalCode === null) {
      const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });

      await new Promise((resolve, reject) => {
        killer.once('error', reject);
        killer.once('close', (code) => {
          if (code !== 0 && child.exitCode === null && child.signalCode === null) {
            reject(new Error(`Could not stop development process tree ${child.pid}.`));
          } else {
            resolve();
          }
        });
      });
    }

    await closed;
    return;
  }

  signalGroup(child.pid, 'SIGTERM');

  const timeout = setTimeout(() => signalGroup(child.pid, 'SIGKILL'), 5000);

  try {
    await closed;
    signalGroup(child.pid, 'SIGKILL');
  } finally {
    clearTimeout(timeout);
  }
}

async function watchHost(env) {
  const child = spawn(
    'dotnet',
    [
      'watch',
      '--project',
      resolve(projectRoot, 'app/PocketMonkey.Host/PocketMonkey.Host.csproj'),
      '--non-interactive',
      'run',
      '--no-launch-profile',
      '--urls',
      env.MONKEY_PUBLIC_URL,
    ],
    {
      cwd: projectRoot,
      env,
      detached: process.platform !== 'win32',
      windowsHide: true,
      stdio: ['ignore', 'inherit', 'inherit'],
    },
  );
  const closed = new Promise((resolve) => child.once('close', resolve));
  let stopping;

  const interrupt = () => {
    stopping ??= stopChild({ child, closed }).catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
  };

  child.once('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);

  const code = await closed;
  if (stopping) {
    await stopping;
  } else {
    process.exitCode = code ?? 1;
  }

  process.removeListener('SIGINT', interrupt);
  process.removeListener('SIGTERM', interrupt);
}

async function checkPort(port) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', () => reject(new Error(`Port ${port} is unavailable. Choose another --web-port.`)));
    server.listen(port, '127.0.0.1', resolve);
  });
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
}

function readPort(value, name) {
  const port = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535.`);
  }
  return port;
}

try {
  const { values } = parseArgs({
    options: {
      'web-port': { type: 'string', default: '4180' },
    },
  });
  const webPort = readPort(values['web-port'], '--web-port');
  await checkPort(webPort);
  const env = developmentEnvironment({ root: projectRoot, webPort });

  console.log(`POCKET MONkEY development: ${env.MONKEY_PUBLIC_URL}`);
  console.log(`Persistent development data: ${env.MONKEY_DATA_PATH}`);
  console.log('Blazor watches for changes. Ctrl+C stops the host.');

  await watchHost(env);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
