function accountsOverview() {
  return {
    get state() {
      return Proto.prefs.viewState;
    },
    get accounts() {
      return this.state === 'empty' ? [] : Proto.accountsByName();
    },
    get manager() {
      return Proto.isManager();
    },
    creditPending(account) {
      return this.state === 'credit-pending' && account.id === 'emma'
        && Proto.balance(account) !== null && Proto.allowanceStatus(account).configured;
    },
    creditFailed(account) {
      const status = Proto.allowanceStatus(account);
      return status.configured && !status.credited && status.failed;
    },
    retry() {
      Proto.savePrefs({ viewState: 'normal' });
    },
    createFirst() {
      PMAccountCreate.open(account => {
        location.href = `../account-details/index.html?account=${encodeURIComponent(account.id)}`;
      });
    }
  };
}

Proto.init({
  active: 'overview',
  title: 'overview',
  states: [
    { value: 'normal', section: 'Account cards', label: 'Current active accounts', description: 'Show active account cards from the fictional data. Members see only their assigned accounts.' },
    { value: 'credit-pending', section: 'Account cards', label: 'Pending allowance credit', description: 'Show the next credit pending for Emma without changing the saved balance.' },
    { value: 'loading', section: 'Account cards', label: 'Account cards loading', description: 'Replace the account cards with loading placeholders.', conditions: ['state: loading'] },
    { value: 'empty', section: 'Account cards', label: 'No accounts to show', description: 'Show the empty overview: Managers can create the first account; Members see an assignment notice with no create action.', conditions: ['state: empty'] },
    { value: 'error', section: 'Account cards', label: 'Account cards could not load', description: 'Show the account-list error and retry action instead of account cards.', conditions: ['state: error'] }
  ],
  view: accountsOverview,
  strings: {
    en: { ...PMAccountCreate.strings.en, memberEmpty: 'No accounts to show', memberEmptyBody: 'No active accounts are assigned to you. Ask a Manager if you need access to an account.', openNamed: 'Open {name}', manageAccounts: 'Manage accounts', manage: 'Manage', balance: 'Balance', loading: 'Loading accounts', loadFailed: 'Accounts could not be loaded.', empty: 'No accounts yet', createFirst: 'Create first account', noAllowance: 'No monthly allowance', openingMissing: 'Opening balance missing', creditPending: 'Credit pending', creditFailed: 'Credit failed' },
    de: { ...PMAccountCreate.strings.de, memberEmpty: 'Keine Konten anzuzeigen', memberEmptyBody: 'Dir sind keine aktiven Konten zugewiesen. Bitte einen Manager, wenn du Zugriff auf ein Konto brauchst.', openNamed: '{name} öffnen', manageAccounts: 'Konten verwalten', manage: 'Verwalten', balance: 'Kontostand', loading: 'Konten werden geladen', loadFailed: 'Die Konten konnten nicht geladen werden.', empty: 'Noch keine Konten', createFirst: 'Erstes Konto anlegen', noAllowance: 'Kein monatliches Taschengeld', openingMissing: 'Anfangsbestand fehlt', creditPending: 'Gutschrift ausstehend', creditFailed: 'Gutschrift fehlgeschlagen' }
  }
});
