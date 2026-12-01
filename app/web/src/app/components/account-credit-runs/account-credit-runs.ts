import { Component, computed, inject, input, output } from '@angular/core';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { SharedAccount } from '../../models/accounts/shared-account';
import { AuthenticationService } from '../../services/authentication/authentication.service';
import { LanguageService } from '../../services/language/language.service';
import { CurrencyAmountPipe } from '../../pipes/currency-amount/currency-amount.pipe';
import type { AllowancePanelView } from '../account-allowance/account-allowance';

@Component({
  selector: 'app-account-credit-runs',
  imports: [TuiButton, TranslocoDirective, CurrencyAmountPipe],
  templateUrl: './account-credit-runs.html',
  styleUrl: './account-credit-runs.scss',
})
export class AccountCreditRuns {
  readonly account = input.required<SharedAccount>();
  readonly view = input.required<AllowancePanelView>();
  readonly retry = output<void>();
  protected readonly auth = inject(AuthenticationService);
  protected readonly language = inject(LanguageService);
  protected readonly outstanding = computed(() => this.view().state?.recentExecutions.filter((credit) => credit.status !== 'credited') ?? []);

  protected timestamp(value: string): string {
    return new Intl.DateTimeFormat(this.language.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: this.view().state?.timezone ?? 'UTC',
    }).format(new Date(value));
  }
}
