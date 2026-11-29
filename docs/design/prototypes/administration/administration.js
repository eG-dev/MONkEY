function administrationView() {
  return {
    tab: location.hash.slice(1) || 'profile',
    get currentTab() {
      return Proto.isManager() && ['users', 'assignments'].includes(this.tab) ? this.tab : 'profile';
    },
    get state() {
      return Proto.prefs.viewState;
    },
    get user() {
      return Proto.currentUser();
    },
    get users() {
      return [...Proto.data.users].sort((first, second) => first.displayName.localeCompare(second.displayName));
    },
    get members() {
      return this.state === 'no-members'
        ? []
        : Proto.data.users.filter(user => user.role === 'Member').sort((first, second) => first.displayName.localeCompare(second.displayName));
    },
    init() {
      addEventListener('hashchange', () => {
        this.tab = location.hash.slice(1) || 'profile';
      });
    },
    refresh() {
      this.tab = location.hash.slice(1) || 'profile';
    },
    changeTab(tab) {
      location.hash = tab;
      this.tab = tab;
    },
    changeLanguage(language) {
      Proto.savePrefs({ language });
      this.$nextTick(() => this.$refs.language.focus());
      Proto.toast(Proto.t('preferencesSaved'));
    },
    toggleDark() {
      Proto.savePrefs({ dark: !Proto.prefs.dark });
      this.$nextTick(() => this.$refs.darkSwitch.focus());
    },
    memberName(user) {
      const duplicate = Proto.data.users.some(other => other.role === 'Member'
        && other.id !== user.id
        && other.displayName.trim().toLowerCase() === user.displayName.trim().toLowerCase());
      return duplicate ? `${user.displayName} (${user.username})` : user.displayName;
    },
    assignedAccountNames(user) {
      return Proto.data.accounts
        .filter(account => !account.purgeAtUtc && (user.accountIds ?? []).includes(account.id))
        .sort((first, second) => first.name.localeCompare(second.name))
        .map(account => account.name)
        .join(', ') || Proto.t('noAssignedAccounts');
    },
    retryAssignments() {
      Proto.savePrefs({ viewState: 'normal' });
    },
    openPasswordChange() {
      const dialog = Proto.dialog({
        title: Proto.t('changePassword'),
        template: 'password-change-template',
        scope: {
          current: '',
          next: '',
          confirmation: '',
          error: '',
          currentError: '',
          nextError: '',
          confirmationError: '',
          saving: false,
          async submit() {
            this.currentError = !this.current ? 'required' : this.current.length > 32 ? 'passwordLong' : this.current === 'wrong' ? 'currentWrong' : '';
            this.nextError = this.next.length < 12 ? 'passwordShort' : this.next.length > 32 ? 'passwordLong' : '';
            this.confirmationError = !this.confirmation ? 'required' : this.confirmation !== this.next ? 'passwordMismatch' : '';

            if (this.currentError || this.nextError || this.confirmationError) {
              this.$refs[this.currentError ? 'current' : this.nextError ? 'next' : 'confirmation'].focus();
              return;
            }

            this.saving = true;
            this.error = '';

            try {
              await Proto.request();
              location.href = '../login/index.html?signedout=password';
            } catch {
              this.error = 'saveFailed';
              this.saving = false;
            }
          }
        }
      });
      dialog.querySelector('#current-password').focus();
    },
    openAssignments(user) {
      const state = Proto.prefs.viewState;
      const scope = {
        userId: user.id,
        reviewState: state,
        loading: true,
        loaded: false,
        ready: false,
        saving: false,
        feedbackKey: '',
        selectedIds: [...(user.accountIds ?? [])],
        get target() {
          return Proto.data.users.find(item => item.id === this.userId);
        },
        get accounts() {
          return this.reviewState === 'no-active-accounts' ? [] : Proto.accountsByName();
        },
        async load() {
          this.loading = true;
          this.loaded = false;
          this.ready = false;
          this.feedbackKey = '';

          if (this.reviewState === 'dialog-loading') {
            return;
          }

          await new Promise(resolve => setTimeout(resolve, 200));

          if (!this.$el.isConnected) {
            return;
          }

          if (this.reviewState === 'dialog-error') {
            this.loading = false;
            this.feedbackKey = 'assignmentsLoadFailed';
            return;
          }

          if (!Proto.isManager() || !this.target || this.target.role !== 'Member') {
            this.loading = false;
            this.feedbackKey = 'assignmentsNotMember';
            return;
          }

          this.selectedIds = [...(this.target.accountIds ?? [])];
          this.loading = false;
          this.loaded = true;
          this.ready = true;
        },
        async submit() {
          if (!this.ready || this.saving) {
            return;
          }

          const selected = [...this.selectedIds].sort();
          this.saving = true;
          this.feedbackKey = '';

          try {
            await Proto.request();

            if (!Proto.isManager() || !this.target || this.target.role !== 'Member' || this.reviewState === 'not-member') {
              this.feedbackKey = 'assignmentsNotMember';
              this.ready = false;
            } else if (selected.some(id => !Proto.data.accounts.some(account => account.id === id && !account.purgeAtUtc)) || this.reviewState === 'unavailable') {
              this.feedbackKey = 'assignmentUnavailable';
              this.ready = false;
            } else {
              this.target.accountIds = selected;
              Proto.saveData();
              this.close();
              Proto.toast(Proto.t('assignmentsSaved'));
            }
          } catch {
            this.feedbackKey = 'assignmentsSaveFailed';
            this.ready = false;
          } finally {
            this.saving = false;
          }
        },
        reload() {
          this.reviewState = 'normal';
          this.load();
        }
      };
      const dialog = Proto.dialog({
        title: Proto.t('assignmentsNamed', { name: this.memberName(user) }),
        template: 'assignments-template',
        scope
      });
      dialog.classList.add('assignment-dialog');
      dialog.addEventListener('cancel', event => {
        if (window.Alpine.$data(dialog).saving) {
          event.preventDefault();
        }
      });
      window.Alpine.$data(dialog).load();
    },
    retryMembers() {
      Proto.savePrefs({ viewState: 'normal' });
    },
    createUser() {
      const page = this;
      const dialog = Proto.dialog({
        title: Proto.t('createUser'),
        template: 'user-create-template',
        scope: {
          username: '',
          displayName: '',
          role: 'Member',
          usernameError: '',
          displayError: '',
          saving: false,
          async submit() {
            const username = this.username.trim().toLowerCase();
            this.usernameError = !/^[a-z0-9._-]{3,32}$/.test(username)
              ? 'usernameInvalid'
              : Proto.data.users.some(user => user.username === username) ? 'usernameTaken' : '';
            this.displayError = !this.displayName.trim() || this.displayName.trim().length > 100 ? 'displayInvalid' : '';

            if (this.usernameError || this.displayError) {
              this.$refs[this.usernameError ? 'username' : 'displayName'].focus();
              return;
            }

            this.saving = true;

            try {
              await Proto.request();
              const user = {
                id: `user-${Date.now()}`,
                username,
                displayName: this.displayName.trim(),
                role: this.role,
                status: 'mustChange',
                accountIds: []
              };
              Proto.data.users.push(user);
              Proto.saveData();
              this.close();
              page.showTemporaryPassword(user);
            } catch {
              this.usernameError = 'saveFailed';
              this.saving = false;
            }
          }
        }
      });
      dialog.querySelector('#new-username').focus();
    },
    editUser(user) {
      const last = this.isLastManager(user);
      const dialog = Proto.dialog({
        title: Proto.t('editNamed', { name: user.displayName }),
        template: 'user-edit-template',
        scope: {
          user,
          last,
          displayName: user.displayName,
          role: user.role,
          active: user.status !== 'disabled',
          displayError: '',
          error: '',
          saving: false,
          toggleActive() {
            if (!this.last) {
              this.active = !this.active;
            }
          },
          async submit() {
            this.displayError = !this.displayName.trim() || this.displayName.trim().length > 100 ? 'displayInvalid' : '';

            if (this.displayError) {
              this.$refs.displayName.focus();
              return;
            }

            this.saving = true;
            this.error = '';

            try {
              await Proto.request();
              this.user.displayName = this.displayName.trim();
              this.user.role = this.role;
              this.user.status = this.active ? (this.user.status === 'disabled' ? 'active' : this.user.status) : 'disabled';
              Proto.saveData();
              this.close();
              Proto.toast(Proto.t('userSaved', { name: this.user.displayName }));
            } catch {
              this.error = 'saveFailed';
              this.saving = false;
            }
          }
        }
      });
      dialog.querySelector('#edit-display').focus();
    },
    isLastManager(user) {
      const activeManagers = Proto.data.users.filter(item => item.role === 'Manager' && item.status !== 'disabled');
      return user.role === 'Manager' && user.status !== 'disabled' && activeManagers.length === 1;
    },
    confirmReset(user) {
      const page = this;
      const dialog = Proto.dialog({
        title: Proto.t('resetNamed', { name: user.displayName }),
        template: 'user-reset-template',
        scope: {
          user,
          error: '',
          saving: false,
          async submit() {
            this.saving = true;
            this.error = '';

            try {
              await Proto.request();

              if (this.user.status !== 'disabled') {
                this.user.status = 'mustChange';
              }

              Proto.saveData();
              this.close();
              page.showTemporaryPassword(this.user);
            } catch {
              this.error = 'saveFailed';
              this.saving = false;
            }
          }
        }
      });
      dialog.querySelector('#reset-confirm').focus();
    },
    showTemporaryPassword(user) {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
      const limit = 2 ** 32 - (2 ** 32 % alphabet.length);
      const values = crypto.getRandomValues(new Uint32Array(12));
      const password = [...values].map(value => {
        while (value >= limit) {
          value = crypto.getRandomValues(new Uint32Array(1))[0];
        }

        return alphabet[value % alphabet.length];
      }).join('').replace(/(.{4})(?=.)/g, '$1-');
      const dialog = Proto.dialog({
        title: Proto.t('temporaryPassword'),
        template: 'temporary-password-template',
        dismissible: false,
        scope: {
          name: user.displayName,
          password,
          copied: false,
          async copy() {
            try {
              await navigator.clipboard.writeText(this.password);
              this.copied = true;
              Proto.toast(Proto.t('copied'), 'info');
            } catch {
              getSelection().selectAllChildren(this.$refs.value);
            }
          }
        }
      });
      dialog.querySelector('#copy-password').focus();
    }
  };
}

Proto.init({
  active: 'administration',
  title: 'administration',
  states: [
    { value: 'normal', label: 'Current users and assignments', description: 'Show the saved fictional profile, users and account assignments without a simulated assignment failure.' },
    { value: 'loading', label: 'Member assignment list loading', description: 'Open Account assignments to see the Member list loading. Profile and Users are unchanged.' },
    { value: 'error', label: 'Member assignment list could not load', description: 'Open Account assignments to see a Member-list load error. Profile and Users are unchanged.' },
    { value: 'no-members', label: 'No Members to assign accounts to', description: 'Open Account assignments to see its empty Member list. The Users table is unchanged.' },
    { value: 'dialog-loading', label: 'Assigned-account dialog loading', description: 'Open Account assignments and edit a Member. The dialog stays in its account-list loading state.' },
    { value: 'dialog-error', label: 'Assigned-account dialog could not load', description: 'Open Account assignments and edit a Member. The dialog shows an account-list load error and reload action.' },
    { value: 'no-active-accounts', label: 'No active accounts in assignment dialog', description: 'Open Account assignments and edit a Member. The dialog has no active accounts available to select.' },
    { value: 'unavailable', label: 'Assigned account unavailable on save', description: 'Open Account assignments, edit a Member and save. The dialog reports an unavailable account, keeps the selection and offers reload.' },
    { value: 'not-member', label: 'User no longer a Member on save', description: 'Open Account assignments, edit a Member and save. The dialog reports that the user is no longer a Member and offers reload.' }
  ],
  view: administrationView,
  strings: {
    en: {
      assignedAccountsTab: 'Account assignments', membersLoading: 'Loading Members…', membersLoadFailed: 'Members could not be loaded. Please try again.',
      noMembers: 'No Members yet', noMembersLink: 'Create a Member in Users',
      assignedAccounts: 'Assigned accounts', noAssignedAccounts: 'No accounts', assignmentsNamed: 'Assigned accounts for {name}',
      assignmentsLoading: 'Loading assigned accounts…', noActiveAccounts: 'No active accounts available.', reloadAssignments: 'Reload',
      assignmentsLoadFailed: 'Assigned accounts could not be loaded. Please try again.', assignmentsSaveFailed: 'The save could not be confirmed. Reload the current assignments before deciding whether to save again.',
      assignmentUnavailable: 'An account is no longer available for assignment. Reload the account list and check your selection.',
      assignmentsNotMember: 'Accounts can only be assigned to Members. Reload the user list.', assignmentsSaved: 'Assigned accounts saved.',
      users: 'Users', account: 'Account', displayName: 'Display name', username: 'Username', role: 'Role', status: 'Status', actions: 'Actions', changePassword: 'Change password', preferences: 'Preferences',
      language: 'Language', preferencesSaved: 'Preferences saved.', currentPassword: 'Current password', newPassword: 'New password', passwordHint: '12 to 32 characters',
      confirmPassword: 'Confirm new password', passwordMismatch: 'The passwords do not match.',
      sessionsEnd: 'After the change, all your sessions end and you sign in again with the new password.', currentWrong: 'The current password is incorrect.', passwordShort: 'Use at least 12 characters.', passwordLong: 'Use no more than 32 characters.',
      status_active: 'Active', status_disabled: 'Disabled', status_mustChange: 'Must change password', edit: 'Edit', editNamed: 'Edit {name}', resetPassword: 'Reset password', resetNamed: 'Reset password for {name}',
      createUser: 'Create user', usernameHint: 'Used to sign in; cannot be changed later', displayHint: 'Up to 100 characters', usernameInvalid: 'Use 3–32 lowercase letters, digits, dots, hyphens, or underscores.',
      usernameTaken: 'This username is already taken.', displayInvalid: 'Enter a display name with 1–100 characters.', active: 'Active',
      lastManager: '{name} is the last active Manager, so the role cannot be changed to Member and the user cannot be disabled.', sessionsRevoked: 'Changing the role or disabling the user ends their sessions.',
      userSaved: '{name} saved.', resetConfirm: 'Reset the password for {name}? Their sessions end, and they must choose a new password at the next sign-in.',
      temporaryPassword: 'Temporary password', temporaryFor: 'Temporary password for {name}:', temporaryOnce: 'This password is shown only once. {name} must change it at the first sign-in.', copy: 'Copy', copied: 'Copied to the clipboard.', done: 'Done',
      account: 'Account', profile: 'Profile', darkMode: 'Dark mode', save: 'Save', saving: 'Saving…', cancel: 'Cancel', tryAgain: 'Try again', required: 'This field is required.', saveFailed: 'This could not be saved. Your input is kept; please try again.'
    },
    de: {
      assignedAccountsTab: 'Kontozuweisungen', membersLoading: 'Mitglieder werden geladen…', membersLoadFailed: 'Die Mitglieder konnten nicht geladen werden. Bitte versuche es erneut.',
      noMembers: 'Noch keine Mitglieder', noMembersLink: 'Mitglied unter Benutzer anlegen',
      assignedAccounts: 'Zugewiesene Konten', noAssignedAccounts: 'Keine Konten', assignmentsNamed: 'Zugewiesene Konten für {name}',
      assignmentsLoading: 'Zugewiesene Konten werden geladen…', noActiveAccounts: 'Keine aktiven Konten verfügbar.', reloadAssignments: 'Neu laden',
      assignmentsLoadFailed: 'Die zugewiesenen Konten konnten nicht geladen werden. Bitte versuche es erneut.', assignmentsSaveFailed: 'Das Speichern konnte nicht bestätigt werden. Lade die aktuellen Zuweisungen neu, bevor du entscheidest, ob du erneut speicherst.',
      assignmentUnavailable: 'Ein Konto kann nicht mehr zugewiesen werden. Lade die Kontenliste neu und prüfe deine Auswahl.',
      assignmentsNotMember: 'Konten können nur Mitgliedern zugewiesen werden. Lade die Benutzerliste neu.', assignmentsSaved: 'Zugewiesene Konten gespeichert.',
      users: 'Benutzer', account: 'Konto', displayName: 'Anzeigename', username: 'Benutzername', role: 'Rolle', status: 'Status', actions: 'Aktionen', changePassword: 'Passwort ändern', preferences: 'Einstellungen',
      language: 'Sprache', preferencesSaved: 'Einstellungen gespeichert.', currentPassword: 'Aktuelles Passwort', newPassword: 'Neues Passwort', passwordHint: '12 bis 32 Zeichen',
      confirmPassword: 'Neues Passwort bestätigen', passwordMismatch: 'Die Passwörter stimmen nicht überein.',
      sessionsEnd: 'Nach der Änderung enden alle deine Sitzungen und du meldest dich mit dem neuen Passwort erneut an.', currentWrong: 'Das aktuelle Passwort ist falsch.', passwordShort: 'Mindestens 12 Zeichen verwenden.', passwordLong: 'Höchstens 32 Zeichen verwenden.',
      status_active: 'Aktiv', status_disabled: 'Deaktiviert', status_mustChange: 'Muss Passwort ändern', edit: 'Bearbeiten', editNamed: '{name} bearbeiten', resetPassword: 'Passwort zurücksetzen', resetNamed: 'Passwort für {name} zurücksetzen',
      createUser: 'Benutzer anlegen', usernameHint: 'Zum Anmelden; kann später nicht geändert werden', displayHint: 'Bis zu 100 Zeichen', usernameInvalid: '3–32 Kleinbuchstaben, Ziffern, Punkte, Binde- oder Unterstriche verwenden.',
      usernameTaken: 'Dieser Benutzername ist bereits vergeben.', displayInvalid: 'Einen Anzeigenamen mit 1–100 Zeichen eingeben.', active: 'Aktiv',
      lastManager: '{name} ist der letzte aktive Manager. Die Rolle kann daher nicht auf Mitglied geändert und der Benutzer nicht deaktiviert werden.', sessionsRevoked: 'Eine Rollenänderung oder Deaktivierung beendet die Sitzungen des Benutzers.',
      userSaved: '{name} gespeichert.', resetConfirm: 'Passwort für {name} zurücksetzen? Die Sitzungen enden, und bei der nächsten Anmeldung muss ein neues Passwort gewählt werden.',
      temporaryPassword: 'Vorläufiges Passwort', temporaryFor: 'Vorläufiges Passwort für {name}:', temporaryOnce: 'Dieses Passwort wird nur einmal angezeigt. {name} muss es bei der ersten Anmeldung ändern.', copy: 'Kopieren', copied: 'In die Zwischenablage kopiert.', done: 'Fertig',
      account: 'Konto', profile: 'Profil', darkMode: 'Dunkler Modus', save: 'Speichern', saving: 'Wird gespeichert…', cancel: 'Abbrechen', tryAgain: 'Erneut versuchen', required: 'Dieses Feld ist erforderlich.', saveFailed: 'Das konnte nicht gespeichert werden. Deine Eingaben bleiben erhalten; bitte versuche es erneut.'
    }
  }
});
