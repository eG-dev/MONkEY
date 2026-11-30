import { afterNextRender, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { AccountsService } from '../../services/accounts/accounts.service';
import { AuthenticationService } from '../../services/authentication/authentication.service';
import { LanguageService } from '../../services/language/language.service';
import { AccountSummary } from '../../models/accounts/account-summary';
import { UserAccount } from '../../models/authentication/user-account';
import { UserRole } from '../../models/authentication/user-role';
import { CurrencyAmountPipe } from '../../pipes/currency-amount/currency-amount.pipe';
import { AmountTonePipe } from '../../pipes/amount-tone/amount-tone.pipe';
import { UsersService } from '../../services/users/users.service';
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
  private readonly users = inject(UsersService);

  protected readonly accounts = signal<AccountSummary[]>([]);
  protected readonly archivedAccounts = signal<AccountSummary[]>([]);
  protected readonly members = signal<UserAccount[]>([]);
  protected readonly memberAssignments = signal<Map<string, string[]>>(new Map());
  protected readonly selectedMember = signal('');
  protected readonly archivedLoading = signal(true);
  protected readonly archivedError = signal('');
  protected readonly membersLoading = signal(true);
  protected readonly membersError = signal('');
  protected readonly showMembers = computed(() => this.members().length > 0 || !!this.membersError());
  protected readonly loading = signal(false);
  protected readonly interactive = signal(false);
  protected readonly error = signal('');
  protected readonly saved = signal('');
  protected readonly visibleAccounts = computed(() => {
    const memberId = this.selectedMember();

    if (!memberId) {
      return this.accounts();
    }

    const accountIds = this.memberAssignments().get(memberId) ?? [];
    return this.accounts().filter((account) => accountIds.includes(account.id));
  });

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
        void this.loadMembers();
      }
    });
  }

  protected async loadMembers(): Promise<void> {
    this.membersLoading.set(true);
    this.membersError.set('');

    try {
      const members = (await this.users.list())
        .filter((account) => account.user.role === UserRole.Member)
        .sort((first, second) => first.user.displayName.localeCompare(second.user.displayName, this.language.locale()));
      const assignments = await Promise.all(
        members.map(async (member) => [member.user.id, await this.users.accountAssignments(member.user.id)] as const),
      );

      this.members.set(members);
      this.memberAssignments.set(new Map(assignments));

      if (this.selectedMember() && !members.some((member) => member.user.id === this.selectedMember())) {
        this.selectedMember.set('');
      }
    } catch (failure: unknown) {
      this.members.set([]);
      this.memberAssignments.set(new Map());
      this.membersError.set(this.auth.errorKey(failure));
    } finally {
      this.membersLoading.set(false);
    }
  }

  protected selectMember(event: Event): void {
    this.selectedMember.set((event.target as HTMLSelectElement).value);
  }

  protected memberName(member: UserAccount): string {
    const displayName = member.user.displayName;
    const normalizedName = displayName.trim().toLowerCase();
    const matchingNames = this.members().filter((entry) => entry.user.displayName.trim().toLowerCase() === normalizedName);

    return matchingNames.length > 1 ? `${displayName} (${member.user.username})` : displayName;
  }

  protected memberNames(account: AccountSummary): string[] {
    const assignments = this.memberAssignments();

    return this.members()
      .filter((member) => assignments.get(member.user.id)?.includes(account.id))
      .map((member) => this.memberName(member));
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
