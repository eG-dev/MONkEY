function accountsView() {
  return {
    get accounts() {
      return Proto.accountsByName();
    },
    get archivedAccounts() {
      return Proto.archivedAccountsByName();
    },
    statusKey(account) {
      return Proto.balance(account) === null ? 'notInitialized' : 'active';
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
  view: accountsView,
  strings: {
    en: { ...PMAccountCreate.strings.en, scheduledDeletion: 'Scheduled for deletion', deletionDate: 'Deletion date', openNamed: 'Open account {name}', managersOnly: 'Only Managers can manage accounts.', toOverview: 'Go to the overview', balance: 'Balance', allowance: 'Allowance', monthly: 'monthly', noAllowance: 'No monthly allowance', status: 'Status', actions: 'Actions', active: 'Active', notInitialized: 'Not initialized', created: 'Account {name} created.' },
    de: { ...PMAccountCreate.strings.de, scheduledDeletion: 'Zur Löschung vorgemerkt', deletionDate: 'Löschdatum', openNamed: 'Konto {name} öffnen', managersOnly: 'Nur Manager können Konten verwalten.', toOverview: 'Zur Übersicht', balance: 'Kontostand', allowance: 'Taschengeld', monthly: 'monatlich', noAllowance: 'Kein monatliches Taschengeld', status: 'Status', actions: 'Aktionen', active: 'Aktiv', notInitialized: 'Nicht initialisiert', created: 'Konto {name} angelegt.' }
  }
});
