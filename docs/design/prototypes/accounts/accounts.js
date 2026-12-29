function accountsView() {
  return {
    get accounts() {
      return Proto.accountsByName();
    },
    get archivedAccounts() {
      return Proto.archivedAccountsByName();
    },
    get showMembers() {
      return Proto.prefs.viewState !== 'no-members' && Proto.data.users.some(user => user.role === 'Member');
    },
    memberSummary(account) {
      const names = Proto.membersForAccount(account).map(member => member.displayName).join(', ');
      return names || '—';
    },
    failedCredit(account) {
      const status = Proto.allowanceStatus(account);
      return status.configured && !status.credited && status.failed;
    },
    pendingCredit(account) {
      return Proto.prefs.viewState === 'credit-pending' && account.id === 'emma'
        && Proto.balance(account) !== null && Proto.allowanceStatus(account).configured && !this.failedCredit(account);
    },
    openRow(event, accountId) {
      if (!event.target.closest('a, button')) {
        location.href = `../account-details/index.html?account=${encodeURIComponent(accountId)}`;
      }
    },
    createAccount() {
      PMAccountCreate.open(account => {
        location.href = '../account-details/index.html?account=' + encodeURIComponent(account.id);
      });
    }
  };
}

Proto.init({
  active: 'accounts',
  title: 'accounts',
  states: [
    { value: 'normal', section: 'Account list', label: 'Current accounts', description: 'Show the fictional accounts with their assigned Members.' },
    { value: 'credit-pending', section: 'Account list', label: 'Pending allowance credit', description: 'Show a pending credit for Emma on desktop.' },
    { value: 'no-members', section: 'Account list', label: 'No Members in the application', description: 'Hide the Members column and assignment actions, as when only Managers exist.' }
  ],
  view: accountsView,
  strings: {
    en: { ...PMAccountCreate.strings.en, ...PMAccountMembers.strings.en, scheduledDeletion: 'Scheduled for deletion', deletionDate: 'Deletion date', openNamed: 'Open account {name}', managersOnly: 'Only Managers can manage accounts.', toOverview: 'Go to the overview', balance: 'Balance', allowance: 'Monthly allowance', actions: 'Actions', notInitialized: 'Opening balance missing', creditRunFailed: 'Credit run failed', creditPending: 'Credit pending' },
    de: { ...PMAccountCreate.strings.de, ...PMAccountMembers.strings.de, scheduledDeletion: 'Zur Löschung vorgemerkt', deletionDate: 'Löschdatum', openNamed: 'Konto {name} öffnen', managersOnly: 'Nur Manager können Konten verwalten.', toOverview: 'Zur Übersicht', balance: 'Kontostand', allowance: 'Monatliches Taschengeld', actions: 'Aktionen', notInitialized: 'Startbetrag fehlt', creditRunFailed: 'Taschengeldgutschrift fehlgeschlagen', creditPending: 'Gutschrift ausstehend' }
  }
});
