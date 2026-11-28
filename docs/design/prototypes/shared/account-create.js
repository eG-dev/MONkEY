// Shared simulated account-creation dialog for Overview and Accounts.
window.PMAccountCreate = {
  strings: {
    en: { create: 'Create account', name: 'Name', nameHint: '1–40 characters, unique', nameInvalid: 'Enter a name with 1–40 characters.', nameTaken: 'An account with this name already exists.' },
    de: { create: 'Konto anlegen', name: 'Name', nameHint: '1–40 Zeichen, eindeutig', nameInvalid: 'Einen Namen mit 1–40 Zeichen eingeben.', nameTaken: 'Ein Konto mit diesem Namen existiert bereits.' }
  },

  open(onCreated) {
    const editor = PM.dialog({
      title: PM.t('create'),
      body: `<form class="form" id="account-form" novalidate>
        <div class="field"><label for="account-name">${PM.esc(PM.t('name'))}</label><input class="input" id="account-name" maxlength="40" autocomplete="off"><span class="hint">${PM.esc(PM.t('nameHint'))}</span></div>
      </form>`,
      footer: `<button class="button button-secondary" type="button" data-close>${PM.esc(PM.t('cancel'))}</button><button class="button button-primary" type="submit" form="account-form" id="account-save">${PM.esc(PM.t('create'))}</button>`
    });
    const input = editor.querySelector('#account-name');
    const save = editor.querySelector('#account-save');
    input.focus();
    editor.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault();
      const name = input.value.trim();
      const taken = PM.data.accounts.some(item => item.name.toLowerCase() === name.toLowerCase());

      if (!PM.fieldError(input, !name || name.length > 40 ? PM.t('nameInvalid') : taken ? PM.t('nameTaken') : '')) {
        input.focus();
        return;
      }

      save.disabled = true;
      save.textContent = PM.t('saving');
      editor.querySelector('.message')?.remove();

      try {
        await PM.request();
      } catch {
        editor.querySelector('.dialog-body').insertAdjacentHTML('afterbegin', `<div class="message message-error" role="alert">${PM.icon('error')}<div class="message-body">${PM.esc(PM.t('saveFailed'))}</div></div>`);
        save.disabled = false;
        save.textContent = PM.t('create');
        return;
      }

      const account = { id: `account-${Date.now()}`, name, allowance: { enabled: false, amount: 0 }, history: [] };
      PM.data.accounts.push(account);
      PM.saveData();
      editor.close();
      onCreated(account);
    });
  }
};
