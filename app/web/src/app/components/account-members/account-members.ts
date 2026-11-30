import { HttpErrorResponse } from '@angular/common/http';
import { afterNextRender, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiButton } from '@taiga-ui/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { SharedAccount } from '../../models/accounts/shared-account';
import { UserAccount } from '../../models/authentication/user-account';
import { UserRole } from '../../models/authentication/user-role';
import { AuthenticationService } from '../../services/authentication/authentication.service';
import { LanguageService } from '../../services/language/language.service';
import { UsersService } from '../../services/users/users.service';
import { ModalDialog } from '../modal-dialog/modal-dialog';

@Component({
  selector: 'app-account-members',
  imports: [FormsModule, TuiButton, TranslocoDirective, ModalDialog],
  templateUrl: './account-members.html',
  styleUrl: './account-members.scss',
  host: { '[hidden]': '!visible()' },
})
export class AccountMembers {
  readonly account = input.required<SharedAccount>();
  protected readonly auth = inject(AuthenticationService);
  protected readonly language = inject(LanguageService);
  private readonly users = inject(UsersService);

  protected readonly rows = signal<{ member: UserAccount; accountIds: string[] }[]>([]);
  protected readonly assignedMembers = computed(() => this.rows().filter((row) => row.accountIds.includes(this.account().id)));
  protected readonly visible = computed(() => this.auth.isManager() && (!!this.error() || this.rows().length > 0));
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly interactive = signal(false);
  protected readonly assigning = signal(false);
  protected readonly dialogReady = signal(false);
  protected readonly selectedIds = signal<string[]>([]);
  protected readonly dialogError = signal('');
  protected readonly removingMember = signal<UserAccount | null>(null);
  protected readonly removalError = signal('');
  protected readonly saving = signal(false);
  protected readonly saved = signal('');
  protected readonly savedName = signal('');
  private loadRevision = 0;
  private loadedAccountKey: string | null = null;

  constructor() {
    afterNextRender(() => this.interactive.set(true));

    effect(() => {
      const account = this.account();
      const accountKey = `${account.id}:${account.purgeAtUtc ? 'retired' : 'active'}`;

      if (this.interactive() && this.auth.isManager()) {
        if (this.loadedAccountKey !== accountKey) {
          this.loadedAccountKey = accountKey;
          this.assigning.set(false);
          this.dialogReady.set(false);
          this.removingMember.set(null);
          this.selectedIds.set([]);
          void this.load(account);
        }
      }
    });
  }

  protected async load(account = this.account()): Promise<boolean> {
    const revision = ++this.loadRevision;
    this.loading.set(true);
    this.error.set('');
    this.rows.set([]);

    if (account.purgeAtUtc) {
      this.assigning.set(false);
      this.dialogReady.set(false);
      this.removingMember.set(null);
      this.selectedIds.set([]);
      this.loading.set(false);
      return true;
    }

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

      if (revision !== this.loadRevision || this.account().id !== account.id) {
        return false;
      }

      this.rows.set(rows);
      return true;
    } catch (failure: unknown) {
      if (revision === this.loadRevision && this.account().id === account.id) {
        this.auth.errorKey(failure);
        this.error.set('accounts.membersUnavailable');
      }

      return false;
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

  protected openAssign(): void {
    if (!this.canEdit()) {
      return;
    }

    this.selectedIds.set(this.assignedMembers().map((row) => row.member.user.id));
    this.dialogError.set('');
    this.saved.set('');
    this.dialogReady.set(true);
    this.assigning.set(true);
  }

  protected closeAssign(): void {
    if (!this.saving()) {
      this.assigning.set(false);
      this.dialogReady.set(false);
    }
  }

  protected toggleMember(memberId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;

    this.selectedIds.update((ids) => (checked ? (ids.includes(memberId) ? ids : [...ids, memberId]) : ids.filter((id) => id !== memberId)));
  }

  protected async saveAssignments(): Promise<void> {
    const account = this.account();
    const selectedIds = new Set(this.selectedIds());

    if (!this.assigning() || !this.dialogReady() || !this.canEdit() || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.dialogReady.set(false);
    this.dialogError.set('');

    try {
      for (const row of this.rows()) {
        const currentlyAssigned = row.accountIds.includes(account.id);
        const shouldBeAssigned = selectedIds.has(row.member.user.id);

        if (currentlyAssigned === shouldBeAssigned) {
          continue;
        }

        if (this.account().id !== account.id || this.account().purgeAtUtc) {
          return;
        }

        const accountIds = shouldBeAssigned ? [...row.accountIds, account.id] : row.accountIds.filter((id) => id !== account.id);
        const savedIds = await this.users.replaceAccountAssignments(row.member.user.id, accountIds);

        if (this.account().id === account.id) {
          this.rows.update((rows) =>
            rows.map((current) => (current.member.user.id === row.member.user.id ? { ...current, accountIds: savedIds } : current)),
          );
        }
      }

      if (this.account().id === account.id) {
        this.assigning.set(false);
        this.saved.set('accounts.membersSaved');
        this.savedName.set(account.name);
      }
    } catch (failure: unknown) {
      this.auth.errorKey(failure);
      this.dialogError.set(this.assignmentFailure(failure));
    } finally {
      this.saving.set(false);
    }
  }

  protected async reloadAssignments(): Promise<void> {
    const loaded = await this.load();

    if (loaded) {
      this.selectedIds.set(this.assignedMembers().map((row) => row.member.user.id));
      this.dialogError.set('');
      this.dialogReady.set(true);
    } else {
      this.dialogError.set('accounts.membersLoadFailed');
      this.dialogReady.set(false);
    }
  }

  protected openRemove(member: UserAccount): void {
    if (!this.canEdit() || !this.assignedMembers().some((row) => row.member.user.id === member.user.id)) {
      return;
    }

    this.saved.set('');
    this.removalError.set('');
    this.removingMember.set(member);
  }

  protected closeRemove(): void {
    if (!this.saving()) {
      this.removingMember.set(null);
    }
  }

  protected async confirmRemove(): Promise<void> {
    const account = this.account();
    const member = this.removingMember();
    const row = this.rows().find((entry) => entry.member.user.id === member?.user.id);

    if (!member || !row || !this.canEdit() || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.removalError.set('');

    try {
      const accountIds = row.accountIds.filter((id) => id !== account.id);
      const savedIds = await this.users.replaceAccountAssignments(member.user.id, accountIds);

      if (this.account().id === account.id) {
        this.rows.update((rows) =>
          rows.map((current) => (current.member.user.id === member.user.id ? { ...current, accountIds: savedIds } : current)),
        );
        this.removingMember.set(null);
        this.saved.set('accounts.memberRemoved');
        this.savedName.set(this.memberName(member));
      }
    } catch (failure: unknown) {
      this.auth.errorKey(failure);
      this.removalError.set(this.assignmentFailure(failure));
    } finally {
      this.saving.set(false);
    }
  }

  protected async reloadRemoval(): Promise<void> {
    const memberId = this.removingMember()?.user.id;
    const loaded = await this.load();

    if (!loaded) {
      this.removalError.set('accounts.membersLoadFailed');
      return;
    }

    if (!memberId || !this.assignedMembers().some((row) => row.member.user.id === memberId)) {
      this.removingMember.set(null);
      return;
    }

    this.removalError.set('');
  }

  private canEdit(): boolean {
    return this.auth.isManager() && this.interactive() && !this.loading() && !this.error() && !this.account().purgeAtUtc;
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
