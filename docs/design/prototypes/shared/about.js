(() => {
  const assetUrl = document.currentScript.src;
  const licenseUrl = new URL('../../../../LICENSE', assetUrl).href;
  const noticesUrl = new URL('../../../../THIRD-PARTY-NOTICES.txt', assetUrl).href;
  const logoUrl = new URL('../../assets/images/monkey_face.png', assetUrl).href;
  const strings = {
    en: {
      overview: 'Overview', license: 'Project license', notices: 'Third-party notices', legal: 'Legal information',
      revision: 'Source revision: [review build]', repository: 'GitHub project', source: 'Source for this version',
      sourcePending: 'Repository and release-source URLs are pending.', projectLicense: 'Project license',
      licensePlaceholder: 'Placeholder for a brief license summary. Open the full license file for its text.',
      openLicense: 'Open full license file',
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
      overview: 'Übersicht', license: 'Projektlizenz', notices: 'Drittanbieterhinweise', legal: 'Rechtliche Hinweise',
      revision: 'Quellcode-Revision: [Prüfversion]', repository: 'GitHub-Projekt', source: 'Quellcode dieser Version',
      sourcePending: 'Repository- und versionsbezogene Quellcode-URLs stehen noch nicht fest.', projectLicense: 'Projektlizenz',
      licensePlaceholder: 'Platzhalter für eine kurze Lizenzzusammenfassung. Den vollständigen Text finden Sie in der Lizenzdatei.',
      openLicense: 'Vollständige Lizenzdatei öffnen',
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
  const tabNames = ['overview', 'license', 'notices', 'legal'];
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
    template.innerHTML = `<div>
      <div class="about-tabs" role="tablist" :aria-label="Proto.t('about')">
        <template x-for="(name, index) in tabNames" :key="name"><button type="button" role="tab" :id="'about-tab-' + name" :aria-controls="'about-panel-' + name" :aria-selected="String(activeTab === name)" :tabindex="activeTab === name ? 0 : -1" x-text="text(name)" @click="selectTab(name, true)" @keydown="tabKeydown($event, index)"></button></template>
      </div>
      <div class="about-content" x-ref="content">
        <div id="about-panel-overview" role="tabpanel" aria-labelledby="about-tab-overview" tabindex="0" x-show="activeTab === 'overview'">
          <section class="about-section" aria-labelledby="about-product"><div class="about-brand"><img :src="logoUrl" alt=""><h3 id="about-product">POCKET MONkEY</h3></div>
            <p class="muted"><span x-text="Proto.t('version')"></span> &middot; <span x-text="text('revision')"></span></p>
            <div class="about-links"><span role="link" aria-disabled="true"><svg x-icon="github"></svg><span x-text="text('repository')"></span></span><span role="link" aria-disabled="true"><svg x-icon="info"></svg><span x-text="text('source')"></span></span></div><p class="hint" x-text="text('sourcePending')"></p>
          </section>
        </div>
        <div id="about-panel-license" role="tabpanel" aria-labelledby="about-tab-license" tabindex="0" x-show="activeTab === 'license'">
          <section class="about-section" aria-labelledby="about-license-title"><h3 id="about-license-title"><span x-text="text('projectLicense')"></span> &middot; AGPL-3.0-only</h3>
            <a :href="licenseUrl" target="_blank" rel="noopener" x-text="text('openLicense')"></a>
            <p class="hint" id="about-license-placeholder" x-text="text('licensePlaceholder')"></p>
          </section>
        </div>
        <div id="about-panel-notices" role="tabpanel" aria-labelledby="about-tab-notices" tabindex="0" x-show="activeTab === 'notices'">
          <section class="about-section" aria-labelledby="about-notices-title"><h3 id="about-notices-title" x-text="text('notices')"></h3>
            <p class="hint" x-text="text('snapshot')"></p>
            <p><a id="about-notices-file" :href="noticesUrl" target="_blank" rel="noopener" x-text="text('openNotices')"></a></p>
            <div class="field about-search"><label for="about-search" x-text="text('search')"></label><input class="input" type="search" id="about-search" autocomplete="off" x-model="search"></div>
            <p class="hint about-results" id="about-search-status" role="status" aria-live="polite" x-text="text('count', { count: filteredComponents.length })"></p>
            <template x-if="filteredComponents.length">
              <div id="about-components">
                <template x-for="component in filteredComponents" :key="component.id">
                  <div class="about-notice" :data-component="component.id">
                    <p><strong x-text="component.name"></strong><span class="about-notice-meta" x-text="memberMetadata(component)"></span></p>
                  </div>
                </template>
              </div>
            </template>
            <div class="empty" x-show="!filteredComponents.length"><p x-text="text('noResults')"></p></div>
          </section>
        </div>
        <div id="about-panel-legal" role="tabpanel" aria-labelledby="about-tab-legal" tabindex="0" x-show="activeTab === 'legal'">
          <div class="message message-info"><svg x-icon="info"></svg><p class="message-body" x-text="text('legalContext')"></p></div>
          <template x-for="section in legalSections" :key="section.id"><section class="about-section" :aria-labelledby="'about-' + section.id"><h3 :id="'about-' + section.id" x-text="section.title"></h3><template x-for="(paragraph, index) in section.paragraphs" :key="index"><p x-text="paragraph"></p></template></section></template>
        </div>
      </div>
    </div>`;
    document.body.append(template);
  }

  function createScope() {
    return {
      tabNames,
      strings,
      components,
      logoUrl,
      licenseUrl,
      noticesUrl,
      activeTab: 'overview',
      search: '',
      text,
      memberMetadata,
      get filteredComponents() {
        const query = this.search.trim().toLocaleLowerCase(Proto.prefs.language);
        return components.filter(component => [component.name, memberMetadata(component)]
          .join(' ').toLocaleLowerCase(Proto.prefs.language).includes(query));
      },
      get legalSections() {
        return ['operator', 'warranty', 'privacy'].map(name => ({
          id: name,
          title: text(name),
          paragraphs: text(`${name}Text`).split('\n\n')
        }));
      },
      selectTab(name, focus = false) {
        this.activeTab = name;
        this.$nextTick(() => {
          document.querySelector('.about-dialog .about-content').scrollTop = 0;

          if (focus) {
            document.getElementById(`about-tab-${name}`).focus({ preventScroll: true });
          }
        });
      },
      tabKeydown(event, index) {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
          return;
        }

        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabNames.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabNames.length) % tabNames.length;
        this.selectTab(tabNames[next], true);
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

  window.PROTO_ABOUT = { open };
})();