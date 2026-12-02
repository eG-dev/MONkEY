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
    creditFailed(account) {
      const status = Proto.allowanceStatus(account);
      return status.configured && !status.credited && status.failed;
    },
    formatMonth(month) {
      return new Intl.DateTimeFormat(Proto.prefs.language === 'de' ? 'de-DE' : 'en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(new Date(`${month ?? '2026-11'}-01T12:00:00Z`));
    },
    allowanceStatus(account) {
      return Proto.allowanceStatus(account);
    },
    creditStatus(account) {
      const status = Proto.allowanceStatus(account);
      return status.credited
        ? Proto.t('creditedOn', { date: Proto.date(status.credited, false) })
        : status.failed
          ? Proto.t('creditFailed')
          : Proto.t('nextOn', { date: Proto.date(status.next, false) });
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
    { value: 'loading', section: 'Account cards', label: 'Account cards loading', description: 'Replace the account cards with loading placeholders.', conditions: ['state: loading'] },
    { value: 'empty', section: 'Account cards', label: 'No accounts to show', description: 'Show the empty overview: Managers can create the first account; Members see an assignment notice with no create action.', conditions: ['state: empty'] },
    { value: 'error', section: 'Account cards', label: 'Account cards could not load', description: 'Show the account-list error and retry action instead of account cards.', conditions: ['state: error'] }
  ],
  view: accountsOverview,
  strings: {
    en: { ...PMAccountCreate.strings.en, memberEmpty: 'No accounts to show', memberEmptyBody: 'No active accounts are assigned to you. Ask a Manager if you need access to an account.', manageAccounts: 'Manage accounts', manage: 'Manage', balance: 'Balance', loading: 'Loading accounts', loadFailed: 'Accounts could not be loaded.', empty: 'No accounts yet', createFirst: 'Create first account', noAllowance: 'No monthly allowance', monthly: 'monthly', fromMonth: 'from {month}', fromMonthPrefix: 'From {month}: ', creditedOn: 'credited {date}', nextOn: 'next on {date}', creditFailed: 'Credit run failed', uninitializedHint: 'Set the opening balance to initialize this account first.', scheduledMonthly: 'monthly from {month}', scheduledAllowance: 'From {month}: ', stopsFrom: 'Automatic allowance disabled from {month}' },
    de: { ...PMAccountCreate.strings.de, memberEmpty: 'Keine Konten anzuzeigen', memberEmptyBody: 'Dir sind keine aktiven Konten zugewiesen. Bitte einen Manager, wenn du Zugriff auf ein Konto brauchst.', manageAccounts: 'Konten verwalten', manage: 'Verwalten', balance: 'Kontostand', loading: 'Konten werden geladen', loadFailed: 'Die Konten konnten nicht geladen werden.', empty: 'Noch keine Konten', createFirst: 'Erstes Konto anlegen', noAllowance: 'Kein monatliches Taschengeld', monthly: 'monatlich', fromMonth: 'ab {month}', fromMonthPrefix: 'Ab {month}: ', creditedOn: 'gutgeschrieben am {date}', nextOn: 'nächste Gutschrift am {date}', creditFailed: 'Gutschrift fehlgeschlagen', uninitializedHint: 'Lege zuerst den Anfangsbestand fest, um dieses Konto zu initialisieren.', scheduledMonthly: 'monatlich ab {month}', scheduledAllowance: 'Ab {month}: ', stopsFrom: 'Automatisches Taschengeld deaktiviert ab {month}' }
  }
});
