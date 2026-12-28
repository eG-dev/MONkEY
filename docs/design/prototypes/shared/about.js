(() => {
  const assetUrl = document.currentScript.src;
  const licenseUrl = new URL('../../../../LICENSE', assetUrl).href;
  const noticesUrl = new URL('../../../../THIRD-PARTY-NOTICES.txt', assetUrl).href;
  const logoUrl = new URL('../../assets/images/monkey_face.png', assetUrl).href;
  const strings = {
    en: {
      description: 'Manage pocket money for your family and keep track of balances and transactions together.',
      build: 'Build details', view: 'View', package: 'Package', version: 'Version', licenseName: 'License', all: 'All licenses',
      overview: 'Overview', license: 'Project license', notices: 'Third-party notices', legal: 'Legal information',
      revision: 'Source revision: [review build]', repository: 'GitHub project', source: 'Source for this version',
      sourcePending: 'Repository and release-source URLs are pending.', projectLicense: 'Project license',


      snapshot: 'Snapshot date: [placeholder]', openNotices: 'Open third-party notices',
      search: 'Search components', count: 'Matching components: {count}', noResults: 'No matching components.',
      licensePending: 'Unknown license',
      legalContext: 'Placeholder legal information.',
      operator: 'Operator responsibilities', warranty: 'Warranty and liability', privacy: 'Privacy information',
      operatorText: 'Placeholder for a brief operator-responsibility summary.',
      warrantyText: 'Placeholder for a brief warranty and liability summary.',
      privacyText: 'Placeholder for a brief privacy summary.'
    },
    de: {
      description: 'Taschengeld für die Familie verwalten und gemeinsam den Überblick über Kontostände und Buchungen behalten.',
      build: 'Build-Details', view: 'Ansehen', package: 'Paket', version: 'Version', licenseName: 'Lizenz', all: 'Alle Lizenzen',
      overview: 'Übersicht', license: 'Projektlizenz', notices: 'Drittanbieterhinweise', legal: 'Rechtliche Hinweise',
      revision: 'Quellcode-Revision: [Prüfversion]', repository: 'GitHub-Projekt', source: 'Quellcode dieser Version',
      sourcePending: 'Repository- und versionsbezogene Quellcode-URLs stehen noch nicht fest.', projectLicense: 'Projektlizenz',


      snapshot: 'Snapshot-Datum: [Platzhalter]', openNotices: 'Drittanbieterhinweise öffnen',
      search: 'Komponenten suchen', count: 'Passende Komponenten: {count}', noResults: 'Keine passenden Komponenten.',
      licensePending: 'Lizenz unbekannt',
      legalContext: 'Platzhalter für rechtliche Hinweise.',
      operator: 'Verantwortlichkeiten des Betreibers', warranty: 'Gewährleistung und Haftung', privacy: 'Datenschutzhinweise',
      operatorText: 'Platzhalter für eine kurze Zusammenfassung der Verantwortung des Betreibers.',
      warrantyText: 'Platzhalter für eine kurze Zusammenfassung zu Gewährleistung und Haftung.',
      privacyText: 'Platzhalter für eine kurze Zusammenfassung der Datenschutzhinweise.'
    }
  };
  const components = [
    { id: 'example-ui', name: '@example/ui-package', version: '[version]', license: '[license]' },
    { id: 'example-data', name: '@example/database-provider', version: '[version]', license: null },
    { id: 'example-build', name: 'Example build tool', version: '[version]', license: '[license]' }
  ];
  let activeDialog;
  let template;

  function text(key, params = {}) {
    return strings[Proto.prefs.language][key].replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
  }

  function memberMetadata(member) {
    return `${member.version} \u00b7 ${member.license ?? text('licensePending')}`;
  }

  function createTemplate() {
    if (template) {
      return;
    }

    template = document.createElement('template');
    template.id = 'about-template';
    template.innerHTML = `<div class="about-content">
      <div class="about-brand">
        <img :src="logoUrl" alt="">
        <h2>POCKET MONkEY</h2>
        <p x-text="text('description')"></p>
      </div>
      <div class="about-links">
        <div x-text="Proto.t('version')"></div>
        <a href="https://github.com/eG-dev/MONkEY" target="_blank" rel="noopener noreferrer">
          <span x-text="text('repository')"></span><span>eG-dev/MONkEY</span>
        </a>
        <a :href="licenseUrl" target="_blank" rel="noopener">
          <span x-text="text('projectLicense')"></span><span>AGPL-3.0-only</span>
        </a>
        <template x-for="page in demo ? [] : ['notices', 'legal']" :key="page">
          <a :id="'about-' + page" :href="aboutUrl + '?page=' + page" target="_blank" rel="noopener">
            <span x-text="text(page)"></span><span x-text="text('view')"></span>
          </a>
        </template>
        <template x-for="link in demoLinks" :key="link.href">
          <a :href="link.href" target="_blank" rel="noopener">
            <span x-text="link.name"></span><span x-text="text('view')"></span>
          </a>
        </template>
      </div>
      <details x-show="!demo">
        <summary x-text="text('build')"></summary>
        <p x-text="text('revision')"></p>
        <p class="hint" x-text="text('sourcePending')"></p>
      </details>
    </div>`;
    document.body.append(template);
  }

  function createScope() {
    return {
      demo: !!window.PocketMonkeyDemo,
      demoLinks: window.PocketMonkeyDemo?.licenses ?? [],
      aboutUrl: new URL('../about/index.html', assetUrl).href,
      page: new URLSearchParams(location.search).get('page'),
      license: '',
      licenses: [...new Set(components.map(item => item.license ?? text('licensePending')))],
      logoUrl,
      licenseUrl,
      noticesUrl,
      search: '',
      text,
      memberMetadata,
      get filteredComponents() {
        const query = this.search.trim().toLocaleLowerCase(Proto.prefs.language);
        return components.filter(component => {
          const label = component.license ?? text('licensePending');
          return (!this.license || label === this.license)
            && [component.name, memberMetadata(component)].join(' ').toLocaleLowerCase(Proto.prefs.language).includes(query);
        });
      },
      get legalSections() {
        return ['operator', 'warranty', 'privacy'].map(name => ({
          id: name,
          title: text(name),
          paragraphs: text(`${name}Text`).split('\n\n')
        }));
      }
    };
  }

  function open() {
    if (activeDialog?.open) {
      activeDialog.querySelector('[data-close]').focus();
      return;
    }

    createTemplate();
    const opener = document.activeElement;
    activeDialog = Proto.dialog({
      title: Proto.t('about'),
      template: 'about-template',
      scope: createScope(),
      onClose: () => {
        activeDialog = null;
        opener?.scrollIntoView({ block: 'nearest' });
      }
    });
    activeDialog.classList.add('about-dialog');
    activeDialog.setAttribute('aria-modal', 'true');
    activeDialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        activeDialog.close();
      }
    });
    activeDialog.querySelector('[data-close]').focus();
  }
  window.PROTO_ABOUT = { open, createScope };
})();
