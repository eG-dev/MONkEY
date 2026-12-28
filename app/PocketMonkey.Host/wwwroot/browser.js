window.monkey = {
    theme(preference) {
        const root = document.documentElement;
        root.dataset.themePreference = preference;
        root.dataset.theme = preference === 'system'
            ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
            : preference;
        return root.dataset.theme === 'dark';
    },
    language(language, reload = true) {
        document.cookie = 'monkey-language=' + language + '; Path=/; SameSite=Lax; Max-Age=31536000';
        document.documentElement.lang = language;
        if (reload) {
            location.reload();
        }
    },
    async send(path, method, payload) {
        const csrf = await fetch('/api/auth/csrf');
        const { token } = await csrf.json();
        const headers = { 'X-Monkey-CSRF': token };
        const image = payload instanceof Blob;
        if (!image) {
            headers['Content-Type'] = 'application/json';
        }
        const response = await fetch(path, { method, headers, body: image ? payload : JSON.stringify(payload) });
        if (response.ok && ['/api/auth/logout', '/api/auth/login', '/api/auth/password'].includes(path)) {
            sessionChanges?.postMessage('refresh');
        }

        const body = await response.json().catch(() => ({}));
        const code = body.code ?? ({401: 'unauthorized', 403: 'forbidden', 429: 'throttled'}[response.status] ?? 'unavailable');
        return {ok: response.ok, body, code};
    },
    show(id) {
        const dialog = document.getElementById(id);
        if (dialog && !dialog.open) {
            const trigger = document.activeElement;
            const observer = new MutationObserver(() => {
                if (!dialog.isConnected) {
                    observer.disconnect();
                    trigger?.focus();
                }
            });
            observer.observe(dialog.parentNode, { childList: true });
            dialog.showModal();
        }
    }
};
monkey.theme(document.documentElement.dataset.themePreference);
let activeLayout;
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (document.documentElement.dataset.themePreference === 'system') {
        const dark = monkey.theme('system');
        activeLayout?.invokeMethodAsync('SystemThemeChanged', dark);
    }
});

const desktop = matchMedia('(min-width: 1440px)');

monkey.observeLayout = layout => {
    activeLayout = layout;
    desktop.onchange = event => layout.invokeMethodAsync('SetWide', event.matches);
    return desktop.matches;
};

monkey.stopObservingLayout = () => {
    activeLayout = null;
    desktop.onchange = null;
};

monkey.focus = id => document.getElementById(id)?.focus();
monkey.closeMenus = () => document.querySelector('#shell-user-menu:popover-open')?.hidePopover();
matchMedia('(min-width: 600px)').addEventListener('change', monkey.closeMenus);

document.addEventListener('keydown', event => {
    const tab = event.target.closest('[role="tab"]');
    const group = tab?.closest('[role="tablist"]');

    if (!group || event.altKey || event.ctrlKey || event.metaKey) {
        return;
    }

    const tabs = [...group.querySelectorAll('[role="tab"]:enabled')];
    const index = tabs.indexOf(tab);
    const target = {
        Home: 0,
        End: tabs.length - 1,
        ArrowRight: (index + 1) % tabs.length,
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
    }[event.key];

    if (tabs[target]) {
        event.preventDefault();
        tabs[target].focus();
        tabs[target].click();
    }
});

const sessionChanges = typeof BroadcastChannel === 'function' ? new BroadcastChannel('monkey-session') : null;
sessionChanges?.addEventListener('message', () => location.reload());
