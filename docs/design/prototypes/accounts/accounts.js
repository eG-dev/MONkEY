function accountsView() {
  return {
    selectedMember: 'all',
    get accounts() {
      const accounts = Proto.accountsByName();
      return this.selectedMember === 'all'
        ? accounts
        : accounts.filter(account => Proto.membersForAccount(account).some(member => member.id === this.selectedMember));
    },
    get archivedAccounts() {
      return Proto.archivedAccountsByName();
    },
    get members() {
      return Proto.prefs.viewState === 'no-members' ? [] : Proto.data.users.filter(user => user.role === 'Member').sort((first, second) => first.displayName.localeCompare(second.displayName));
    },
    get showMembers() {
      return this.members.length > 0;
    },
    memberName(member) {
      const duplicate = this.members.some(other => other.id !== member.id
        && other.displayName.trim().toLowerCase() === member.displayName.trim().toLowerCase());
      return duplicate ? `${member.displayName} (${member.username})` : member.displayName;
    },
    memberSummary(account) {
      const names = Proto.membersForAccount(account).map(member => member.displayName).join(', ');
      return names || Proto.t('noMembersAssigned');
    },
    failedCredit(account) {
      const status = Proto.allowanceStatus(account);
      return status.configured && !status.credited && status.failed;
    },
    openRow(event, accountId) {
      if (!event.target.closest('a, button')) {
        location.href = `../account-details/index.html?account=${encodeURIComponent(accountId)}`;
      }
    },
    createAccount() {
      PMAccountCreate.open(account => {
        Proto.toast(Proto.t('created', { name: account.name }));
      });
    }
  };
}

Proto.init({
  active: 'accounts',
  title: 'accounts',
  states: [
    { value: 'normal', section: 'Account list', label: 'Current accounts', description: 'Show the fictional accounts with their Members column and filter.' },
    { value: 'no-members', section: 'Account list', label: 'No Members in the application', description: 'Hide the Members column and the Member filter, as when only Managers exist.' }
  ],
  view: accountsView,
  strings: {
    en: { ...PMAccountCreate.strings.en, scheduledDeletion: 'Scheduled for deletion', deletionDate: 'Deletion date', openNamed: 'Open account {name}', managersOnly: 'Only Managers can manage accounts.', toOverview: 'Go to the overview', account: 'Account', balance: 'Balance', allowance: 'Allowance', monthly: 'monthly', receives: 'Receives', noAllowance: 'No monthly allowance', actions: 'Actions', notInitialized: 'Not initialized', uninitializedHint: 'Set the opening balance to initialize this account first.', creditRunFailed: 'Credit run failed', member: 'Member', allMembers: 'All Members', filterByMember: 'Filter by Member', members: 'Members', noMembersAssigned: 'No Members assigned', created: 'Account {name} created.' },
    de: { ...PMAccountCreate.strings.de, scheduledDeletion: 'Zur Löschung vorgemerkt', deletionDate: 'Löschdatum', openNamed: 'Konto {name} öffnen', managersOnly: 'Nur Manager können Konten verwalten.', toOverview: 'Zur Übersicht', account: 'Konto', balance: 'Kontostand', allowance: 'Taschengeld', monthly: 'monatlich', receives: 'Erhält', noAllowance: 'Kein monatliches Taschengeld', actions: 'Aktionen', notInitialized: 'Nicht initialisiert', uninitializedHint: 'Lege zuerst den Anfangsbestand fest, um dieses Konto zu initialisieren.', creditRunFailed: 'Taschengeldgutschrift fehlgeschlagen', member: 'Mitglied', allMembers: 'Alle Mitglieder', filterByMember: 'Nach Mitglied filtern', members: 'Mitglieder', noMembersAssigned: 'Keine Mitglieder zugewiesen', created: 'Konto {name} angelegt.' }
  }
});
