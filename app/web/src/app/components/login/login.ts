import { afterNextRender, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { AuthenticationService } from '../../services/authentication/authentication.service';
import { AboutService } from '../../services/about/about.service';
import { LanguageService } from '../../services/language/language.service';
import { LANGUAGES, LanguageId } from '../../i18n/languages';
import buildInfo from '../../../generated/about/build-info.json';

@Component({
  selector: 'app-login',
  imports: [FormsModule, TuiButton, TranslocoDirective],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  protected readonly auth = inject(AuthenticationService);
  protected readonly about = inject(AboutService);
  protected readonly language = inject(LanguageService);
  protected readonly languages = Object.values(LANGUAGES);
  protected readonly version = buildInfo.version;

  protected readonly busy = signal(false);
  protected readonly interactive = signal(false);
  protected readonly error = signal('');
  protected readonly passwordLengthError = signal<'login' | 'current' | 'new' | null>(null);
  protected readonly confirmationError = signal('');
  protected readonly setupErrors = signal<Partial<Record<'username' | 'displayName' | 'password' | 'confirmation', string>>>({});
  protected readonly notice = signal(this.auth.notice() || (this.auth.expired() ? 'auth.sessionExpired' : ''));
  private readonly signInPasswordInput = viewChild<ElementRef<HTMLInputElement>>('signInPassword');
  private readonly currentPasswordInput = viewChild<ElementRef<HTMLInputElement>>('changeCurrentPassword');
  private readonly newPasswordInput = viewChild<ElementRef<HTMLInputElement>>('changeNewPassword');
  private readonly confirmationInput = viewChild<ElementRef<HTMLInputElement>>('changePasswordConfirmation');
  private readonly setupUsernameInput = viewChild<ElementRef<HTMLInputElement>>('setupUsernameInput');
  private readonly setupDisplayNameInput = viewChild<ElementRef<HTMLInputElement>>('setupDisplayNameInput');
  private readonly setupPasswordInput = viewChild<ElementRef<HTMLInputElement>>('setupPasswordInput');
  private readonly setupConfirmationInput = viewChild<ElementRef<HTMLInputElement>>('setupConfirmationInput');
  private readonly loginUsernameInput = viewChild<ElementRef<HTMLInputElement>>('loginUsername');

  protected username = '';
  protected password = '';
  protected currentPassword = '';
  protected newPassword = '';
  protected confirmPassword = '';
  protected setupDisplayName = '';
  protected setupPassword = '';
  protected setupConfirmation = '';

  constructor() {
    afterNextRender(() => this.interactive.set(true));
  }

  protected async chooseLanguage(language: LanguageId): Promise<void> {
    if (this.busy() || !this.interactive()) {
      return;
    }

    this.busy.set(true);

    try {
      await this.language.choose(language, this.auth.setup() !== 'unavailable');
    } catch {
      this.error.set('auth.errors.unavailable');
    } finally {
      this.busy.set(false);
    }
  }

  protected async retrySetup(): Promise<void> {
    if (this.busy() || !this.interactive()) {
      return;
    }

    await this.auth.refreshSetup();
  }

  protected async createManager(): Promise<void> {
    if (this.busy() || !this.interactive()) {
      return;
    }

    this.error.set('');
    const username = this.username.trim();
    const displayName = this.setupDisplayName.trim();
    const password = this.setupPassword;
    const errors: Partial<Record<'username' | 'displayName' | 'password' | 'confirmation', string>> = {};

    if (!username || username.length > 100 || !/^[a-zA-Z0-9._@+-]+$/.test(username)) {
      errors.username = 'auth.setup.invalidUsername';
    }

    if (!displayName || displayName.length > 100) {
      errors.displayName = 'auth.setup.invalidDisplayName';
    }

    if (password.length < 12 || password.length > 32 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      errors.password = 'auth.setup.invalidPassword';
    }

    if (!this.setupConfirmation || this.setupConfirmation !== password) {
      errors.confirmation = !this.setupConfirmation ? 'auth.passwordConfirmationRequired' : 'auth.passwordMismatch';
    }

    this.setupErrors.set(errors);

    const firstInvalid = errors.username ? this.setupUsernameInput()
      : errors.displayName ? this.setupDisplayNameInput()
        : errors.password ? this.setupPasswordInput()
          : errors.confirmation ? this.setupConfirmationInput()
            : null;

    if (firstInvalid) {
      firstInvalid.nativeElement.focus();
      return;
    }

    this.busy.set(true);

    try {
      await this.auth.write('POST', '/api/setup/manager', { username, displayName, password });
      this.finishSetup('auth.setup.created');
    } catch (failure: unknown) {
      const payload: unknown = failure instanceof HttpErrorResponse ? failure.error : null;
      const code = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>)['code'] : null;

      if (failure instanceof HttpErrorResponse && failure.status === 409 && code === 'setup_unavailable') {
        this.finishSetup('auth.setup.taken');
      } else if (failure instanceof HttpErrorResponse && failure.status === 400 &&
        (code === 'invalid_username' || code === 'invalid_display_name' || code === 'invalid_password')) {
        const field = code === 'invalid_username' ? 'username' : code === 'invalid_display_name' ? 'displayName' : 'password';
        const key = code === 'invalid_username' ? 'auth.setup.invalidUsername'
          : code === 'invalid_display_name' ? 'auth.setup.invalidDisplayName' : 'auth.setup.invalidPassword';
        this.setupErrors.set({ [field]: key });
        (field === 'username' ? this.setupUsernameInput() : field === 'displayName' ? this.setupDisplayNameInput() : this.setupPasswordInput())
          ?.nativeElement.focus();
      } else {
        this.error.set(failure instanceof HttpErrorResponse && failure.status === 429 ? 'auth.errors.throttled' : 'auth.setup.saveFailed');
      }
    } finally {
      this.busy.set(false);
    }
  }

  private finishSetup(notice: string): void {
    this.setupPassword = '';
    this.setupConfirmation = '';
    this.setupErrors.set({});
    this.auth.setup.set('unavailable');
    this.notice.set(notice);
    requestAnimationFrame(() => this.loginUsernameInput()?.nativeElement.focus());
  }

  protected async login(): Promise<void> {
    this.error.set('');
    this.passwordLengthError.set(null);

    if (this.password.length > 32) {
      this.passwordLengthError.set('login');
      this.signInPasswordInput()?.nativeElement.focus();
      return;
    }

    await this.run(async () => {
      await this.auth.login(this.username.trim(), this.password);
      location.reload();
    }, 'auth.errors.invalid_credentials');
    this.password = '';
  }

  protected async changePassword(): Promise<void> {
    this.error.set('');
    this.passwordLengthError.set(null);
    this.confirmationError.set('');

    if (this.currentPassword.length > 32 || this.newPassword.length > 32) {
      const field = this.currentPassword.length > 32 ? 'current' : 'new';
      this.passwordLengthError.set(field);
      (field === 'current' ? this.currentPasswordInput() : this.newPasswordInput())?.nativeElement.focus();
      return;
    }

    if (this.newPassword.length < 12) {
      this.error.set('auth.passwordTooShort');
      return;
    }

    const confirmationError = !this.confirmPassword
      ? 'auth.passwordConfirmationRequired'
      : this.confirmPassword !== this.newPassword
        ? 'auth.passwordMismatch'
        : '';

    if (confirmationError) {
      this.confirmationError.set(confirmationError);
      this.confirmationInput()?.nativeElement.focus();
      return;
    }

    await this.run(async () => {
      await this.auth.write('POST', '/api/auth/password', { currentPassword: this.currentPassword, newPassword: this.newPassword });
      this.auth.user.set(null);
      this.auth.expired.set(false);
      this.notice.set('auth.passwordChanged');
      this.currentPassword = '';
      this.newPassword = '';
      this.confirmPassword = '';
    });
  }

  protected async logout(): Promise<void> {
    await this.run(async () => {
      await this.auth.logout();
      location.reload();
    });
  }

  private async run(action: () => Promise<void>, unauthorized = 'auth.errors.unauthorized'): Promise<void> {
    if (this.busy() || !this.interactive()) {
      return;
    }

    this.busy.set(true);
    this.error.set('');
    this.notice.set('');

    try {
      await action();
    } catch (failure: unknown) {
      const key = this.auth.errorKey(failure);

      this.error.set(key === 'auth.errors.unauthorized' ? unauthorized : key);
    } finally {
      this.busy.set(false);
    }
  }
}
