import { createBrowserAuthClient } from './auth.js';
import { icon } from './icons.js';

function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function installAuthUi({ openModal, closeModal, toast, onAfterAuth, onStateChange }) {
  let mode = 'login';
  let proceedToSetup = true;
  let busy = false;
  const auth = createBrowserAuthClient({
    onChange: (state, reason) => {
      renderAccountButton(state);
      onStateChange?.(state, reason);
    }
  });

  function displayLabel(state) {
    if (state.authenticated && state.user) return (state.user.displayName || state.user.username || 'Konto').slice(0, 18);
    return state.localOnly ? 'Lokal' : 'Anmelden';
  }

  function renderAccountButton(state = auth.snapshot()) {
    const btn = document.querySelector('#account-btn');
    const label = document.querySelector('#account-label');
    if (!btn || !label) return;
    label.textContent = displayLabel(state);
    btn.classList.toggle('is-authed', state.authenticated);
    btn.classList.toggle('is-local', !state.authenticated);
    btn.title = state.authenticated
      ? `Angemeldet als ${state.user.displayName || state.user.username} (World-Race-Konto) – Konto verwalten`
      : 'Anmelden oder Konto anlegen – gemeinsam mit World Race';
  }

  function setBusy(on) {
    busy = on;
    const modal = document.querySelector('.auth-gate-modal');
    if (!modal) return;
    modal.querySelectorAll('button, input').forEach(el => {
      if (el.closest('#auth-keep-banner')) return;
      el.disabled = on;
    });
    modal.classList.toggle('is-busy', on);
  }

  function showMessage(text, kind = 'error') {
    const box = document.querySelector('#auth-msg');
    if (!box) return;
    box.textContent = text || '';
    box.classList.toggle('show', Boolean(text));
    box.className = `auth-msg ${text ? 'show' : ''} ${kind}`;
    box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  }

  function applyModeUi(modal, nextMode) {
    mode = nextMode === 'register' ? 'register' : 'login';
    modal.querySelectorAll('[data-auth-mode]').forEach(btn => {
      const active = btn.dataset.authMode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    const reg = mode === 'register';
    modal.querySelector('#auth-display-wrap').hidden = !reg;
    modal.querySelector('#auth-confirm-wrap').hidden = !reg;
    modal.querySelector('#auth-passkey-register').hidden = !reg;
    const pass = modal.querySelector('#auth-password');
    pass.autocomplete = reg ? 'new-password' : 'current-password';
    const submit = modal.querySelector('#auth-submit');
    submit.innerHTML = reg
      ? `Konto registrieren ${icon('arrow', 17)}`
      : `Einloggen ${icon('arrow', 17)}`;
    submit.classList.toggle('auth-register-submit', reg);
    showMessage('', 'info');
  }

  async function runAuthTask(modal, fn, targetProceed = proceedToSetup) {
    if (busy) return;
    setBusy(true);
    showMessage('', 'info');
    try {
      await fn();
      closeModal(false);
      onAfterAuth?.(targetProceed, auth.snapshot());
    } catch (e) {
      const msg = e?.message ? String(e.message).replace(/^Error:\s*/i, '') : 'Anmeldung fehlgeschlagen. Bitte erneut versuchen.';
      showMessage(msg, 'error');
    } finally {
      setBusy(false);
    }
  }

  function openAuthGate({ initialMode = 'login', proceed = true } = {}) {
    mode = initialMode;
    proceedToSetup = proceed;
    const state = auth.snapshot();
    const existingBanner = state.authenticated ? `<div class="auth-existing" id="auth-keep-banner"><div><small>BEREITS ANGEMELDET</small><b>${esc(state.user.displayName || state.user.username)}</b><span>Gemeinsamer Account mit World Race</span></div><button type="button" class="btn primary tiny" id="auth-continue-btn">Weiter</button></div>` : '';
    const offlineNote = state.offline ? `<div class="auth-offline-note">Sitzung aus dem lokalen Speicher geladen – der Auth-Server war zuletzt nicht erreichbar.</div>` : '';

    openModal(`<div class="auth-banner">
      <div class="auth-brand-line"><span class="auth-brand-mark">worldeco</span><span class="auth-shared-pill">SHARED AUTH · WORLD RACE</span></div>
      <h2>Anmelden oder registrieren</h2>
      <p>Ein Benutzer für beide Spiele: Dein <b>World-Race-Konto</b> funktioniert hier mit denselben Zugangsdaten. Neue Registrierungen sind sofort auch auf World Race gültig.</p>
    </div>
    <div class="auth-body">
      ${existingBanner}
      ${offlineNote}
      <div class="auth-tabs" role="tablist" aria-label="Anmelden oder Registrieren">
        <button type="button" role="tab" data-auth-mode="login">Einloggen</button>
        <button type="button" role="tab" data-auth-mode="register">Registrieren</button>
      </div>
      <div class="auth-field"><label for="auth-username">Benutzername</label><input id="auth-username" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="24" placeholder="z. B. daniel_spieler" /></div>
      <div class="auth-field" id="auth-display-wrap" hidden><label for="auth-displayname">Anzeigename <span>(optional)</span></label><input id="auth-displayname" type="text" maxlength="24" placeholder="Wird auch in World Race angezeigt" /></div>
      <div class="auth-field"><label for="auth-password">Passwort</label><input id="auth-password" type="password" autocomplete="current-password" maxlength="128" placeholder="Mindestens 6 Zeichen" /></div>
      <div class="auth-field" id="auth-confirm-wrap" hidden><label for="auth-password2">Passwort wiederholen</label><input id="auth-password2" type="password" autocomplete="new-password" maxlength="128" placeholder="Passwort erneut eingeben" /></div>
      <button type="button" class="btn primary auth-submit-btn" id="auth-submit">Einloggen</button>
      <div class="auth-divider"><span>oder mit Passkey / Face ID</span></div>
      <div class="auth-passkey-grid">
        <button type="button" class="btn secondary" id="auth-passkey-login">${icon('lock', 16)} Passkey Login</button>
        <button type="button" class="btn secondary" id="auth-passkey-register" hidden>${icon('plus', 16)} Neuen Passkey-Account</button>
      </div>
      <div class="auth-msg" id="auth-msg"></div>
      <button type="button" class="auth-guest-btn" id="auth-guest">Weiter ohne eigenes Passwort (als Gast spielen)</button>
      <button type="button" class="auth-local-link" id="auth-local">Nur lokal ohne Konto auf diesem Gerät spielen</button>
      <p class="auth-domain-note">Passwort und Benutzerkonto gelten gemeinsam für <b>worldrace.danieljordan.de</b> und diese Domain. Passkeys sind technisch an die jeweilige Domain gebunden. <a href="https://worldrace.danieljordan.de" target="_blank" rel="noopener">World Race öffnen ↗</a></p>
    </div>`, {
      className: 'auth-gate-modal', locked: true, autoFocus: false, type: 'auth',
      onMount(modal) {
        applyModeUi(modal, mode);
        modal.querySelectorAll('[data-auth-mode]').forEach(btn => btn.addEventListener('click', () => applyModeUi(modal, btn.dataset.authMode)));
        modal.querySelectorAll('input').forEach(inp => inp.addEventListener('focus', () => {
          setTimeout(() => {
            if (document.activeElement === inp && modal.isConnected) inp.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }, 320);
        }));
        const submitPassword = () => {
          const u = modal.querySelector('#auth-username').value;
          const p = modal.querySelector('#auth-password').value;
          const p2 = modal.querySelector('#auth-password2').value;
          const display = modal.querySelector('#auth-displayname').value;
          runAuthTask(modal, () => auth.loginPassword(u, p, { register: mode === 'register', displayName: display, confirmPassword: mode === 'register' ? p2 : undefined }));
        };
        modal.querySelector('#auth-submit').addEventListener('click', submitPassword);
        ['#auth-password', '#auth-password2', '#auth-username'].forEach(sel => {
          modal.querySelector(sel).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); submitPassword(); } });
        });
        modal.querySelector('#auth-passkey-login').addEventListener('click', () => {
          const u = modal.querySelector('#auth-username').value;
          runAuthTask(modal, () => auth.passkeyLogin(u));
        });
        modal.querySelector('#auth-passkey-register').addEventListener('click', () => {
          const u = modal.querySelector('#auth-username').value;
          const display = modal.querySelector('#auth-displayname').value;
          runAuthTask(modal, () => auth.passkeyRegister(u, display));
        });
        modal.querySelector('#auth-guest').addEventListener('click', () => runAuthTask(modal, () => auth.loginGuest()));
        modal.querySelector('#auth-local').addEventListener('click', () => {
          if (busy) return;
          auth.continueLocally();
          closeModal(false);
          onAfterAuth?.(proceedToSetup, auth.snapshot());
        });
        modal.querySelector('#auth-continue-btn')?.addEventListener('click', () => {
          closeModal(false);
          onAfterAuth?.(proceedToSetup, auth.snapshot());
        });
        setTimeout(() => modal.querySelector('#auth-username')?.focus({ preventScroll: true }), 60);
      }
    });
  }

  function openAccountModal() {
    const state = auth.snapshot();
    if (!state.authenticated) {
      if (state.localOnly) {
        openModal(`<div class="modal-body"><div class="modal-header"><span class="eyebrow">SPIELERKONTO</span><h2>Lokal ohne Konto unterwegs</h2><p class="modal-lead">Aktuell wird dein Fortschritt nur auf diesem Gerät gespeichert. Mit einem gemeinsamen World-Race-Konto meldest du dich überall mit denselben Daten an.</p></div>
          <div class="subpanel"><h4>Konto-Optionen</h4><p class="body-copy">Bestehender World-Race-Account? Direkt einloggen. Oder hier registrieren und sofort auch auf World Race nutzen.</p></div></div>
        <div class="modal-footer"><button type="button" class="btn secondary" id="local-guest-world-btn">Als Server-Gast spielen</button><span class="spacer"></span><button type="button" class="btn primary" id="local-login-btn">Anmelden / Registrieren</button></div>`, {
          className: 'account-modal',
          onMount(modal) {
            modal.querySelector('#local-login-btn').addEventListener('click', () => openAuthGate({ proceed: false }));
            modal.querySelector('#local-guest-world-btn').addEventListener('click', async () => {
              try { await auth.loginGuest(); closeModal(false); toast('Gast-Session bei World Race aktiv', 'good'); } catch (e) { toast(e.message, 'warn'); }
            });
          }
        });
        return;
      }
      openAuthGate({ proceed: false });
      return;
    }

    const u = state.user;
    openModal(`${document.querySelector('.modal-close') ? '' : ''}<div class="modal-body">
      <div class="modal-header"><span class="eyebrow">SPIELERKONTO · GETEILT MIT WORLD RACE</span><h2>Dein Konto</h2><p class="modal-lead">Dieses Konto ist genau dasselbe Benutzerkonto wie auf <b>worldrace.danieljordan.de</b>. Eine Änderung des Anzeigenamens gilt dort ebenfalls.</p></div>
      <div class="account-profile-card">
        <div class="account-avatar">${esc((u.displayName || u.username || 'W').slice(0, 1).toUpperCase())}</div>
        <div><h3>@${esc(u.username || 'spieler')}</h3><p>Benutzer-ID: ${esc(String(u.id || '').slice(0, 8))}… · ${u.isGuest ? 'Gastkonto' : 'Registriertes Konto'}${u.hasPassword ? ' · Passwort aktiv' : ''}</p></div>
      </div>
      <div class="effect-pills"><span class="tone-badge tone-good">Mit World Race synchronisiert</span>${state.offline ? '<span class="tone-badge tone-warn">Offline-Cache</span>' : ''}</div>
      <div class="account-edit-row"><label for="account-display-input">Anzeigename (in beiden Spielen)</label><div class="inline-actions"><input id="account-display-input" type="text" maxlength="24" value="${esc(u.displayName || u.username || '')}" class="terrain-select" /><button type="button" class="btn secondary" id="account-save-name">Speichern</button></div></div>
      <div class="subpanel" style="margin-top:12px"><p class="body-copy" style="margin-top:0"><b>Tipp:</b> Benutzername und Passwort funktionieren auf beiden Domains. Passkeys sind pro Domain gespeichert.</p></div>
    </div>
    <div class="modal-footer">
      <a class="btn ghost" href="https://worldrace.danieljordan.de" target="_blank" rel="noopener">World Race öffnen ↗</a>
      <button type="button" class="btn secondary" id="account-switch-btn">Anderes Konto</button>
      <span class="spacer"></span>
      <button type="button" class="btn danger" id="account-logout-btn">Abmelden</button>
    </div>`, {
      className: 'account-modal',
      onMount(modal) {
        modal.querySelector('#account-save-name').addEventListener('click', async () => {
          try {
            await auth.updateDisplayName(modal.querySelector('#account-display-input').value);
            toast('Anzeigename in worldeco und World Race aktualisiert', 'good');
            openAccountModal();
          } catch (e) { toast(e.message, 'warn'); }
        });
        modal.querySelector('#account-switch-btn').addEventListener('click', () => openAuthGate({ initialMode: 'login', proceed: false }));
        modal.querySelector('#account-logout-btn').addEventListener('click', async () => {
          await auth.logout();
          openAuthGate({ initialMode: 'login', proceed: true });
        });
      }
    });
  }

  async function start() {
    renderAccountButton(auth.snapshot());
    document.querySelector('#account-btn')?.addEventListener('click', () => {
      if (document.querySelector('.auth-gate-modal')) return;
      openAccountModal();
    });
    const wantLoginParam = new URLSearchParams(globalThis.location?.search || '').get('login') === '1';
    const state = await auth.init();
    if (state.localOnly || (state.authenticated && !wantLoginParam)) {
      onAfterAuth?.(true, state);
    } else {
      openAuthGate({ initialMode: 'login', proceed: true });
    }
    return state;
  }

  return { auth, start, openAuthGate, openAccountModal, renderAccountButton };
}
