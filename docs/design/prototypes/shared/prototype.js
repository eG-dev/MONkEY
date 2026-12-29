// Shared click-prototype runtime: preferences, fictional data, formatting, dialogs, and the application shell.
// Views are Alpine.js components; preferences and data are reactive once Alpine starts.
(() => {
  const runtimeUrl = document.currentScript.src;
  let aboutLoader;
  const demo = window.PocketMonkeyDemo;
  const STORAGE_NAMESPACE = demo ? 'pocket-monkey-demo' : 'pocket-monkey-prototype';
  const PREFS_KEY = `${STORAGE_NAMESPACE}-preferences`;
  const DATA_KEY = `${STORAGE_NAMESPACE}-data`;
  const TODAY = new Date('2026-10-10T12:00:00+02:00');
  const TIME_ZONE = 'Europe/Berlin';
  const CURRENCY = 'EUR';
  const CURRENCY_SYMBOL = { EUR: '€', USD: '$' }[CURRENCY];
  const ICONS = {
    menu: 'Menu', overview: 'LayoutDashboard', wallet: 'Wallet', administration: 'Wrench',
    user: 'CircleUserRound', profile: 'UserRound', moon: 'Moon', sun: 'Sun', monitor: 'Monitor', settings: 'Settings',
    close: 'X', signout: 'LogOut', plus: 'Plus', github: 'CodeXml', minus: 'Minus',
    delete: 'Trash2', pencil: 'Pencil', back: 'ArrowLeft', forward: 'ArrowRight',
    refresh: 'RefreshCw', right: 'ChevronRight', left: 'ChevronLeft', more: 'Ellipsis',
    info: 'Info', error: 'CircleAlert', success: 'CircleCheck', warning: 'TriangleAlert',
    copy: 'Copy', key: 'KeyRound', 'square-asterisk': 'SquareAsterisk', calendar: 'Calendar'
  };

  const shellStrings = {
    en: {
      overview: 'Overview', accounts: 'Accounts', administration: 'Administration', about: 'About', aboutUnavailable: 'About could not be opened. Please try again.', profile: 'Profile', darkMode: 'Dark mode', signOut: 'Sign out',
      Manager: 'Manager', Member: 'Member', version: 'Version 1.1.0', mainNavigation: 'Main navigation', drawer: 'Navigation', userMenu: 'User menu',
      showNavigation: 'Show navigation', hideNavigation: 'Hide navigation', close: 'Close', cancel: 'Cancel', save: 'Save', saving: 'Saving…',
      tryAgain: 'Try again', saveFailed: 'This could not be saved. Your input is kept; please try again.', required: 'This field is required.',
      notInitialized: 'Not initialized', automatic: 'Automatic', accountNotFound: 'Account not found.'
    },
    de: {
      overview: 'Übersicht', accounts: 'Konten', administration: 'Verwaltung', about: 'Info', aboutUnavailable: 'Info konnte nicht geöffnet werden. Bitte versuche es erneut.', profile: 'Profil', darkMode: 'Dunkler Modus', signOut: 'Abmelden',
      Manager: 'Manager', Member: 'Mitglied', version: 'Version 1.1.0', mainNavigation: 'Hauptnavigation', drawer: 'Navigation', userMenu: 'Benutzermenü',
      showNavigation: 'Navigation anzeigen', hideNavigation: 'Navigation ausblenden', close: 'Schließen', cancel: 'Abbrechen', save: 'Speichern', saving: 'Wird gespeichert…',
      tryAgain: 'Erneut versuchen', saveFailed: 'Das konnte nicht gespeichert werden. Deine Eingaben bleiben erhalten; bitte versuche es erneut.', required: 'Dieses Feld ist erforderlich.',
      notInitialized: 'Nicht initialisiert', automatic: 'Automatisch', accountNotFound: 'Konto nicht gefunden.'
    }
  };

  // Review-panel context per prototype folder; paths are relative to this runtime.
  const REVIEW_VIEWS = {
    'accounts-overview': { title: 'Overview', notes: ['Account cards with balances and allowance status. Members see only their assigned active accounts.'] },
    accounts: { title: 'Accounts', notes: ['Manager account management, including retired accounts and deletion.'] },
    'account-details': { title: 'Account details', notes: ['Balance, transactions, allowance and assigned Members. Select an account with ?account=<id>.'] },
    administration: { title: 'Administration', notes: ['Profile for everyone; Users for Managers. Member account assignments are managed in Accounts and Account details.'] },
    'application-shell': { title: 'Application shell', notes: ['Header, navigation drawer and user menu around an empty content area.'] },
    login: { title: 'Login', notes: ['Every fictional user signs in with pocket-monkey: emma (Member), mara (Manager), charlotte (must change password). Five wrong passwords lock sign-in; add ?expired=1 for an expired session.', 'Setup is simulated: it does not create a user or retain the entered password. Use the existing sample credentials after setup.'] },
    about: { title: 'About', notes: ['Hosts the shared About dialog. Release/source URLs and dependency entries are illustrative.', 'Legal wording and notice coverage require separate review.'] }
  };
  const REVIEW_NOTE = 'Fictional local-storage data with the business date fixed to 10 Oct 2026. The prototype illustrates behavior; it enforces no security.';

  const defaults = { language: demo?.language ?? 'en', dark: matchMedia('(prefers-color-scheme: dark)').matches, layout: 'auto', user: 'mara', viewState: 'normal', failNext: false };
  const seed = () => {
    const value = window.PROTO_SEED();

    for (const user of value.users) {
      user.accountIds ??= [];
    }

    return value;
  };
  const stored = JSON.parse(localStorage.getItem(DATA_KEY) || 'null');
  let pageView;

  if (stored) {
    // Keep saved links and assignments stable; only replace unchanged sample names.
    const examples = seed();
    const previousNames = { lena: 'Lena', noah: 'Noah', paul: 'Paul' };
    for (const group of ['accounts', 'users']) {
      const name = group === 'accounts' ? 'name' : 'displayName';
      for (const item of stored[group] ?? []) {
        const example = examples[group].find(entry => entry.id === item.id);
        if (!example) {
          continue;
        }
        if (previousNames[item.id] === item[name]) {
          item[name] = example[name];
        }
        if (group === 'users' && item.username === item.id && !stored.users.some(user => user.username === example.username)) {
          item.username = example.username;
        }
        // Preserve uploads and explicit removals (null).
        if (item.image === undefined || item.image?.startsWith('../../assets/images/')) {
          item.image = example.image;
        }
      }
    }
  }

  for (const user of stored?.users ?? []) {
    user.accountIds ??= [];
  }

  const savedPrefs = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
  // Older profiles stored only a light/dark choice. New profiles follow the device.
  const system = savedPrefs.system ?? (savedPrefs.dark === undefined);
  // Replaced by its reactive proxy on alpine:init; helpers always read through it.
  let state = { prefs: { ...defaults, ...savedPrefs, system }, data: stored || seed() };
  let pageStrings = { en: {}, de: {} };
  let options = {};

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const iconElement = (name, cls = 'icon') => {
    const node = window.lucide?.icons[ICONS[name]];

    if (!node) {
      throw new Error(`Unknown prototype icon or missing local Lucide bundle: ${name}`);
    }

    return window.lucide.createElement(node, { class: cls, 'aria-hidden': 'true' });
  };
  const icon = (name, cls = 'icon') => iconElement(name, cls).outerHTML;
  const locale = () => state.prefs.language === 'de' ? 'de-DE' : 'en-US';

  function t(key, params = {}) {
    const language = state.prefs.language;
    const text = pageStrings[language][key] ?? shellStrings[language][key] ?? pageStrings.en[key] ?? shellStrings.en[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
  }

  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  if (state.prefs.system) {
    state.prefs.dark = systemTheme.matches;
  }
  systemTheme.addEventListener('change', event => {
    if (state.prefs.system) {
      savePrefs({ system: true, dark: event.matches });
    }
  });

  function savePrefs(changes) {
    if ('dark' in changes && !('system' in changes)) {
      changes.system = false;
    }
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
    return { text: `${sign}${number}\u00a0${CURRENCY_SYMBOL}`, cls: minor > 0 ? 'amount-positive' : minor < 0 ? 'amount-negative' : 'amount-zero' };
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

  function allowanceSummary(item, compact = false) {
    const german = state.prefs.language === 'de';
    if (balance(item) === null) {
      return compact ? '<span class="muted">—</span>' : t('openingMissing');
    }

    const status = allowanceStatus(item);
    if (!compact && status.configured && !status.credited && status.failed) {
      return t('creditFailed');
    }

    const scheduled = item.allowanceScheduled;
    if (scheduled && (scheduled.enabled || status.configured)) {
      const month = new Intl.DateTimeFormat(locale(), { month: 'long', timeZone: 'UTC' })
        .format(new Date((scheduled.effectiveMonth ?? '2026-11') + '-01T00:00:00Z'));

      if (!scheduled.enabled) {
        return (german ? 'Kein Taschengeld ab ' : 'No allowance from ') + month;
      }

      const frequency = compact ? '' : german ? ' pro Monat' : ' per month';
      return amountHtml(scheduled.amount) + frequency + (german ? ' ab ' : ' from ') + month;
    }

    if (!status.configured) {
      return compact ? '<span class="muted">—</span>' : t('noAllowance');
    }

    const frequency = german ? ' pro Monat' : ' per month';
    return amountHtml(status.amount) + (compact ? `<span class="allowance-frequency">${frequency}</span>` : frequency);
  }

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
      if (window.PROTO_ABOUT) {
        window.PROTO_ABOUT.open();
        return;
      }
      aboutLoader ??= Promise.all(['about.js'].map(file => new Promise((resolve, reject) => {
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
          <a href="../accounts/index.html" id="accounts-navigation" data-nav="accounts" data-manager :hidden="!Proto.isManager()" :aria-current="current('accounts')"><svg x-icon="wallet"></svg><span x-text="Proto.t('accounts')"></span></a>
          <div class="navigation-footer">
            <a class="administration" href="../administration/index.html" data-nav="administration" :aria-current="current('administration')"><svg x-icon="administration"></svg><span x-text="Proto.t('administration')"></span></a>
            <button class="about-navigation" type="button" data-about aria-haspopup="dialog"><svg x-icon="info"></svg><span x-text="Proto.t('about')"></span></button>
          </div>
        </nav>
        <div class="application-info"><a class="application-name" href="https://github.com/eG-dev/MONkEY" target="_blank" rel="noopener noreferrer">POCKET MONkEY <svg x-icon="github"></svg></a><span class="application-version" x-text="Proto.t('version')"></span></div>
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
    const view = REVIEW_VIEWS[folder] ?? { title: document.title, notes: [] };
    const choice = (name, label, group, value, entries) => ({ name, label, group, type: 'select', value, options: entries.map(([optionValue, optionLabel, conditions]) => ({ value: optionValue, label: optionLabel, conditions })) });
    const states = options.states ?? [];
    const controls = [
      choice('language', 'Language', 'Settings', prefs.language, [['en', 'English'], ['de', 'Deutsch']]),
      choice('theme', 'Theme', 'Settings', prefs.dark ? 'dark' : 'light', [['light', 'Light'], ['dark', 'Dark']])
    ];

    if (shell) {
      controls.push(
        choice('user', 'Signed in as', 'Settings', prefs.user, [['mara', 'Manager (Mara)', ['role: manager']], ['emma', 'Member (Emma)', ['role: member']]]),
        choice('layout', 'Navigation', 'Settings', prefs.layout, [['auto', 'Auto'], ['compact', 'Compact'], ['wide', 'Wide']])
      );
    }

    if (states.length) {
      controls.push({ name: 'viewState', label: 'Preview scenario', group: 'States', type: 'select', value: prefs.viewState, options: states });
    }

    controls.push(
      { name: 'failNext', label: 'Next save fails', group: 'States', section: 'Failure simulation', type: 'checkbox', value: prefs.failNext },
      { name: 'reset', label: 'Reset prototype data', group: 'States', type: 'button' }
    );
    const link = (label, path) => ({ label, href: new URL(path, runtimeUrl).href });
    return {
      title: view.title,
      controls,
      notes: [...view.notes, REVIEW_NOTE],
      links: [
        link('Prototype README', '../README.md'),
        link('Design index', '../../README.md')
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

  // Read reactive settings now, then resolve note targets after Alpine updates the view.
  function refreshReview() {
    const config = reviewConfig();
    window.Alpine.nextTick(() => review?.update({ ...config, onChange: changeReview }));
  }

  // Every page owns its shell, so it hosts its own panel; the integrated entry is a chrome-less frame.
  function loadReview() {
    review = window.PrototypeReview.register({ ...reviewConfig(), onChange: changeReview });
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
        el.replaceChildren(...iconElement(name).childNodes);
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
      if (!demo) {
        Alpine.effect(refreshReview);
      }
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
    if (demo) {
      demo.mount(() => {
        localStorage.removeItem(DATA_KEY);
        localStorage.removeItem(PREFS_KEY);
      });
    } else {
      loadReview();
    }
  }

  window.Proto = {
    init, t, esc, icon, avatar, money, amountHtml, parseAmount, date, businessMonth, balance, clone, allowanceStatus, allowanceSummary, request, toast, dialog, fieldError, openAbout, currencySymbol: CURRENCY_SYMBOL,
    get prefs() { return state.prefs; }, savePrefs, get data() { return state.data; }, saveData, currentUser, isManager, account, accountsByName, archivedAccountsByName, membersForAccount, now: () => new Date(TODAY), render: refreshView
  };
})();
