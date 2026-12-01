import { HttpErrorResponse } from '@angular/common/http';
import { afterNextRender, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { SharedAccount } from '../../models/accounts/shared-account';
import { UserAccount } from '../../models/authentication/user-account';
import { UserRole } from '../../models/authentication/user-role';
import { AuthenticationService } from '../../services/authentication/authentication.service';
import { LanguageService } from '../../services/language/language.service';
import { UsersService } from '../../services/users/users.service';

@Component({
  selector: 'app-account-members',
  imports: [TuiButton, TranslocoDirective],
  templateUrl: './account-members.html',
  styleUrl: './account-members.scss',
})
export class AccountMembers {
  readonly account = input.required<SharedAccount>();
  readonly visibilityChange = output<boolean>();
  protected readonly auth = inject(AuthenticationService);
  protected readonly language = inject(LanguageService);
  private readonly users = inject(UsersService);

  protected readonly rows = signal<{ member: UserAccount; accountIds: string[] }[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly interactive = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  protected readonly errorMemberId = signal('');
  protected readonly visible = computed(() => this.auth.isManager() && (this.loading() || !!this.error() || this.rows().length > 0));
  private loadRevision = 0;
  private loadedAccountKey: string | null = null;

  constructor() {
    afterNextRender(() => this.interactive.set(true));

    effect(() => this.visibilityChange.emit(this.visible()));

    effect(() => {
      const account = this.account();
      const accountKey = `${account.id}:${account.purgeAtUtc ? 'retired' : 'active'}`;

      if (this.interactive() && this.auth.isManager() && this.loadedAccountKey !== accountKey) {
        this.loadedAccountKey = accountKey;
        void this.load(account);
      }
    });
  }

  protected async load(account = this.account()): Promise<void> {
    const revision = ++this.loadRevision;
    this.loading.set(true);
    this.error.set('');
    this.saveError.set('');
    this.rows.set([]);

    try {
      const members = (await this.users.list())
        .filter((member) => member.user.role === UserRole.Member)
        .sort((first, second) => first.user.displayName.localeCompare(second.user.displayName, this.language.locale()));
      const rows = await Promise.all(
        members.map(async (member) => ({
          member,
          accountIds: await this.users.accountAssignments(member.user.id),
        })),
      );

      if (revision === this.loadRevision && this.account().id === account.id) {
        this.rows.set(rows);
      }
    } catch (failure: unknown) {
      if (revision === this.loadRevision && this.account().id === account.id) {
        this.auth.errorKey(failure);
        this.error.set('accounts.membersUnavailable');
      }
    } finally {
      if (revision === this.loadRevision && this.account().id === account.id) {
        this.loading.set(false);
      }
    }
  }

  protected memberName(member: UserAccount): string {
    const name = member.user.displayName.trim().toLocaleLowerCase(this.language.locale());
    const duplicate = this.rows().some(
      (row) =>
        row.member.user.id !== member.user.id && row.member.user.displayName.trim().toLocaleLowerCase(this.language.locale()) === name,
    );

    return duplicate ? `${member.user.displayName} (${member.user.username})` : member.user.displayName;
  }

  protected async toggleMember(memberId: string): Promise<void> {
    const account = this.account();
    const row = this.rows().find((entry) => entry.member.user.id === memberId);

    if (!row || !this.auth.isManager() || !this.interactive() || this.loading() || this.saving() || this.error() || this.saveError() || account.purgeAtUtc) {
      return;
    }

    const accountIds = row.accountIds.includes(account.id)
      ? row.accountIds.filter((id) => id !== account.id)
      : [...row.accountIds, account.id];
    this.saving.set(true);
    this.errorMemberId.set(memberId);

    try {
      const savedIds = await this.users.replaceAccountAssignments(memberId, accountIds);

      if (this.account().id === account.id) {
        this.rows.update((rows) =>
          rows.map((current) => (current.member.user.id === memberId ? { ...current, accountIds: savedIds } : current)),
        );
      }
    } catch (failure: unknown) {
      if (this.account().id === account.id) {
        this.auth.errorKey(failure);
        this.saveError.set(this.assignmentFailure(failure));
      }
    } finally {
      this.saving.set(false);
    }
  }

  private assignmentFailure(failure: unknown): string {
    const payload: unknown = failure instanceof HttpErrorResponse ? failure.error : null;
    const code =
      typeof payload === 'object' && payload !== null && 'code' in payload && typeof payload.code === 'string' ? payload.code : null;

    return code === 'assignment_target_not_member'
      ? 'assignments.notMember'
      : code === 'account_not_assignable' || code === 'not_found'
        ? 'accounts.assignmentUnavailable'
        : 'assignments.saveUnconfirmed';
  }
}
