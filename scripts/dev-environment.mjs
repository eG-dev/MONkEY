import { resolve } from 'node:path';

export function developmentEnvironment({ root, webPort, environment = process.env }) {
  const origin = `http://127.0.0.1:${webPort}`;

  return {
    ...environment,
    ASPNETCORE_ENVIRONMENT: 'Development',
    MONKEY_DATA_PATH: resolve(root, '.local/dev'),
    MONKEY_PUBLIC_URL: origin,
    MONKEY_TRUSTED_PROXIES: '',
    MONKEY_DEFAULT_LOCALE: environment['MONKEY_DEFAULT_LOCALE'] ?? 'de-DE',
    MONKEY_CURRENCY: environment['MONKEY_CURRENCY'] ?? 'EUR',
    TZ: environment['TZ'] ?? 'Europe/Berlin',
    DOTNET_WATCH_SUPPRESS_LAUNCH_BROWSER: '1',
    DOTNET_WATCH_SUPPRESS_BROWSER_REFRESH: '1',
    RestoreLockedMode: 'true',
  };
}
