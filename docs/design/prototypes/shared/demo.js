// Loaded only in the public Pages package, in place of the design review tools.
// The script URL carries the revision of the HTML, even when that HTML was cached.
async function checkDemoRevision(scriptUrl) {
  const revision = new URL(scriptUrl).searchParams.get('v');
  if (!revision || location.protocol === 'file:') {
    return;
  }

  try {
    const url = new URL('revision.txt', scriptUrl);
    url.searchParams.set('check', Date.now());
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
    if (!response.ok) {
      return;
    }

    const latest = (await response.text()).trim();
    const page = new URL(location.href);
    if (/^[a-f0-9]{32,40}$/.test(latest) && latest !== revision && page.searchParams.get('v') !== latest) {
      page.searchParams.set('v', latest);
      location.replace(page);
    }
  } catch {
    // A failed freshness check must not block a working demo.
  }
}

checkDemoRevision(document.currentScript.src);

window.PocketMonkeyDemo = {
  language: /^de\b/i.test(navigator.language) ? 'de' : 'en',
  licenses: [
    { name: 'Alpine.js · MIT', href: '../shared/vendor/alpinejs/LICENSE.md' },
    { name: 'Lucide · ISC / MIT', href: '../shared/vendor/lucide/LICENSE.txt' },
    { name: 'Roboto · SIL OFL', href: '../../assets/fonts/Roboto/OFL.txt' }
  ],
  mount(reset) {
    const strings = {
      en: {
        hint: 'Sample data · Changes stay in this browser.',
        role: 'Explore as', reset: 'Reset', language: 'Language',
        confirm: 'Discard your demo changes and restore the sample data?',
        start: 'Start demo'
      },
      de: {
        hint: 'Beispieldaten · Änderungen bleiben in diesem Browser.',
        role: 'Ansicht wechseln', reset: 'Zurücksetzen', language: 'Sprache',
        confirm: 'Demo-Änderungen verwerfen und Beispieldaten wiederherstellen?',
        start: 'Demo starten'
      }
    };
    const overview = '../accounts-overview/index.html';
    const signedOut = !document.querySelector('.shell');
    const bar = document.createElement('aside');
    bar.id = 'demo-bar';
    bar.setAttribute('aria-label', 'Demo');
    bar.setAttribute('x-data', 'demoBar');
    bar.innerHTML = `
      <div class="demo-info"><strong>Demo</strong><span x-text="labels.hint"></span></div>
      <select id="demo-user" :aria-label="labels.role" @change="switchUser($event.target.value)">
        <template x-if="signedOut"><option value="" x-text="labels.start"></option></template>
        <template x-for="user in users" :key="user.id">
          <option :value="user.id" :selected="!signedOut && user.id === Proto.currentUser().id"
            x-text="Proto.t(user.role) + ' · ' + user.displayName"></option>
        </template>
      </select>
      <select id="demo-language" :aria-label="labels.language" :value="Proto.prefs.language"
        @change="Proto.savePrefs({ language: $event.target.value })">
        <option value="de" lang="de">DE</option><option value="en" lang="en">EN</option>
      </select>
      <button id="demo-reset" type="button" @click="restore" :aria-label="labels.reset" :title="labels.reset">
        <svg x-icon="refresh"></svg><span x-text="labels.reset"></span>
      </button>
      <a href="https://github.com/eG-dev/MONkEY" target="_blank" rel="noopener noreferrer" aria-label="GitHub">
        <svg x-icon="github"></svg><span>GitHub</span>
      </a>`;

    document.addEventListener('alpine:init', () => {
      Alpine.data('demoBar', () => ({
        signedOut,
        get labels() {
          return strings[Proto.prefs.language];
        },
        get users() {
          return Proto.data.users.filter(user => user.status === 'active');
        },
        switchUser(user) {
          Proto.savePrefs({ user });
          location.replace(overview);
        },
        restore() {
          if (confirm(this.labels.confirm)) {
            reset();
            location.replace(overview);
          }
        }
      }));
    }, { once: true });

    document.body.prepend(bar);
    new ResizeObserver(() => {
      document.body.style.setProperty('--demo-height', bar.offsetHeight + 'px');
    }).observe(bar);
    window.addEventListener('pageshow', event => {
      if (event.persisted) {
        location.reload();
      }
    });
  }
};
