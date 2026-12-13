import { afterNextRender, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { ThemePreference } from '../../models/authentication/theme-preference';
import { UserRole } from '../../models/authentication/user-role';
import { AuthenticationService } from '../../services/authentication/authentication.service';
import { LanguageService } from '../../services/language/language.service';
import { ThemeService } from '../../services/theme/theme.service';
import { LANGUAGES, isLanguage } from '../../i18n/languages';
import { AccountAvatar } from '../account-avatar/account-avatar';
import { ModalDialog } from '../modal-dialog/modal-dialog';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, TuiButton, TranslocoDirective, AccountAvatar, ModalDialog],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile {
  protected readonly auth = inject(AuthenticationService);
  protected readonly language = inject(LanguageService);
  protected readonly theme = inject(ThemeService);
  protected readonly languages = Object.values(LANGUAGES);
  protected readonly userRoles = UserRole;

  protected readonly interactive = signal(false);
  protected readonly busy = signal(false);
  protected readonly changing = signal(false);
  protected readonly error = signal('');
  protected readonly passwordLengthError = signal<'current' | 'new' | null>(null);
  protected readonly confirmationError = signal('');
  protected readonly preferenceError = signal('');
  private readonly confirmationInput = viewChild<ElementRef<HTMLInputElement>>('passwordConfirmation');
  private readonly currentPasswordInput = viewChild<ElementRef<HTMLInputElement>>('currentPasswordInput');
  private readonly newPasswordInput = viewChild<ElementRef<HTMLInputElement>>('newPasswordInput');

  protected currentPassword = '';
  protected newPassword = '';
  protected confirmPassword = '';

  constructor() {
    afterNextRender(() => this.interactive.set(true));
  }

  protected async chooseLanguage(value: string): Promise<void> {
    if (isLanguage(value)) {
      await this.savePreference(() => this.language.choose(value));
    }
  }

  protected async chooseTheme(value: ThemePreference): Promise<void> {
    await this.savePreference(() => this.theme.choose(value));
  }

  protected openPasswordDialog(): void {
    this.currentPassword = '';
    this.newPassword = '';
    this.confirmPassword = '';
    this.error.set('');
    this.confirmationError.set('');
    this.passwordLengthError.set(null);
    this.changing.set(true);
  }

  protected async changePassword(): Promise<void> {
    if (this.busy() || !this.interactive()) {
      return;
    }

    this.error.set('');
    this.confirmationError.set('');
    this.passwordLengthError.set(null);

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

    this.busy.set(true);

    try {
      await this.auth.write('POST', '/api/auth/password', { currentPassword: this.currentPassword, newPassword: this.newPassword });
      this.currentPassword = '';
      this.newPassword = '';
      this.confirmPassword = '';
      this.changing.set(false);
      this.auth.notice.set('auth.passwordChanged');
      this.auth.user.set(null);
    } catch (failure: unknown) {
      this.error.set(this.auth.errorKey(failure));
      this.busy.set(false);
    }
  }

  private async savePreference(action: () => Promise<void>): Promise<void> {
    this.preferenceError.set('');

    try {
      await action();
    } catch (failure: unknown) {
      this.preferenceError.set(this.auth.errorKey(failure));
    }
  }
}
