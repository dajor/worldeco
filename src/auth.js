export const DEFAULT_AUTH_API = 'https://worldrace.danieljordan.de';
export const AUTH_TOKEN_KEY = 'wr.session';
export const AUTH_USER_KEY = 'wr.user';
export const LOCAL_MODE_KEY = 'worleco.auth.local';

const USERNAME_RE = /^[a-z0-9_äöüß.\-]{3,24}$/i;

export function isLoopbackHost(hostname) {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname === '::1';
}

export function resolveAuthBase({ hostname = '', search = '', sessionStorage: sessionStore = null } = {}) {
  if (!isLoopbackHost(hostname)) return DEFAULT_AUTH_API;
  const params = new URLSearchParams(search.startsWith('?') ? search : search ? `?${search}` : '');
  const candidate = params.get('authApi') || sessionStore?.getItem('worleco.authApiBase') || '';
  if (!candidate) return DEFAULT_AUTH_API;
  try {
    const url = new URL(candidate);
    if (isLoopbackHost(url.hostname) && url.protocol === 'http:') {
      sessionStore?.setItem('worleco.authApiBase', url.origin);
      return url.origin;
    }
  } catch { /* fall back to production API */ }
  return DEFAULT_AUTH_API;
}

export function cleanAuthUsername(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function validatePasswordAuth(username, password, { register = false, confirmPassword } = {}) {
  const clean = cleanAuthUsername(username);
  if (!USERNAME_RE.test(clean)) {
    return { ok: false, username: clean, error: 'Benutzername muss 3–24 Zeichen lang sein (Buchstaben, Zahlen, _, -, .).' };
  }
  if (typeof password !== 'string' || password.length < 6) {
    return { ok: false, username: clean, error: 'Passwort muss mindestens 6 Zeichen lang sein.' };
  }
  if (register && confirmPassword !== undefined && password !== confirmPassword) {
    return { ok: false, username: clean, error: 'Die beiden Passwörter stimmen nicht überein.' };
  }
  return { ok: true, username: clean, error: '' };
}

export function createAuthClient({ fetchImpl, storage, sessionStore, locationLike, onChange } = {}) {
  const doFetch = fetchImpl || globalThis.fetch.bind(globalThis);
  const store = storage || globalThis.localStorage;
  const sStore = sessionStore !== undefined ? sessionStore : globalThis.sessionStorage;
  const loc = locationLike || globalThis.location;
  const apiBase = resolveAuthBase({ hostname: loc.hostname, search: loc.search, sessionStorage: sStore });

  let token = null;
  let user = null;
  let localOnly = false;
  let offline = false;

  function snapshot() {
    const effectiveUser = localOnly ? null : user;
    return {
      token: localOnly ? null : token,
      user: effectiveUser,
      authenticated: !localOnly && Boolean(token && user),
      localOnly,
      offline,
      apiBase
    };
  }

  function emit(reason) {
    onChange?.(snapshot(), reason);
  }

  function persistSession(tk, u) {
    token = tk || null;
    user = u || null;
    offline = false;
    localOnly = false;
    try {
      if (token) store.setItem(AUTH_TOKEN_KEY, token); else store.removeItem(AUTH_TOKEN_KEY);
      if (user) store.setItem(AUTH_USER_KEY, JSON.stringify(user)); else store.removeItem(AUTH_USER_KEY);
      store.removeItem(LOCAL_MODE_KEY);
    } catch { /* private mode storage unavailable */ }
  }

  function clearPersistedSession() {
    token = null;
    user = null;
    offline = false;
    try {
      store.removeItem(AUTH_TOKEN_KEY);
      store.removeItem(AUTH_USER_KEY);
      store.removeItem(LOCAL_MODE_KEY);
    } catch { /* ignore */ }
  }

  async function api(path, { method = 'GET', body, authToken } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const bearer = authToken !== undefined ? authToken : token;
    if (bearer && !localOnly) headers.Authorization = `Bearer ${bearer}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let res;
    try {
      res = await doFetch(`${apiBase}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
    } catch (e) {
      const err = new Error(e?.name === 'AbortError' ? 'Zeitüberschreitung beim Auth-Server.' : 'Auth-Server von World Race ist gerade nicht erreichbar.');
      err.status = 0;
      throw err;
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text.slice(0, 180) }; }
    if (!res.ok) {
      const err = new Error(data.error || `Anmeldefehler (HTTP ${res.status}).`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function init() {
    localOnly = false;
    try { localOnly = store.getItem(LOCAL_MODE_KEY) === '1'; } catch { localOnly = false; }
    try { token = store.getItem(AUTH_TOKEN_KEY); } catch { token = null; }
    try { user = JSON.parse(store.getItem(AUTH_USER_KEY) || 'null'); } catch { user = null; }
    if (token && !localOnly) {
      try {
        const d = await api('/api/me', { authToken: token });
        persistSession(d.token || token, d.user);
        emit('restored');
        return snapshot();
      } catch (e) {
        if (e.status === 401) {
          clearPersistedSession();
          localOnly = false;
          emit('session-expired');
          return snapshot();
        }
        offline = true;
        emit('offline-session');
        return snapshot();
      }
    }
    emit(localOnly ? 'local' : 'initial');
    return snapshot();
  }

  async function loginPassword(username, password, { register = false, displayName = '', confirmPassword } = {}) {
    const check = validatePasswordAuth(username, password, { register, confirmPassword });
    if (!check.ok) throw new Error(check.error);
    const body = { username: check.username, password };
    if (register && displayName && displayName.trim()) body.displayName = displayName.trim();
    const d = await api(`/api/auth/password/${register ? 'register' : 'login'}`, { method: 'POST', body });
    persistSession(d.token, d.user);
    emit(register ? 'registered' : 'login');
    return snapshot();
  }

  async function loginGuest(nickname = '') {
    const d = await api('/api/auth/guest', { method: 'POST', body: nickname ? { nickname } : {} });
    persistSession(d.token, d.user);
    emit('guest');
    return snapshot();
  }

  async function passkeyLogin(username = '') {
    const webauthn = await import('@simplewebauthn/browser');
    if (!webauthn.browserSupportsWebAuthn()) throw new Error('Dieser Browser unterstützt keine Passkeys / WebAuthn.');
    const { key, options } = await api('/api/auth/passkey/login/options', { method: 'POST', body: { username: cleanAuthUsername(username) } });
    const response = await webauthn.startAuthentication({ optionsJSON: options });
    const d = await api('/api/auth/passkey/login/verify', { method: 'POST', body: { key, response } });
    persistSession(d.token, d.user);
    emit('passkey-login');
    return snapshot();
  }

  async function passkeyRegister(username, displayName = '') {
    const webauthn = await import('@simplewebauthn/browser');
    if (!webauthn.browserSupportsWebAuthn()) throw new Error('Dieser Browser unterstützt keine Passkeys / WebAuthn.');
    const clean = cleanAuthUsername(username);
    if (!USERNAME_RE.test(clean)) throw new Error('Benutzername muss 3–24 Zeichen lang sein (Buchstaben, Zahlen, _, -, .).');
    const { key, options } = await api('/api/auth/passkey/register/options', { method: 'POST', body: { username: clean, displayName: displayName || clean } });
    const response = await webauthn.startRegistration({ optionsJSON: options });
    const d = await api('/api/auth/passkey/register/verify', { method: 'POST', body: { key, response } });
    persistSession(d.token, d.user);
    emit('passkey-register');
    return snapshot();
  }

  async function updateDisplayName(displayName) {
    const clean = String(displayName || '').replace(/[<>\x00-\x1f\x7f]/g, '').trim().slice(0, 24);
    if (!clean) throw new Error('Anzeigename darf nicht leer sein.');
    const d = await api('/api/me', { method: 'PATCH', body: { displayName: clean } });
    persistSession(d.token || token, d.user);
    emit('profile');
    return snapshot();
  }

  async function logout() {
    try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch { /* local token removal still applies */ }
    clearPersistedSession();
    localOnly = false;
    emit('logout');
    return snapshot();
  }

  function continueLocally() {
    clearPersistedSession();
    localOnly = true;
    try { store.setItem(LOCAL_MODE_KEY, '1'); } catch { /* ignore */ }
    emit('local');
    return snapshot();
  }

  function storageScope() {
    const s = snapshot();
    return s.authenticated && s.user?.id ? `user_${s.user.id}` : 'local';
  }

  return {
    init, loginPassword, loginGuest, passkeyLogin, passkeyRegister,
    updateDisplayName, logout, continueLocally, api, snapshot, storageScope
  };
}

export function createBrowserAuthClient(options = {}) {
  return createAuthClient({
    fetchImpl: globalThis.fetch.bind(globalThis),
    storage: globalThis.localStorage,
    sessionStore: globalThis.sessionStorage,
    locationLike: globalThis.location,
    ...options
  });
}
