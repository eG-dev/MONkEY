import { afterNextRender, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { AccountsService } from '../../services/accounts/accounts.service';
import { AuthenticationService } from '../../services/authentication/authentication.service';
import { LanguageService } from '../../services/language/language.service';
import { AccountSummary } from '../../models/accounts/account-summary';
import { CurrencyAmountPipe } from '../../pipes/currency-amount/currency-amount.pipe';
import { AmountTonePipe } from '../../pipes/amount-tone/amount-tone.pipe';
import { AccountCreateDialog } from '../account-create-dialog/account-create-dialog';
import { AccountAvatar } from '../account-avatar/account-avatar';

@Component({
  selector: 'app-accounts',
  imports: [RouterLink, TuiButton, TranslocoDirective, CurrencyAmountPipe, AmountTonePipe, AccountCreateDialog, AccountAvatar],
  templateUrl: './accounts.html',
  styleUrl: './accounts.scss',
})
export class Accounts {
  protected readonly auth = inject(AuthenticationService);
  protected readonly language = inject(LanguageService);
  private readonly service = inject(AccountsService);

  protected readonly accounts = signal<AccountSummary[]>([]);
  protected readonly archivedAccounts = signal<AccountSummary[]>([]);
  protected readonly archivedLoading = signal(true);
  protected readonly archivedError = signal('');
  protected readonly loading = signal(false);
  protected readonly interactive = signal(false);
  protected readonly error = signal('');
  protected readonly saved = signal('');

  constructor() {
    const initial = this.service.consume('/accounts');

    if (initial) {
      this.accounts.set(this.sorted(initial.accounts));
      this.error.set(initial.error);
    } else if (this.auth.isManager()) {
      void this.load();
    }

    afterNextRender(() => {
      this.interactive.set(true);

      if (this.auth.isManager()) {
        void this.loadArchived();
      }
    });
  }

  protected async loadArchived(): Promise<void> {
    this.archivedLoading.set(true);
    this.archivedError.set('');

    try {
      this.archivedAccounts.set(this.sorted(await this.service.archived()));
    } catch (failure: unknown) {
      this.archivedError.set(this.service.errorKey(failure));
    } finally {
      this.archivedLoading.set(false);
    }
  }

  protected deletionDate(account: AccountSummary): string {
    return account.purgeAtUtc
      ? new Intl.DateTimeFormat(this.language.locale(), { dateStyle: 'medium', timeZone: account.allowance.timezone }).format(
          new Date(account.purgeAtUtc),
        )
      : '';
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');

    try {
      this.accounts.set(this.sorted(await this.service.listSummaries()));
    } catch (failure: unknown) {
      this.accounts.set([]);
      this.error.set(this.service.errorKey(failure));
    } finally {
      this.loading.set(false);
    }
  }

  private sorted(accounts: AccountSummary[]): AccountSummary[] {
    return [...accounts].sort((first, second) => first.name.localeCompare(second.name, this.language.locale()));
  }
}
