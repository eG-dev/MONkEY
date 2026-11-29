// Shared click-prototype runtime: preferences, fictional data, formatting, dialogs, and the application shell.
// Views are Alpine.js components; preferences and data are reactive once Alpine starts.
(() => {
  const runtimeUrl = document.currentScript.src;
  let aboutLoader;
  const STORAGE_NAMESPACE = 'pocket-monkey-prototype';
  const PREFS_KEY = `${STORAGE_NAMESPACE}-preferences`;
  const DATA_KEY = `${STORAGE_NAMESPACE}-data`;
  const TODAY = new Date('2026-10-10T12:00:00+02:00');
  const TIME_ZONE = 'Europe/Berlin';
  const CURRENCY = 'EUR';
  const ICONS = {
    menu: '<path d="M4 5h16M4 12h16M4 19h16"/>',
    overview: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    administration: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    user: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>',
    profile: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    moon: '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
    settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
    close: '<path d="M18 6 6 18m0-12 12 12"/>',
    signout: '<path d="m16 17 5-5-5-5M21 12H9M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    github: '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 19 4.77 5.07 5.07 0 0 0 18.91 1S17.73.65 15 2.48a13.38 13.38 0 0 0-7 0C5.27.65 4.09 1 4.09 1A5.07 5.07 0 0 0 4 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 8 18.13V22"/>',
    minus: '<path d="M5 12h14"/>',
    delete: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6m5 4v7m4-7v7"/>',
    pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    forward: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    error: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    success: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    warning: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    key: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4M21 2l-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
    'square-asterisk': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 8v8m-3.5-2 7-4m-7 0 7 4"/>',
    calendar: '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>'
  };

  const shellStrings = {
    en: {
      overview: 'Overview', accounts: 'Accounts', administration: 'Administration', about: 'About', aboutUnavailable: 'About could not be opened. Please try again.', profile: 'Profile', darkMode: 'Dark mode', signOut: 'Sign out',
      Manager: 'Manager', Member: 'Member', version: 'Version 0.1.0', mainNavigation: 'Main navigation', drawer: 'Navigation', userMenu: 'User menu',
      showNavigation: 'Show navigation', hideNavigation: 'Hide navigation', close: 'Close', cancel: 'Cancel', save: 'Save', saving: 'Saving…',
      tryAgain: 'Try again', saveFailed: 'This could not be saved. Your input is kept; please try again.', required: 'This field is required.',
      notInitialized: 'Not initialized', automatic: 'Automatic', accountNotFound: 'Account not found.'
    },
    de: {
      overview: 'Übersicht', accounts: 'Konten', administration: 'Verwaltung', about: 'Info', aboutUnavailable: 'Info konnte nicht geöffnet werden. Bitte versuche es erneut.', profile: 'Profil', darkMode: 'Dunkler Modus', signOut: 'Abmelden',
      Manager: 'Manager', Member: 'Mitglied', version: 'Version 0.1.0', mainNavigation: 'Hauptnavigation', drawer: 'Navigation', userMenu: 'Benutzermenü',
      showNavigation: 'Navigation anzeigen', hideNavigation: 'Navigation ausblenden', close: 'Schließen', cancel: 'Abbrechen', save: 'Speichern', saving: 'Wird gespeichert…',
      tryAgain: 'Erneut versuchen', saveFailed: 'Das konnte nicht gespeichert werden. Deine Eingaben bleiben erhalten; bitte versuche es erneut.', required: 'Dieses Feld ist erforderlich.',
      notInitialized: 'Nicht initialisiert', automatic: 'Automatisch', accountNotFound: 'Konto nicht gefunden.'
    }
  };

  // Review-panel context per prototype folder; paths are relative to this runtime.
  const REVIEW_VIEWS = {
    'accounts-overview': { title: 'Overview', wireframes: ['accounts-overview/accounts-overview-wireframe.drawio'], notes: ['Account cards with balances and allowance status. Members see only their assigned active accounts.'] },
    accounts: { title: 'Accounts', wireframes: ['accounts/accounts-wireframe.drawio'], notes: ['Manager account management, including retired accounts and deletion.'] },
    'account-details': { title: 'Account details', wireframes: ['account-details/account-details-wireframe.drawio'], notes: ['Balance, transactions, allowance and the Manager-only assigned Members panel; pane-level actions sit at the upper-right of each pane. Select an account with ?account=<id>.'] },
    administration: { title: 'Administration', wireframes: ['administration/administration-profile-wireframe.drawio', 'administration/administration-users-wireframe.drawio'], notes: ['Profile for everyone; Users for Managers. Member account assignments are managed in Account details.'] },
    'application-shell': { title: 'Application shell', wireframes: ['application-shell/application-shell-wireframe.drawio'], notes: ['Header, navigation drawer and user menu around an empty content area.'] },
    login: { title: 'Login', wireframes: ['login/login-wireframe.drawio', 'login/login-setup-wireframe.drawio'], notes: ['Every fictional user signs in with pocket-monkey: emma (Member), mara (Manager), lena (must change password). Five wrong passwords lock sign-in; add ?expired=1 for an expired session.', 'Setup is simulated: it does not create a user or retain the entered password. Use the existing sample credentials after setup.'] },
    about: { title: 'About', wireframes: ['about/about-wireframe.drawio', 'about/about-license-wireframe.drawio', 'about/about-notices-wireframe.drawio', 'about/about-legal-wireframe.drawio'], notes: ['Hosts the About dialog that the shell and login open.'] }
  };
  const REVIEW_NOTE = 'Fictional local-storage data with the business date fixed to 10 Oct 2026. The prototype illustrates behavior; it enforces no security.';

  const defaults = { language: 'en', dark: matchMedia('(prefers-color-scheme: dark)').matches, layout: 'auto', user: 'mara', viewState: 'normal', failNext: false };
  const seed = () => {
    const value = window.PROTO_SEED();

    for (const user of value.users) {
      user.accountIds ??= [];
    }

    return value;
  };
  const stored = JSON.parse(localStorage.getItem(DATA_KEY) || 'null');
  let pageView;

  for (const user of stored?.users ?? []) {
    user.accountIds ??= [];
  }

  // Replaced by its reactive proxy on alpine:init; helpers always read through it.
  let state = { prefs: { ...defaults, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }, data: stored || seed() };
  let pageStrings = { en: {}, de: {} };
  let options = {};

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const icon = (name, cls = 'icon') => `<svg class="${cls}" aria-hidden="true" viewBox="0 0 24 24">${ICONS[name]}</svg>`;
  const locale = () => state.prefs.language === 'de' ? 'de-DE' : 'en-US';

  function t(key, params = {}) {
    const language = state.prefs.language;
    const text = pageStrings[language][key] ?? shellStrings[language][key] ?? pageStrings.en[key] ?? shellStrings.en[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
  }

  function savePrefs(changes) {
    state.prefs = { ...state.prefs, ...changes };
    localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));

    if (Object.keys(changes).some(key => !['failNext', 'layout'].includes(key))) {
      refreshView();
    }
  }

  function saveData() {
    const data = state.data;

    for (const user of data.users) {
      const activeIds = (user.accountIds ?? []).filter(id => data.accounts.some(item => item.id === id && !item.purgeAtUtc));

      if (activeIds.length !== (user.accountIds ?? []).length) {
        user.accountIds = activeIds;
      }
    }

    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(data));
    } catch {
      toast('Prototype storage is full; this change is kept until the page is reloaded.', 'warning');
    }
  }

  const avatarContent = item => {
    const name = item.name ?? item.displayName ?? '';
    return item.image ? `<img src="${esc(item.image)}" alt="">` : esc(name[0] ?? '');
  };
  const avatar = (item, small = false) => `<span class="avatar${small ? ' avatar-small' : ''}" aria-hidden="true">${avatarContent(item)}</span>`;

  function money(minor, { signed = true } = {}) {
    if (minor === null || minor === undefined) {
      return { text: t('notInitialized'), cls: 'muted' };
    }

    const fractionDigits = minor % 100 === 0 ? 0 : 2;
    const number = new Intl.NumberFormat(locale(), { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }).format(Math.abs(minor) / 100);
    const sign = !signed || minor === 0 ? '' : minor > 0 ? '+' : '\u2212';
    return { text: `${sign}${number}\u00a0${CURRENCY}`, cls: minor > 0 ? 'amount-positive' : minor < 0 ? 'amount-negative' : 'amount-zero' };
  }

  const amountHtml = (minor, extraClass = '') => {
    const m = money(minor);
    return `<span class="${m.cls} ${extraClass}">${esc(m.text)}</span>`;
  };

  function parseAmount(text, { signed = false } = {}) {
    const value = String(text).trim();
    const pattern = signed ? /^[+\-\u2212]?\d{1,9}([.,]\d{1,2})?$/ : /^\+?\d{1,9}([.,]\d{1,2})?$/;

    if (!pattern.test(value)) {
      return null;
    }

    const negative = /^[-\u2212]/.test(value);
    const [whole, fraction = ''] = value.replace(/^[+\-\u2212]/, '').split(/[.,]/);
    const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    return negative ? -minor : minor;
  }

  const date = (iso, withTime = true) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' } : {}), timeZone: TIME_ZONE }).format(new Date(iso));
  function businessMonth(iso) {
    const parts = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: '2-digit', timeZone: TIME_ZONE }).formatToParts(new Date(iso));
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${values.year}-${values.month}`;
  }

  const balance = account => account.history.some(item => item.type === 'opening') ? account.history.reduce((sum, item) => sum + item.amount, 0) : null;
  const clone = value => structuredClone(window.Alpine ? window.Alpine.raw(value) : value);
  const currentUser = () => state.data.users.find(user => user.id === state.prefs.user) ?? state.data.users[0];
  const isManager = () => currentUser().role === 'Manager' && currentUser().status !== 'disabled';
  const canReadAccount = item => currentUser().status !== 'disabled' && (isManager() || (!item.purgeAtUtc && (currentUser().accountIds ?? []).includes(item.id)));
  const account = id => state.data.accounts.find(item => item.id === id && canReadAccount(item));
  const accountsByName = () => state.data.accounts.filter(item => !item.purgeAtUtc && canReadAccount(item)).sort((a, b) => a.name.localeCompare(b.name, locale()));
  const archivedAccountsByName = () => state.data.accounts.filter(item => isManager() && item.purgeAtUtc).sort((a, b) => a.name.localeCompare(b.name, locale()));
  const membersForAccount = item => state.data.users.filter(user => user.role === 'Member' && (user.accountIds ?? []).includes(item.id)).sort((a, b) => a.displayName.localeCompare(b.displayName, locale()));

  function allowanceStatus(item) {
    if (!item.allowance.enabled || item.allowance.amount <= 0) {
      return { configured: false };
    }

    const month = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: TIME_ZONE }).format(TODAY).slice(0, 7);
    const credited = item.history.find(entry => entry.type === 'allowance' && (entry.allowanceMonth ?? businessMonth(entry.at)) === month);
    const next = new Date('2026-11-01T00:00:00+01:00');
    return { configured: true, amount: item.allowance.amount, credited: credited?.at, failed: item.allowance.failedPeriod === month, next: next.toISOString() };
  }

  // Simulated backend call; "Next save fails" in the review panel makes exactly one call fail.
  function request(delay = 600) {
    return new Promise((resolve, reject) => setTimeout(() => {
      if (state.prefs.failNext) {
        state.prefs.failNext = false;
        localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));
        reject(new Error('simulated'));
      } else {
        resolve();
      }
    }, delay));
  }

  function toast(text, tone = 'success') {
    let host = document.querySelector('.toasts');

    if (!host) {
      host = document.createElement('div');
      host.className = 'toasts';
      host.setAttribute('role', 'status');
      document.body.append(host);
    }

    const item = document.createElement('div');
    item.className = `message message-${tone}`;
    item.innerHTML = `${icon(tone)}<div class="message-body">${esc(text)}</div>`;
    host.append(item);
    setTimeout(() => item.remove(), 4000);
  }

  let dialogCount = 0;

  // Body and footer come from strings or a <template> whose top-level <footer> holds the actions.
  // Directives inside them run against `scope`, which also receives `close()` and Alpine magics.
  function dialog({ title, body = '', footer = '', template, scope, onClose, dismissible = true }) {
    const trigger = document.activeElement;
    const element = document.createElement('dialog');
    const titleId = `dialog-title-${++dialogCount}`;
    element.className = 'dialog';
    element.setAttribute('aria-labelledby', titleId);
    const closeButton = dismissible ? `<button class="icon-button" type="button" data-close aria-label="${esc(t('close'))}" title="${esc(t('close'))}">${icon('close')}</button>` : '';
    element.innerHTML = `<div class="dialog-header"><h2 id="${titleId}">${esc(title)}</h2>${closeButton}</div><div class="dialog-body">${body}</div>`;

    if (template) {
      const content = document.getElementById(template).content.cloneNode(true);
      const templateFooter = content.querySelector('[data-dialog-footer]') ?? [...content.children].find(child => child.localName === 'footer');
      templateFooter?.remove();
      element.querySelector('.dialog-body').append(content);

      if (templateFooter) {
        const actions = document.createElement('div');
        actions.className = 'dialog-footer actions';
        actions.append(...templateFooter.childNodes);
        element.append(actions);
      }
    } else if (footer) {
      element.insertAdjacentHTML('beforeend', `<div class="dialog-footer actions">${footer}</div>`);
    }

    if (!dismissible) {
      element.addEventListener('cancel', event => event.preventDefault());
    }

    // Clean up synchronously: callers often open the next dialog right after closing this one.
    const cleanup = () => {
      if (!element.isConnected) {
        return;
      }

      element.remove();
      onClose?.();

      if (trigger?.isConnected && !document.querySelector('dialog[open]')) {
        trigger.focus();
      }
    };
    const nativeClose = element.close.bind(element);
    element.close = () => {
      nativeClose();
      cleanup();
    };
    element.addEventListener('click', event => {
      if (event.target.closest('[data-close]')) {
        element.close();
      }
    });
    element.addEventListener('close', cleanup);

    if (scope) {
      const reactiveScope = window.Alpine.reactive(scope);
      reactiveScope.close = () => element.close();
      window.Alpine.injectMagics(reactiveScope, element);
      window.Alpine.addScopeToNode(element, reactiveScope);
    }

    document.body.append(element);
    window.Alpine?.initTree(element);
    element.showModal();
    return element;
  }

  function fieldError(input, message) {
    const field = input.closest('.field');
    field.querySelector('.field-error')?.remove();
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');

    if (message) {
      const id = `${input.id}-error`;
      field.insertAdjacentHTML('beforeend', `<div class="field-error" id="${id}">${icon('error')}${esc(message)}</div>`);
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', id);
    }

    return !message;
  }

  async function openAbout() {
    try {
      aboutLoader ??= Promise.all(['about.js', 'project-license.js'].map(file => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL(file, runtimeUrl).href;
        script.onload = resolve;
        script.onerror = () => {
          script.remove();
          reject(new Error('About asset unavailable'));
        };
        document.head.append(script);
      })));
      await aboutLoader;
      window.PROTO_ABOUT.open();
    } catch {
      aboutLoader = null;
      toast(t('aboutUnavailable'), 'error');
    }
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-about]');

    if (trigger) {
      event.preventDefault();
      trigger.focus();
      openAbout();
    }
  });

  // ---------- Shell ----------
  let shell;
  const wideViewport = matchMedia('(min-width: 1440px)');
  // Shared by the shell, its backdrop and the user menu; becomes reactive on alpine:init.
  let navigation = { wideMedia: wideViewport.matches, pinned: true, temporary: false, menuOpen: false };

  const isWide = () => state.prefs.layout === 'wide' || (state.prefs.layout === 'auto' && navigation.wideMedia);
  const isNavigationOpen = () => isWide() ? navigation.pinned : navigation.temporary;

  function shellScope() {
    return {
      get wide() {
        return isWide();
      },
      get open() {
        return isNavigationOpen();
      },
      get toggleLabel() {
        return isNavigationOpen() ? t('hideNavigation') : t('showNavigation');
      },
      get userLabel() {
        const user = currentUser();
        return `${user.displayName}, ${t(user.role)}`;
      },
      get menuOpen() {
        return navigation.menuOpen;
      },
      current(name) {
        return options.active === name ? 'page' : null;
      },
      toggleNavigation() {
        if (isWide()) {
          navigation.pinned = !navigation.pinned;
        } else {
          navigation.temporary = !navigation.temporary;
        }
      },
      dismissDrawer() {
        navigation.temporary = false;
        document.getElementById('navigation-toggle').focus();
      },
      escape(event) {
        if (!isWide() && navigation.temporary && !document.getElementById('user-menu').matches(':popover-open') && !document.querySelector('dialog[open]')) {
          event.preventDefault();
          this.dismissDrawer();
        }
      },
      menuToggled(event) {
        const userMenu = event.target;
        const userToggle = document.getElementById('user-toggle');
        navigation.menuOpen = event.newState === 'open';

        if (navigation.menuOpen) {
          const bounds = userToggle.getBoundingClientRect();
          const width = userMenu.getBoundingClientRect().width;
          userMenu.style.left = Math.max(12, Math.min(bounds.right - width, innerWidth - width - 12)) + 'px';
          userMenu.style.top = bounds.bottom + 4 + 'px';
          userMenu.querySelector('[role^="menuitem"]').focus();
        }
      },
      menuKeydown(event) {
        const userMenu = event.currentTarget;
        const items = [...userMenu.querySelectorAll('[role^="menuitem"]')];
        const index = items.indexOf(document.activeElement);

        if (event.key === 'Escape') {
          event.preventDefault();
          userMenu.hidePopover();
          document.getElementById('user-toggle').focus();
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          const target = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          items[target].focus();
        }
      }
    };
  }

  function buildShell() {
    const content = document.getElementById('view');
    shell = document.createElement('div');
    shell.className = 'shell';
    shell.setAttribute('x-data', 'pmShell');
    shell.setAttribute(':data-layout', "wide ? 'wide' : 'compact'");
    shell.setAttribute(':data-navigation', "open ? 'open' : 'closed'");
    shell.setAttribute('@keydown.escape.window', 'escape($event)');
    shell.setAttribute('x-cloak', '');
    shell.innerHTML = `
      <header class="header">
        <button class="header-button" id="navigation-toggle" type="button" aria-controls="primary-drawer" :aria-expanded="String(open)" :aria-label="toggleLabel" :title="toggleLabel" @click="toggleNavigation()"><svg x-icon="menu"></svg></button>
        <a href="../accounts-overview/index.html"><img class="logo" src="../../assets/images/monkey.png" alt="POCKET MONkEY"></a>
        <span class="header-spacer"></span>
        <button class="header-button" id="user-toggle" type="button" popovertarget="user-menu" aria-haspopup="menu" :aria-expanded="String(menuOpen)" :aria-label="userLabel" :title="userLabel"><svg x-icon="user"></svg></button>
      </header>
      <aside class="drawer" id="primary-drawer" :hidden="!open" :aria-label="Proto.t('drawer')">
        <nav class="navigation" id="main-navigation" :aria-label="Proto.t('mainNavigation')">
          <a href="../accounts-overview/index.html" data-nav="overview" :aria-current="current('overview')"><svg x-icon="overview"></svg><span x-text="Proto.t('overview')"></span></a>
          <a href="../accounts/index.html" data-nav="accounts" data-manager :hidden="!Proto.isManager()" :aria-current="current('accounts')"><svg x-icon="wallet"></svg><span x-text="Proto.t('accounts')"></span></a>
          <a class="administration" href="../administration/index.html" data-nav="administration" :aria-current="current('administration')"><svg x-icon="administration"></svg><span x-text="Proto.t('administration')"></span></a>
          <button class="about-navigation" type="button" data-about aria-haspopup="dialog"><svg x-icon="info"></svg><span x-text="Proto.t('about')"></span></button>
        </nav>
        <div class="application-info"><span class="application-name">POCKET MONkEY</span><span class="application-version" x-text="Proto.t('version')"></span></div>
      </aside>
      <main class="workspace" id="workspace"><div class="content"></div></main>`;
    shell.querySelector('.content').append(content);
    document.body.prepend(shell);
    document.body.insertAdjacentHTML('beforeend', `
      <div class="backdrop" id="drawer-backdrop" x-data="pmShell" :hidden="wide || !open" @click="dismissDrawer()" hidden></div>
      <div class="popover user-menu" id="user-menu" popover role="menu" x-data="pmShell" :aria-label="Proto.t('userMenu')" @toggle="menuToggled($event)" @keydown="menuKeydown($event)">
        <div class="menu-user"><span class="menu-user-name" id="menu-user-name" x-text="Proto.currentUser().displayName"></span><span class="menu-user-role" id="menu-user-role" x-text="Proto.t(Proto.currentUser().role)"></span></div>
        <div class="menu-divider" role="separator"></div>
        <a class="menu-item" role="menuitem" href="../administration/index.html#profile"><svg x-icon="profile"></svg><span x-text="Proto.t('profile')"></span></a>
        <button class="menu-item" type="button" role="menuitemcheckbox" id="dark-mode" :aria-checked="String(Proto.prefs.dark)" @click="Proto.savePrefs({ dark: !Proto.prefs.dark })"><svg x-icon="moon"></svg><span x-text="Proto.t('darkMode')"></span><span class="switch" aria-hidden="true"></span></button>
        <a class="menu-item" role="menuitem" href="../login/index.html?signedout=1"><svg x-icon="signout"></svg><span x-text="Proto.t('signOut')"></span></a>
      </div>`);
    wideViewport.addEventListener('change', () => {
      navigation.wideMedia = wideViewport.matches;
      navigation.temporary = false;
    });
  }

  // ---------- Review panel (review tooling, not part of the design) ----------
  let review;

  function reviewConfig() {
    const prefs = state.prefs;
    const folder = location.pathname.split('/').slice(-2, -1)[0];
    const view = REVIEW_VIEWS[folder] ?? { title: document.title, wireframes: [], notes: [] };
    const choice = (name, label, group, value, entries) => ({ name, label, group, type: 'select', value, options: entries.map(([optionValue, optionLabel]) => ({ value: optionValue, label: optionLabel })) });
    const states = options.states ?? [];
    const controls = [
      choice('language', 'Language', 'Settings', prefs.language, [['en', 'English'], ['de', 'Deutsch']]),
      choice('theme', 'Theme', 'Settings', prefs.dark ? 'dark' : 'light', [['light', 'Light'], ['dark', 'Dark']])
    ];

    if (shell) {
      controls.push(
        choice('user', 'Signed in as', 'Settings', prefs.user, [['mara', 'Manager (Mara)'], ['emma', 'Member (Emma)']]),
        choice('layout', 'Navigation', 'Settings', prefs.layout, [['auto', 'Auto'], ['compact', 'Compact'], ['wide', 'Wide']])
      );
    }

    if (states.length) {
      controls.push({ name: 'viewState', label: 'Preview scenario', group: 'States', type: 'select', value: prefs.viewState, options: states });
    }

    controls.push(
      { name: 'failNext', label: 'Next save fails', group: 'States', type: 'checkbox', value: prefs.failNext },
      { name: 'reset', label: 'Reset prototype data', group: 'States', type: 'button' }
    );
    const link = (label, path) => ({ label, href: new URL(path, runtimeUrl).href });
    return {
      title: view.title,
      controls,
      notes: [...view.notes, REVIEW_NOTE],
      links: [
        ...view.wireframes.map(path => link(`Wireframe: ${path.split('/').pop()}`, `../../wireframes/${path}`)),
        link('Prototype README', '../README.md'),
        link('Approval register', '../../approvals.md')
      ]
    };
  }

  function changeReview(name, value) {
    if (name === 'reset') {
      localStorage.removeItem(DATA_KEY);
      state.data = seed();
      refreshView();
      toast('Prototype data reset.', 'info');
      return;
    }

    if (name === 'layout') {
      navigation.temporary = false;
    }

    savePrefs(name === 'theme' ? { dark: value === 'dark' } : { [name]: value });
  }

  // Runs as an Alpine effect, so it must read the configuration even before the panel has loaded.
  function refreshReview() {
    const config = reviewConfig();
    review?.update({ ...config, onChange: changeReview });
  }

  // Every page owns its shell, so it hosts its own panel; the integrated entry is a chrome-less frame.
  function loadReview() {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = new URL('prototype-review.css', runtimeUrl).href;
    document.head.append(style);
    const script = document.createElement('script');
    script.src = new URL('prototype-review.js', runtimeUrl).href;
    script.onload = () => {
      review = window.PrototypeReview.register({ ...reviewConfig(), onChange: changeReview });
    };
    document.head.append(script);
  }

  function applyDocument() {
    document.documentElement.lang = state.prefs.language;
    document.documentElement.dataset.theme = state.prefs.dark ? 'dark' : 'light';

    if (options.title) {
      document.title = `${t(options.title)} – POCKET MONkEY`;
    }
  }

  // ---------- Alpine.js integration ----------
  function registerDirectives(Alpine) {
    // x-icon="name" uses a literal icon name; any other value is evaluated as an expression.
    Alpine.directive('icon', (el, { expression }, { evaluateLater, effect }) => {
      const apply = name => {
        el.setAttribute('class', el.getAttribute('class') || 'icon');
        el.setAttribute('aria-hidden', 'true');
        el.setAttribute('viewBox', '0 0 24 24');
        el.innerHTML = ICONS[name] ?? '';
      };

      if (ICONS[expression]) {
        apply(expression);
        return;
      }

      const read = evaluateLater(expression);
      effect(() => read(apply));
    });

    // x-amount="minor": signed, colored amount text from integer cents.
    Alpine.directive('amount', (el, { expression }, { evaluateLater, effect }) => {
      const read = evaluateLater(expression);
      effect(() => read(minor => {
        const value = money(minor);
        el.classList.remove('amount-positive', 'amount-negative', 'amount-zero', 'muted');
        el.classList.add(value.cls);
        el.textContent = value.text;
      }));
    });

    // x-avatar="item": image or initial inside an .avatar element.
    Alpine.directive('avatar', (el, { expression }, { evaluateLater, effect }) => {
      const read = evaluateLater(expression);
      el.setAttribute('aria-hidden', 'true');
      effect(() => read(item => {
        el.innerHTML = item ? avatarContent(item) : '';
      }));
    });

    // x-field-error="message": accessible error below an input inside .field; empty clears it.
    Alpine.directive('field-error', (el, { expression }, { evaluateLater, effect }) => {
      const read = evaluateLater(expression);
      effect(() => read(message => fieldError(el, message)));
    });
  }

  function startAlpine() {
    document.addEventListener('alpine:init', () => {
      const Alpine = window.Alpine;
      state = Alpine.reactive(state);
      navigation = Alpine.reactive(navigation);
      registerDirectives(Alpine);
      Alpine.data('pmShell', shellScope);
      Alpine.data('view', () => {
        const component = options.view();
        const initialize = component.init;
        component.init = function () {
          pageView = this;
          initialize?.call(this);
        };
        return component;
      });
      Alpine.effect(applyDocument);
      Alpine.effect(refreshReview);
    }, { once: true });
    const script = document.createElement('script');
    script.src = new URL('vendor/alpinejs/alpine.min.js', runtimeUrl).href;
    document.head.append(script);
  }

  function refreshView() {
    pageView?.refresh?.();
  }

  // config: { view: () => component, title, active, states, strings, shell }; the page root receives x-data="view".
  function init(config) {
    options = config;
    pageStrings = { en: {}, de: {}, ...config.strings };
    document.getElementById('view').setAttribute('x-data', 'view');

    if (config.shell !== false) {
      buildShell();
    }

    applyDocument();
    startAlpine();
    loadReview();
  }

  window.Proto = {
    init, t, esc, icon, avatar, money, amountHtml, parseAmount, date, businessMonth, balance, clone, allowanceStatus, request, toast, dialog, fieldError, openAbout,
    get prefs() { return state.prefs; }, savePrefs, get data() { return state.data; }, saveData, currentUser, isManager, account, accountsByName, archivedAccountsByName, membersForAccount, now: () => new Date(TODAY), render: refreshView
  };
})();
