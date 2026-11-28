import { afterNextRender, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
  protected readonly notice = signal(this.auth.notice() || (this.auth.expired() ? 'auth.sessionExpired' : ''));
  private readonly signInPasswordInput = viewChild<ElementRef<HTMLInputElement>>('signInPassword');
  private readonly currentPasswordInput = viewChild<ElementRef<HTMLInputElement>>('changeCurrentPassword');
  private readonly newPasswordInput = viewChild<ElementRef<HTMLInputElement>>('changeNewPassword');
  private readonly confirmationInput = viewChild<ElementRef<HTMLInputElement>>('changePasswordConfirmation');

  protected username = '';
  protected password = '';
  protected currentPassword = '';
  protected newPassword = '';
  protected confirmPassword = '';

  constructor() {
    afterNextRender(() => this.interactive.set(true));
  }

  protected async chooseLanguage(language: LanguageId): Promise<void> {
    if (this.busy() || !this.interactive()) {
      return;
    }

    this.busy.set(true);

    try {
      await this.language.choose(language);
    } catch {
      this.error.set('auth.errors.unavailable');
    } finally {
      this.busy.set(false);
    }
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
