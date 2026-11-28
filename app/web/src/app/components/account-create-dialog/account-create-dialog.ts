import { afterNextRender, Component, ElementRef, inject, Injector, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { AccountsService } from '../../services/accounts/accounts.service';
import { ModalDialog } from '../modal-dialog/modal-dialog';

@Component({
  selector: 'app-account-create-dialog',
  imports: [FormsModule, TuiButton, TranslocoDirective, ModalDialog],
  templateUrl: './account-create-dialog.html',
})
export class AccountCreateDialog {
  readonly idPrefix = input.required<string>();
  readonly interactive = input(false);
  readonly busy = signal(false);

  private readonly service = inject(AccountsService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  protected readonly editing = signal(false);
  protected readonly error = signal('');
  protected name = '';

  open(): void {
    if (!this.interactive() || this.busy()) {
      return;
    }

    this.name = '';
    this.error.set('');
    this.editing.set(true);

    afterNextRender(() => {
      if (this.editing()) {
        this.nameInput()?.nativeElement.focus();
      }
    }, { injector: this.injector });
  }

  protected close(): void {
    this.editing.set(false);
  }

  protected async save(): Promise<void> {
    const name = this.name.trim();

    if (!this.editing() || this.busy() || !this.interactive()) {
      return;
    }

    if (!name || name.length > 40) {
      this.error.set('accounts.errors.invalid_account_name');
      return;
    }

    this.busy.set(true);
    this.error.set('');

    try {
      const account = await this.service.create(name);

      this.editing.set(false);
      await this.router.navigate(['/accounts', account.id]);
    } catch (failure: unknown) {
      this.error.set(this.service.errorKey(failure));
    } finally {
      this.busy.set(false);
    }
  }
}
