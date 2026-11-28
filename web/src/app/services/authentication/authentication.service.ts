import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, Injectable, inject, makeStateKey, REQUEST_CONTEXT, signal, TransferState } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { SessionUser } from '../../models/authentication/session-user';
import { UserRole } from '../../models/authentication/user-role';

const sessionKey = makeStateKey<SessionUser | null>('monkey-session-profile');
const setupKey = makeStateKey<'available' | 'unavailable' | 'error'>('monkey-setup-status');

@Injectable({ providedIn: 'root' })
export class AuthenticationService {
  private readonly http = inject(HttpClient);
  private readonly transfer = inject(TransferState);
  private readonly context = inject(REQUEST_CONTEXT, { optional: true }) as {
    session?: SessionUser | null;
    setup?: 'available' | 'unavailable' | 'error';
  } | null;

  readonly user = signal<SessionUser | null>(null);
  readonly isManager = computed(() => this.user()?.role === UserRole.Manager);
  readonly expired = signal(false);
  readonly notice = signal('');
  readonly setup = signal<'loading' | 'available' | 'unavailable' | 'error'>('loading');

  async initialize(): Promise<void> {
    if (this.transfer.hasKey(sessionKey)) {
      this.user.set(this.transfer.get(sessionKey, null));
      this.transfer.remove(sessionKey);
    } else if (this.context) {
      const user = this.context.session ?? null;
      this.user.set(user);
      this.transfer.set(sessionKey, user);
    }

    if (this.transfer.hasKey(setupKey)) {
      this.setup.set(this.transfer.get(setupKey, 'error'));
      this.transfer.remove(setupKey);
    } else if (this.context) {
      const setup = this.context.setup ?? 'error';
      this.setup.set(setup);
      this.transfer.set(setupKey, setup);
    } else {
      await this.refreshSetup();
    }
  }

  async refreshSetup(): Promise<void> {
    this.setup.set('loading');

    try {
      const result = await firstValueFrom(this.http.get<{ setupAvailable: unknown }>('/api/setup').pipe(timeout(5000)));

      if (typeof result?.setupAvailable !== 'boolean') {
        throw new Error('Invalid setup status response.');
      }

      this.setup.set(result.setupAvailable ? 'available' : 'unavailable');
    } catch {
      this.setup.set('error');
    }
  }

  async login(username: string, password: string): Promise<void> {
    const user = await this.write<SessionUser>('POST', '/api/auth/login', { username, password });
    this.user.set(user);
  }

  clearSession(): void {
    if (this.user()) {
      this.expired.set(true);
    }

    this.user.set(null);

    if (this.context) {
      this.transfer.set(sessionKey, null);
    }
  }

  async logout(): Promise<void> {
    await this.write('POST', '/api/auth/logout', {});
    this.user.set(null);
  }

  errorKey(failure: unknown): string {
    if (failure instanceof HttpErrorResponse && failure.status === 401) {
      this.clearSession();
    }

    const codes = ['invalid_user', 'invalid_password', 'last_manager', 'csrf_invalid', 'invalid_language', 'invalid_theme', 'not_found'];
    const payload: unknown = failure instanceof HttpErrorResponse ? failure.error : null;
    const code = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>)['code'] : null;
    const key =
      typeof code === 'string' && codes.includes(code)
        ? code
        : failure instanceof HttpErrorResponse && failure.status === 401
          ? 'unauthorized'
          : failure instanceof HttpErrorResponse && failure.status === 403
            ? 'forbidden'
            : failure instanceof HttpErrorResponse && failure.status === 429
              ? 'throttled'
              : 'unavailable';

    return `auth.errors.${key}`;
  }

  async write<T = void>(method: 'POST' | 'PUT' | 'DELETE', url: string, body: object): Promise<T> {
    const csrf = await firstValueFrom(this.http.get<{ token: string }>('/api/auth/csrf').pipe(timeout(5000)));

    return firstValueFrom(
      this.http
        .request<T>(method, url, {
          body,
          headers: { 'X-Monkey-CSRF': csrf.token },
        })
        .pipe(timeout(5000)),
    );
  }
}
