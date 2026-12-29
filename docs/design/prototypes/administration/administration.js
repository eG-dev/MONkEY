document.addEventListener('alpine:init', () => {
  Alpine.directive('user-status', (badge, _, { cleanup }) => {
    const content = badge.parentElement;
    const name = content.querySelector('.row-cell-title');
    const observer = new ResizeObserver(() => {
      const gap = parseFloat(getComputedStyle(content).columnGap);
      const required = name.getBoundingClientRect().width + gap + badge.getBoundingClientRect().width;

      badge.classList.toggle('inline-status', required <= content.getBoundingClientRect().width);
    });

    observer.observe(content);
    observer.observe(name);
    observer.observe(badge);
    cleanup(() => observer.disconnect());
  });
});

function administrationView() {
  return {
    tab: location.hash.slice(1) || 'profile',
    get currentTab() {
      return Proto.isManager() && this.tab === 'users' ? 'users' : 'profile';
    },
    get user() {
      return Proto.currentUser();
    },
    get users() {
      return [...Proto.data.users].sort((first, second) => first.displayName.localeCompare(second.displayName));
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
      this.$nextTick(() => this.$refs[language === 'de' ? 'languageGerman' : 'languageEnglish'].focus());
      Proto.toast(Proto.t('preferencesSaved'));
    },
    chooseTheme(dark) {
      Proto.savePrefs({
        system: dark === null,
        dark: dark ?? matchMedia('(prefers-color-scheme: dark)').matches
      });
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
        title: Proto.t('editNamed', { name: `${user.displayName} (${user.username})` }),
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
        title: Proto.t('resetPassword'),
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
    { value: 'normal', section: 'Profile and Users', label: 'Current profile and users', description: 'Show the saved fictional profile and user list. Member account assignments are managed from Accounts and Account details.' }
  ],
  view: administrationView,
  strings: {
    en: {
      users: 'Users', user: 'Name', displayName: 'Display name', username: 'Username', role: 'Role', status: 'Status', actions: 'Actions', userActions: 'Actions for {name}', changePassword: 'Change password', preferences: 'Preferences',
      language: 'Language', preferencesSaved: 'Preferences saved.', currentPassword: 'Current password', newPassword: 'New password', passwordHint: '12 to 32 characters',
      confirmPassword: 'Confirm new password', passwordMismatch: 'The passwords do not match.',
      sessionsEnd: 'After the change, all your sessions end and you sign in again with the new password.', currentWrong: 'The current password is incorrect.', passwordShort: 'Use at least 12 characters.', passwordLong: 'Use no more than 32 characters.',
      status_active: 'Active', status_disabled: 'Inactive', status_mustChange: 'Must change password', edit: 'Edit', editNamed: 'Edit {name}', resetPassword: 'Reset password', resetNamed: 'Reset password for {name}',
      createUser: 'Create user', usernameHint: 'Used to sign in; cannot be changed later', displayHint: 'Up to 100 characters', usernameInvalid: 'Use 3–32 lowercase letters, digits, dots, hyphens, or underscores.',
      usernameTaken: 'This username is already taken.', displayInvalid: 'Enter a display name with 1–100 characters.', active: 'Active',
      lastManager: '{name} is the last active Manager, so the role cannot be changed to Member and the user cannot be disabled.', sessionsRevoked: 'Changing the role or disabling the user ends their sessions.',
      userSaved: '{name} saved.', resetConfirm: 'Reset the password for {name}? Their sessions end, and they must choose a new password at the next sign-in.',
      temporaryPassword: 'Temporary password', temporaryFor: 'Temporary password for {name}:', temporaryOnce: 'This password is shown only once. {name} must change it at the first sign-in.', copy: 'Copy', copied: 'Copied to the clipboard.', done: 'Done',
      profile: 'Profile', appearance: 'Appearance', light: 'Light', dark: 'Dark', password: 'Password',
      save: 'Save', saving: 'Saving…', cancel: 'Cancel', tryAgain: 'Try again', required: 'This field is required.', saveFailed: 'This could not be saved. Your input is kept; please try again.'
    },
    de: {
      users: 'Benutzer', user: 'Name', displayName: 'Anzeigename', username: 'Benutzername', role: 'Rolle', status: 'Status', actions: 'Aktionen', userActions: 'Aktionen für {name}', changePassword: 'Passwort ändern', preferences: 'Einstellungen',
      language: 'Sprache', preferencesSaved: 'Einstellungen gespeichert.', currentPassword: 'Aktuelles Passwort', newPassword: 'Neues Passwort', passwordHint: '12 bis 32 Zeichen',
      confirmPassword: 'Neues Passwort bestätigen', passwordMismatch: 'Die Passwörter stimmen nicht überein.',
      sessionsEnd: 'Nach der Änderung enden alle deine Sitzungen und du meldest dich mit dem neuen Passwort erneut an.', currentWrong: 'Das aktuelle Passwort ist falsch.', passwordShort: 'Mindestens 12 Zeichen verwenden.', passwordLong: 'Höchstens 32 Zeichen verwenden.',
      status_active: 'Aktiv', status_disabled: 'Inaktiv', status_mustChange: 'Muss Passwort ändern', edit: 'Bearbeiten', editNamed: '{name} bearbeiten', resetPassword: 'Passwort zurücksetzen', resetNamed: 'Passwort für {name} zurücksetzen',
      createUser: 'Benutzer anlegen', usernameHint: 'Zum Anmelden; kann später nicht geändert werden', displayHint: 'Bis zu 100 Zeichen', usernameInvalid: '3–32 Kleinbuchstaben, Ziffern, Punkte, Binde- oder Unterstriche verwenden.',
      usernameTaken: 'Dieser Benutzername ist bereits vergeben.', displayInvalid: 'Einen Anzeigenamen mit 1–100 Zeichen eingeben.', active: 'Aktiv',
      lastManager: '{name} ist der letzte aktive Manager. Die Rolle kann daher nicht auf Mitglied geändert und der Benutzer nicht deaktiviert werden.', sessionsRevoked: 'Eine Rollenänderung oder Deaktivierung beendet die Sitzungen des Benutzers.',
      userSaved: '{name} gespeichert.', resetConfirm: 'Passwort für {name} zurücksetzen? Die Sitzungen enden, und bei der nächsten Anmeldung muss ein neues Passwort gewählt werden.',
      temporaryPassword: 'Vorläufiges Passwort', temporaryFor: 'Vorläufiges Passwort für {name}:', temporaryOnce: 'Dieses Passwort wird nur einmal angezeigt. {name} muss es bei der ersten Anmeldung ändern.', copy: 'Kopieren', copied: 'In die Zwischenablage kopiert.', done: 'Fertig',
      profile: 'Profil', appearance: 'Darstellung', light: 'Hell', dark: 'Dunkel', password: 'Passwort',
      save: 'Speichern', saving: 'Wird gespeichert…', cancel: 'Abbrechen', tryAgain: 'Erneut versuchen', required: 'Dieses Feld ist erforderlich.', saveFailed: 'Das konnte nicht gespeichert werden. Deine Eingaben bleiben erhalten; bitte versuche es erneut.'
    }
  }
});
