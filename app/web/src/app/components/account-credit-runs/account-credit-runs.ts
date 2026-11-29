import { Component, inject, input, output } from '@angular/core';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { AllowanceExecution } from '../../models/accounts/allowance-execution';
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

  protected timestamp(value: string): string {
    return new Intl.DateTimeFormat(this.language.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: this.view().state?.timezone ?? 'UTC',
    }).format(new Date(value));
  }

  protected isCatchUp(execution: AllowanceExecution): boolean {
    if (!execution.creditedAtUtc) {
      return false;
    }

    const parts = new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: '2-digit',
      timeZone: this.view().state?.timezone ?? 'UTC',
    }).formatToParts(new Date(execution.creditedAtUtc));
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;

    return execution.businessMonth !== `${year}-${month}`;
  }
}
