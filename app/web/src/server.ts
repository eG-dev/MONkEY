import { AngularNodeAppEngine, createNodeRequestHandler, isMainModule, writeResponseToNodeResponse } from '@angular/ssr/node';
import express from 'express';
import cookieParser from 'cookie-parser';
import Negotiator from 'negotiator';
import httpProxy from 'http-proxy';
import { join } from 'node:path';
import { Readable } from 'node:stream';

import { isLanguage, LANGUAGES } from './app/i18n/languages';
import { isSessionUser } from './app/models/authentication/session-user';

const backendUrl = process.env['MONKEY_BACKEND_URL'] ?? 'http://127.0.0.1:5080';
const backend = new URL(backendUrl);

if (
  backend.protocol !== 'http:' ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(backend.hostname) ||
  backend.pathname !== '/' ||
  backend.username ||
  backend.password ||
  backend.search ||
  backend.hash
) {
  throw new Error('MONKEY_BACKEND_URL must be a loopback HTTP origin.');
}

const publicUrl = new URL(process.env['MONKEY_PUBLIC_URL'] ?? (process.env['NODE_ENV'] === 'production' ? '' : 'http://localhost:4000'));

if (
  publicUrl.pathname !== '/' ||
  publicUrl.username ||
  publicUrl.password ||
  publicUrl.search ||
  publicUrl.hash ||
  (publicUrl.protocol !== 'https:' && !(process.env['NODE_ENV'] !== 'production' && publicUrl.protocol === 'http:'))
) {
  throw new Error('MONKEY_PUBLIC_URL must be an HTTPS origin in production.');
}

new Intl.DateTimeFormat('en', { timeZone: process.env['TZ'] ?? 'UTC' }).format();

const locale = process.env['MONKEY_DEFAULT_LOCALE'] ?? 'de-DE';
const defaultLanguage = Object.values(LANGUAGES).find((language) => language.locale === locale)?.id;

if (!defaultLanguage) {
  throw new Error('MONKEY_DEFAULT_LOCALE must be de-DE or en-US.');
}

const levels = ['Trace', 'Debug', 'Information', 'Warning', 'Error', 'Critical', 'None'];
const minimumLevel = levels.findIndex((level) => level.toLowerCase() === (process.env['MONKEY_LOG_LEVEL'] ?? 'Information').toLowerCase());

if (minimumLevel < 0) {
  throw new Error('MONKEY_LOG_LEVEL is invalid.');
}

function log(level: 'Information' | 'Error', event: string, details: object = {}): void {
  if (levels.indexOf(level) >= minimumLevel && minimumLevel !== levels.length - 1) {
    const message = JSON.stringify({ level, event, ...details });

    if (level === 'Error') {
      console.error(message);
    } else {
      console.log(message);
    }
  }
}

const app = express();

app.disable('x-powered-by');
app.set(
  'trust proxy',
  (process.env['MONKEY_TRUSTED_PROXIES'] ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
);

app.use(cookieParser());

app.use((_request, response, next) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');

  next();
});

const proxy = httpProxy.createProxyServer({ target: backendUrl, changeOrigin: true, proxyTimeout: 5000 });
const imageTransportLimit = 30_000_000;

function rejectOversizedImage(request: express.Request, response: express.Response): void {
  request.on('error', () => log('Error', 'image_request_incomplete'));
  request.resume();
  response.status(413).json({ code: 'image_too_large' });
}

proxy.on('error', (_error, _request, response) => {
  log('Error', 'backend_unavailable');

  if ('writeHead' in response && !response.headersSent) {
    response.writeHead(502, { 'Content-Type': 'application/problem+json' });
    response.end(JSON.stringify({ status: 502, code: 'backend_unavailable' }));
  } else {
    response.destroy();
  }
});

app.use('/api', async (request, response) => {
  const path = request.originalUrl.split('?')[0];
  const allowed = ['GET', 'HEAD'].includes(request.method)
    ? ['/api/auth/csrf', '/api/auth/me', '/api/setup', '/api/users', '/api/accounts'].includes(path) ||
      /^\/api\/users\/[\w-]+\/account-assignments$/.test(path) ||
      /^\/api\/accounts\/[\w-]+(?:\/(?:transactions|image|allowance))?$/.test(path)
    : request.method === 'POST'
      ? ['/api/auth/login', '/api/auth/logout', '/api/auth/password', '/api/setup/manager', '/api/users', '/api/accounts'].includes(path) ||
        /^\/api\/users\/[\w-]+\/password$/.test(path) ||
        /^\/api\/accounts\/[\w-]+\/(?:opening|transactions|reactivate)$/.test(path)
      : request.method === 'PUT'
        ? (['/api/auth/language', '/api/auth/theme'].includes(path) || /^\/api\/(?:users|accounts)\/[\w-]+$/.test(path) ||
          /^\/api\/users\/[\w-]+\/account-assignments$/.test(path) ||
          /^\/api\/accounts\/[\w-]+\/(?:image|allowance)$/.test(path))
        : request.method === 'DELETE' && /^\/api\/accounts\/[\w-]+(?:\/image)?$/.test(path);

  if (!allowed) {
    response.status(404).json({ status: 404, code: 'not_found' });
    return;
  }

  request.url = request.originalUrl;

  for (const name of ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-user-id', 'x-user-role']) {
    delete request.headers[name];
  }

  let buffer: Readable | undefined;

  if (request.method === 'PUT' && /^\/api\/accounts\/[\w-]+\/image$/.test(path)) {
    // Finish receiving the bounded upload before a backend rejection can interrupt its response.
    if (Number(request.headers['content-length']) > imageTransportLimit) {
      rejectOversizedImage(request, response);
      return;
    }

    const chunks: Buffer[] = [];
    let length = 0;

    try {
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        if (!Buffer.isBuffer(chunk)) {
          throw new Error('Invalid image request stream.');
        }

        length += chunk.length;

        if (length > imageTransportLimit) {
          rejectOversizedImage(request, response);
          return;
        }

        chunks.push(chunk);
      }
    } catch (error) {
      log('Error', 'image_request_incomplete');
      response.destroy(error instanceof Error ? error : undefined);
      return;
    }

    buffer = Readable.from(Buffer.concat(chunks, length));
  }

  proxy.web(request, response, { buffer });
});

app.get('/health/live', (_request, response) => response.json({ status: 'healthy' }));

app.get('/health/ready', async (_request, response) => {
  try {
    const backendResponse = await fetch(`${backendUrl}/health/ready`, { signal: AbortSignal.timeout(5000) });

    response.status(backendResponse.ok ? 200 : 503).json({ status: backendResponse.ok ? 'ready' : 'unavailable' });
  } catch {
    response.status(503).json({ status: 'unavailable' });
  }
});

app.use(express.static(join(import.meta.dirname, '../browser'), { maxAge: '1y', index: false, redirect: false }));

const angularApp = new AngularNodeAppEngine({ allowedHosts: [publicUrl.hostname, 'localhost', '127.0.0.1'] });

app.use(async (request, response, next) => {
  let session = null;
  let setup: 'available' | 'unavailable' | 'error' = 'unavailable';

  if (request.headers.cookie) {
    try {
      const result = await fetch(`${backendUrl}/api/auth/me`, {
        headers: { cookie: request.headers.cookie },
        signal: AbortSignal.timeout(5000),
      });

      if (result.ok) {
        const profile: unknown = await result.json();
        session = isSessionUser(profile) ? profile : null;
      }
    } catch {
      log('Error', 'session_unavailable');
    }
  }

  if (!session) {
    try {
      const result = await fetch(`${backendUrl}/api/setup`, { signal: AbortSignal.timeout(5000) });
      const payload: unknown = result.ok ? await result.json() : null;

      if (typeof payload !== 'object' || payload === null || typeof (payload as Record<string, unknown>)['setupAvailable'] !== 'boolean') {
        throw new Error('Invalid setup status response.');
      }

      setup = (payload as { setupAvailable: boolean }).setupAvailable ? 'available' : 'unavailable';
    } catch {
      log('Error', 'setup_status_unavailable');
      setup = 'error';
    }
  }

  const preference = request.cookies['monkey-language'];
  const negotiated = new Negotiator(request).language(Object.keys(LANGUAGES));

  const language = session ? session.language : isLanguage(preference) ? preference : isLanguage(negotiated) ? negotiated : defaultLanguage;

  angularApp
    .handle(request, { language, backendUrl, session, setup })
    .then((result) => (result ? writeResponseToNodeResponse(result, response) : next()))
    .catch(next);
});

app.use((_error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  log('Error', 'request_failed');
  response.status(500).json({ status: 500, code: 'request_failed' });
});

if (isMainModule(import.meta.url)) {
  const port = Number(process.env['PORT'] ?? 4000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT is invalid.');
  }

  const server = app.listen(port, process.env['HOST'] ?? '127.0.0.1', () => log('Information', 'listening', { port }));

  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      server.close(() => process.exit(0));
      server.closeIdleConnections();
      setTimeout(() => process.exit(1), 8000).unref();
    });
  }
}

export const reqHandler = createNodeRequestHandler(app);
