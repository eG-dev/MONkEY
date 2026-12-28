const PMAccountMembers = {
  strings: {
    en: {
      membersFor: 'Assigned members for {name}', assignedMembers: 'Assigned members', actionsFor: 'Actions for {name}', openDetails: 'Open account details',
      memberAssignmentInfo: "Assigned Members can view this account's balance, allowance and transactions while both the account and Member are active. Members cannot make changes.",
      members: 'Members', assignMemberNamed: 'Assign {name} to this account', noMembersAvailable: 'No Members available.', membersLoading: 'Loading Members…', membersLoadFailed: 'Members could not be loaded. Please try again.', memberAssigned: '{name} assigned to {account}.', memberRemoved: '{name} removed from {account}.', disabled: 'Inactive', reloadMembers: 'Reload', assignmentsNotMember: 'This user is no longer a Member. Reload to update the list.', assignmentUnavailable: 'This account is no longer available for assignment. Reload and check the account status.', assignmentSaveFailed: 'The assignment could not be saved and remains unchanged. Reload and try again.',
    },
    de: {
      membersFor: 'Zugewiesene Mitglieder für {name}', assignedMembers: 'Zugewiesene Mitglieder', actionsFor: 'Aktionen für {name}', openDetails: 'Kontodetails öffnen',
      memberAssignmentInfo: 'Zugewiesene Mitglieder können Kontostand, Taschengeld und Buchungen dieses Kontos einsehen, solange sowohl das Konto als auch das Mitglied aktiv sind. Mitglieder können keine Änderungen vornehmen.',
      members: 'Mitglieder', assignMemberNamed: '{name} diesem Konto zuweisen', noMembersAvailable: 'Keine Mitglieder verfügbar.', membersLoading: 'Mitglieder werden geladen…', membersLoadFailed: 'Die Mitglieder konnten nicht geladen werden. Bitte versuche es erneut.', memberAssigned: '{name} wurde {account} zugewiesen.', memberRemoved: '{name} wurde von {account} entfernt.', disabled: 'Inaktiv', reloadMembers: 'Neu laden', assignmentsNotMember: 'Diese Person ist kein Mitglied mehr. Lade die Liste neu.', assignmentUnavailable: 'Dieses Konto kann nicht mehr zugewiesen werden. Lade die Ansicht neu und prüfe den Kontostatus.', assignmentSaveFailed: 'Die Zuweisung konnte nicht gespeichert werden und bleibt unverändert. Neu laden und erneut versuchen.',
    }
  },

  open(account, includeName = false) {
    if (!Proto.isManager() || account.purgeAtUtc) {
      return;
    }

    Proto.dialog({
      title: Proto.t(includeName ? 'membersFor' : 'assignedMembers', { name: account.name }),
      body: `
    <p x-text="Proto.t('memberAssignmentInfo')"></p>
    <section class="panel" id="account-members">
      <template x-if="memberLoading">
        <div class="skeleton" style="height:96px" aria-busy="true" :aria-label="Proto.t('membersLoading')"></div>
      </template>
      <template x-if="memberLoadFailed">
        <div class="message message-error" role="alert">
          <svg class="icon" x-icon="error"></svg>
          <div class="message-body">
            <span x-text="Proto.t('membersLoadFailed')"></span>
            <div><button class="button button-secondary" type="button" @click="retryMembers()" x-text="Proto.t('tryAgain')"></button></div>
          </div>
        </div>
      </template>
      <template x-if="!memberLoading && !memberLoadFailed">
        <div>
          <ul class="members-list" x-show="members.length">
            <template x-for="member in members" :key="member.id">
              <li class="member-row">
                <label class="member-setting">
                  <div class="member-name">
                    <span class="avatar row-cell-leading" x-avatar="member"></span>
                    <span class="row-cell-content">
                      <span x-text="member.displayName"></span>
                      <span class="row-cell-meta" x-text="member.username"></span>
                    </span>
                    <span class="badge" x-show="member.status === 'disabled'" x-text="Proto.t('disabled')"></span>
                  </div>
                  <button class="switch" type="button" role="switch"
                    :aria-label="Proto.t('assignMemberNamed', { name: memberName(member) })"
                    :aria-checked="String((member.accountIds ?? []).includes(account.id))"
                    :aria-disabled="String(memberSaving)" :disabled="memberSaving || !!memberError"
                    :aria-describedby="memberError && memberErrorId === member.id ? 'member-assignment-error-' + member.id : null"
                    @click="toggleMember(member)"></button>
                </label>
                <div class="message message-error" :id="'member-assignment-error-' + member.id" role="alert" x-show="memberError && memberErrorId === member.id">
                  <svg class="icon" x-icon="error"></svg>
                  <div class="message-body">
                    <span x-text="Proto.t(memberError)"></span>
                    <div><button class="button button-secondary" type="button" @click="retryMembers()" x-text="Proto.t('reloadMembers')"></button></div>
                  </div>
                </div>
              </li>
            </template>
          </ul>
          <p class="muted" x-show="!members.length" x-text="Proto.t('noMembersAvailable')"></p>
          <p class="visually-hidden" role="status" x-show="memberSaving" x-text="Proto.t('saving')"></p>
        </div>
      </template>
    </section>
      `,
      scope: {
        account,
        memberSaving: false,
        memberError: '',
        memberErrorId: '',
        get state() {
          return Proto.prefs.viewState;
        },
        get members() {
          return ['no-members', 'no-active-accounts'].includes(this.state) ? [] : Proto.data.users
            .filter(user => user.role === 'Member')
            .sort((first, second) => first.displayName.localeCompare(second.displayName));
        },
        get memberLoading() {
          return ['members-loading', 'dialog-loading'].includes(this.state);
        },
        get memberLoadFailed() {
          return ['members-error', 'dialog-error'].includes(this.state);
        },
        memberName(user) {
          const duplicate = Proto.data.users.some(other => other.role === 'Member'
            && other.id !== user.id
            && other.displayName.trim().toLowerCase() === user.displayName.trim().toLowerCase());
          return duplicate ? `${user.displayName} (${user.username})` : user.displayName;
        },
        retryMembers() {
          this.memberError = '';
          this.memberErrorId = '';
          Proto.savePrefs({ viewState: 'normal' });
        },
        async toggleMember(member) {
          if (this.memberError || this.memberSaving) {
            return;
          }

          const account = this.account;
          const assigned = (member.accountIds ?? []).includes(account.id);
          this.memberSaving = true;
          this.memberError = '';
          this.memberErrorId = member.id;

          try {
            await Proto.request();
            const currentMember = Proto.data.users.find(user => user.id === member.id);
            const currentAccount = Proto.account(account.id);

            if (this.state === 'not-member' || currentMember?.role !== 'Member') {
              this.memberError = 'assignmentsNotMember';
              return;
            }

            if (this.state === 'unavailable' || !Proto.isManager() || !currentAccount || currentAccount.purgeAtUtc) {
              this.memberError = 'assignmentUnavailable';
              return;
            }

            const accountIds = new Set(currentMember.accountIds ?? []);
            if (assigned) {
              accountIds.delete(account.id);
            } else {
              accountIds.add(account.id);
            }
            currentMember.accountIds = [...accountIds];
            Proto.saveData();
            Proto.toast(Proto.t(assigned ? 'memberRemoved' : 'memberAssigned', {
              name: this.memberName(currentMember),
              account: currentAccount.name
            }));
          } catch {
            this.memberError = 'assignmentSaveFailed';
          } finally {
            this.memberSaving = false;
          }
        },
      }
    });
  }
};
