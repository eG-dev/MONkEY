function loginView() {
  const params = new URLSearchParams(location.search);
  const failures = {};

  return {
    mode: 'signin',
    stateValue: null,
    username: '',
    password: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    setupUsername: '',
    setupDisplayName: '',
    setupPassword: '',
    setupConfirm: '',
    pendingUser: null,
    busy: false,
    notice: null,
    errors: {},

    init() {
      this.syncState();
      this.notice = params.has('expired') ? { tone: 'info', key: 'expired' }
        : params.get('signedout') === 'password' ? { tone: 'info', key: 'passwordChanged' }
          : params.has('signedout') ? { tone: 'info', key: 'signedOut' }
            : null;
      this.updateTitle();
    },
    get state() {
      return Proto.prefs.viewState;
    },
    syncState() {
      if (this.stateValue === this.state) {
        return;
      }

      this.stateValue = this.state;
      this.mode = this.state.startsWith('setup') ? 'setup' : 'signin';
      this.notice = null;
      this.errors = {};
      this.updateTitle();
    },
    refresh() {
      this.syncState();
      this.updateTitle();
    },
    updateTitle() {
      const key = this.mode === 'setup' ? 'setupTitle' : this.mode === 'change' ? 'changeTitle' : 'signIn';
      document.title = `${Proto.t(key)} – POCKET MONkEY`;
    },
    errorText(name) {
      return this.errors[name] ? Proto.t(this.errors[name]) : '';
    },
    setError(name, key) {
      this.errors = { ...this.errors, [name]: key };
    },
    clearErrors() {
      this.errors = {};
    },
    changeLanguage(language) {
      Proto.savePrefs({ language });
      this.$nextTick(() => this.$refs[`language-${language}`].focus());
    },
    showNotice(tone, key) {
      this.notice = { tone, key };
    },
    setupFieldError(name) {
      const value = this[name];

      if (!value.trim()) {
        return 'required';
      }

      if (name === 'setupUsername' || name === 'setupDisplayName') {
        if (value.trim().length > 100) {
          return 'nameLong';
        }

        return name === 'setupUsername' && !/^[a-zA-Z0-9._@+-]+$/.test(value.trim()) ? 'usernameInvalid' : '';
      }

      if (name === 'setupConfirm') {
        return value !== this.setupPassword ? 'passwordMismatch' : '';
      }

      return value.length < 12 ? 'passwordShort'
        : value.length > 32 ? 'passwordLong'
          : !/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/[0-9]/.test(value) ? 'passwordComplexity' : '';
    },
    passwordFieldError(name) {
      if (name === 'currentPassword') {
        return !this.currentPassword ? 'required' : this.currentPassword.length > 32 ? 'passwordLong' : '';
      }

      if (name === 'newPassword') {
        return this.newPassword.length < 12 ? 'passwordShort' : this.newPassword.length > 32 ? 'passwordLong' : '';
      }

      return !this.confirmPassword ? 'required' : this.confirmPassword !== this.newPassword ? 'passwordMismatch' : '';
    },
    async createManager() {
      this.clearErrors();
      const fields = ['setupUsername', 'setupDisplayName', 'setupPassword', 'setupConfirm'];
      fields.forEach(name => {
        const error = this.setupFieldError(name);
        this.setError(name, error);
      });
      const invalid = fields.find(name => this.errors[name]);

      if (invalid) {
        this.$refs[invalid].focus();
        return;
      }

      this.busy = true;

      try {
        await Proto.request();
      } catch {
        this.busy = false;
        this.showNotice('error', 'saveFailed');
        return;
      }

      const taken = this.state === 'setup-taken';
      this.mode = 'signin';
      this.username = this.setupUsername.trim();
      this.password = '';
      this.stateValue = 'normal';
      this.showNotice(taken ? 'info' : 'success', taken ? 'setupTaken' : 'setupCreated');
      Proto.savePrefs({ viewState: 'normal' });
      this.updateTitle();
      this.$nextTick(() => this.$refs.signinUsername.focus());
    },
    retrySetup() {
      Proto.savePrefs({ viewState: 'setup' });
    },
    async signIn() {
      this.clearErrors();
      this.username = this.username.trim().toLowerCase();
      const usernameError = this.username ? '' : 'required';
      const passwordError = !this.password ? 'required' : this.password.length > 32 ? 'passwordLong' : '';
      this.setError('username', usernameError);
      this.setError('password', passwordError);

      if (usernameError || passwordError) {
        this.$refs[usernameError ? 'signinUsername' : 'signinPassword'].focus();
        return;
      }

      this.busy = true;

      try {
        await Proto.request(500);
      } catch {
        this.busy = false;
        this.password = '';
        this.showNotice('error', 'unavailable');
        this.$nextTick(() => this.$refs.signinPassword.focus());
        return;
      }

      const user = Proto.data.users.find(item => item.username === this.username);

      if ((failures[this.username] ?? 0) >= 5) {
        this.showNotice('error', 'locked');
      } else if (!user || user.status === 'disabled' || this.password !== 'pocket-monkey') {
        failures[this.username] = (failures[this.username] ?? 0) + 1;
        this.showNotice('error', failures[this.username] >= 5 ? 'locked' : 'invalid');
      } else if (user.status === 'mustChange') {
        this.pendingUser = user;
        this.mode = 'change';
        this.showNotice('info', 'mustChange');
      } else {
        Proto.savePrefs({ user: user.id });
        location.href = '../accounts-overview/index.html';
        return;
      }

      this.busy = false;
      this.password = '';
      this.updateTitle();
      this.$nextTick(() => this.$refs[this.mode === 'signin' ? 'signinPassword' : 'currentPassword'].focus());
    },
    cancelChange() {
      this.mode = 'signin';
      this.clearErrors();
      this.currentPassword = '';
      this.newPassword = '';
      this.confirmPassword = '';
      this.showNotice('info', 'signedOut');
      this.updateTitle();
    },
    async changePassword() {
      this.clearErrors();
      const fields = ['currentPassword', 'newPassword', 'confirmPassword'];
      fields.forEach(name => {
        const error = this.passwordFieldError(name);
        this.setError(name, error);
      });
      const invalid = fields.find(name => this.errors[name]);

      if (invalid) {
        this.$refs[invalid].focus();
        return;
      }

      this.busy = true;

      try {
        await Proto.request();
        this.pendingUser.status = 'active';
        Proto.saveData();
        this.mode = 'signin';
        this.currentPassword = '';
        this.newPassword = '';
        this.confirmPassword = '';
        this.showNotice('success', 'passwordChanged');
      } catch {
        this.showNotice('error', 'saveFailed');
      } finally {
        this.busy = false;
      }

      this.updateTitle();
    }
  };
}

Proto.init({
  shell: false,
  states: [
    { value: 'normal', section: 'Sign-in', label: 'Sign-in form', description: 'Show sign-in with the fictional sample users. Session messages still depend on the opened URL.' },
    { value: 'setup', section: 'First-Manager setup', label: 'First-Manager setup form', description: 'Show the first-Manager form with validation and simulated submission. It does not create a real user or retain the password after navigation.', conditions: ['state: uninitialized'] },
    { value: 'setup-loading', section: 'First-Manager setup', label: 'Checking setup availability', description: 'Show the loading state while checking whether first-Manager setup is available.' },
    { value: 'setup-error', section: 'First-Manager setup', label: 'Setup availability check failed', description: 'Show a setup-availability error with a retry action.', conditions: ['state: setup status unavailable'] },
    { value: 'setup-taken', section: 'First-Manager setup', label: 'Setup already completed on submission', description: 'Fill in and submit the setup form. The simulated response reports that setup has already been completed and returns to sign-in.' }
  ],
  view: loginView,
  strings: {
    en: {
      signIn: 'Sign in', signingIn: 'Signing in…', language: 'Language', username: 'Username', password: 'Password', forgot: 'Forgot your password? Ask a Manager to reset it.',
      invalid: 'Username or password is incorrect.', locked: 'Too many failed attempts. Try again in 15 minutes.', unavailable: 'Sign-in is temporarily unavailable. Please try again later.',
      expired: 'Your session has expired. Please sign in again.', signedOut: 'You have been signed out.', passwordChanged: 'Password changed. Please sign in again.',
      changeTitle: 'Change your password', mustChange: 'Your password was set by a Manager. Choose a new one to continue.', currentPassword: 'Current password', newPassword: 'New password',
      passwordHint: '12 to 32 characters', passwordShort: 'Use at least 12 characters.', passwordLong: 'Use no more than 32 characters.',
      confirmPassword: 'Confirm new password', passwordMismatch: 'The passwords do not match.', changePassword: 'Change password',
      setupTitle: 'Create the first Manager', setupIntro: 'Set up the first Manager for this instance.', displayName: 'Display name',
      setupPasswordHint: '12 to 32 characters, including an uppercase letter, a lowercase letter and a number.',
      passwordComplexity: 'Include an uppercase letter, a lowercase letter and a number.', nameLong: 'Use no more than 100 characters.',
      usernameInvalid: 'Use letters, numbers, and . _ @ + or - only.', createManager: 'Create Manager', creatingManager: 'Creating Manager…',
      setupLoading: 'Checking whether setup is available…', setupStatusError: 'Setup availability could not be checked. Please try again.',
      setupCreated: 'Manager created. Please sign in.', setupTaken: 'Setup has already been completed. Please sign in.',
      tryAgain: 'Try again', saveFailed: 'This could not be saved. Your input is kept; please try again.', about: 'About', version: 'Version 0.1.0'
    },
    de: {
      signIn: 'Anmelden', signingIn: 'Anmeldung läuft…', language: 'Sprache', username: 'Benutzername', password: 'Passwort', forgot: 'Passwort vergessen? Bitte einen Manager, es zurückzusetzen.',
      invalid: 'Benutzername oder Passwort ist falsch.', locked: 'Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.', unavailable: 'Die Anmeldung ist vorübergehend nicht möglich. Bitte später erneut versuchen.',
      expired: 'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.', signedOut: 'Du wurdest abgemeldet.', passwordChanged: 'Passwort geändert. Bitte erneut anmelden.',
      changeTitle: 'Passwort ändern', mustChange: 'Dein Passwort wurde von einem Manager festgelegt. Wähle ein neues, um fortzufahren.', currentPassword: 'Aktuelles Passwort', newPassword: 'Neues Passwort',
      passwordHint: '12 bis 32 Zeichen', passwordShort: 'Mindestens 12 Zeichen verwenden.', passwordLong: 'Höchstens 32 Zeichen verwenden.',
      confirmPassword: 'Neues Passwort bestätigen', passwordMismatch: 'Die Passwörter stimmen nicht überein.', changePassword: 'Passwort ändern',
      setupTitle: 'Ersten Manager erstellen', setupIntro: 'Richte den ersten Manager für diese Instanz ein.', displayName: 'Anzeigename',
      setupPasswordHint: '12 bis 32 Zeichen, darunter ein Großbuchstabe, ein Kleinbuchstabe und eine Zahl.',
      passwordComplexity: 'Verwende einen Großbuchstaben, einen Kleinbuchstaben und eine Zahl.', nameLong: 'Höchstens 100 Zeichen verwenden.',
      usernameInvalid: 'Verwende nur Buchstaben, Zahlen und . _ @ + oder -.', createManager: 'Manager erstellen', creatingManager: 'Manager wird erstellt…',
      setupLoading: 'Es wird geprüft, ob die Einrichtung verfügbar ist…', setupStatusError: 'Die Verfügbarkeit der Einrichtung konnte nicht geprüft werden. Bitte versuche es erneut.',
      setupCreated: 'Manager erstellt. Bitte melde dich an.', setupTaken: 'Die Einrichtung wurde bereits abgeschlossen. Bitte melde dich an.',
      tryAgain: 'Erneut versuchen', saveFailed: 'Das konnte nicht gespeichert werden. Deine Eingaben bleiben erhalten; bitte versuche es erneut.', about: 'Info', version: 'Version 0.1.0'
    }
  }
});
