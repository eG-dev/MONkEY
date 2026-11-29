// Shared simulated account-creation dialog for Overview and Accounts.
window.PMAccountCreate = {
  strings: {
    en: { create: 'Create account', name: 'Name', nameHint: '1–40 characters, unique', nameInvalid: 'Enter a name with 1–40 characters.', nameTaken: 'An account with this name already exists.' },
    de: { create: 'Konto anlegen', name: 'Name', nameHint: '1–40 Zeichen, eindeutig', nameInvalid: 'Einen Namen mit 1–40 Zeichen eingeben.', nameTaken: 'Ein Konto mit diesem Namen existiert bereits.' }
  },

  open(onCreated) {
    let template = document.getElementById('account-create-template');

    if (!template) {
      template = document.createElement('template');
      template.id = 'account-create-template';
      template.innerHTML = `<form class="form" id="account-form" @submit.prevent="submit" novalidate>
        <div class="field"><label for="account-name">${Proto.esc(Proto.t('name'))}</label><input class="input" id="account-name" x-ref="name" x-model="name" x-field-error="error" maxlength="40" autocomplete="off"><span class="hint">${Proto.esc(Proto.t('nameHint'))}</span></div>
        <footer data-dialog-footer>
          <button class="button button-secondary" type="button" data-close>${Proto.esc(Proto.t('cancel'))}</button>
          <button class="button button-primary" type="submit" form="account-form" id="account-save" :disabled="saving" x-text="Proto.t(saving ? 'saving' : 'create')"></button>
        </footer>
      </form>`;
      document.body.append(template);
    }

    const editor = Proto.dialog({
      title: Proto.t('create'),
      template: 'account-create-template',
      scope: {
        name: '',
        error: '',
        saving: false,
        async submit() {
          const name = this.name.trim();
          const taken = Proto.data.accounts.some(item => item.name.toLowerCase() === name.toLowerCase());
          this.error = !name || name.length > 40 ? Proto.t('nameInvalid') : taken ? Proto.t('nameTaken') : '';

          if (this.error) {
            this.$refs.name.focus();
            return;
          }

          this.saving = true;

          try {
            await Proto.request();
          } catch {
            this.error = Proto.t('saveFailed');
            this.saving = false;
            return;
          }

          const account = { id: `account-${Date.now()}`, name, allowance: { enabled: false, amount: 0 }, history: [] };
          Proto.data.accounts.push(account);
          Proto.saveData();
          this.close();
          onCreated(account);
        }
      }
    });

    editor.querySelector('#account-name').focus();
  }
};
