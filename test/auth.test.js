import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthClient, resolveAuthBase, validatePasswordAuth, DEFAULT_AUTH_API } from '../src/auth.js';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: k => data.has(k) ? data.get(k) : null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: k => data.delete(k),
    dump: () => Object.fromEntries(data)
  };
}

test('Produktions-Auth akzeptiert niemals fremde API-URL aus Query-Parametern', () => {
  assert.equal(resolveAuthBase({ hostname: 'worldeco.danieljordan.de', search: '?authApi=https://evil.example' }), DEFAULT_AUTH_API);
  assert.equal(resolveAuthBase({ hostname: 'worldeco.danieljordan.de', search: '?authApi=http://localhost:8795' }), DEFAULT_AUTH_API);
  assert.equal(resolveAuthBase({ hostname: 'localhost', search: '?authApi=http://localhost:8795' }), 'http://localhost:8795');
  assert.equal(resolveAuthBase({ hostname: '127.0.0.1', search: '?authApi=https://evil.example' }), DEFAULT_AUTH_API);
});

test('Passwort-Validierung entspricht den World-Race-Regeln', () => {
  assert.equal(validatePasswordAuth('Max.Mustermann', 'geheim123').ok, true);
  assert.equal(validatePasswordAuth('ab', 'geheim123').ok, false);
  assert.equal(validatePasswordAuth('spieler1', '123').ok, false);
  assert.equal(validatePasswordAuth('spieler1', 'geheim123', { register: true, confirmPassword: 'anderes' }).ok, false);
});

test('Registrierung und Login speichern World-Race-Session unter wr.session und nutzen Bearer-Token', async () => {
  const calls = [];
  const storage = memoryStorage();
  const user = { id: 'u-1', username: 'daniel_test', displayName: 'Daniel Test', isGuest: false, hasPassword: true };
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.endsWith('/api/auth/password/register')) return new Response(JSON.stringify({ token: 'tok-1', user }), { status: 200 });
    if (url.endsWith('/api/me')) {
      const auth = opts.headers?.Authorization;
      if (auth !== 'Bearer tok-1') return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
      return new Response(JSON.stringify({ token: 'tok-2', user }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: 'Benutzername oder Passwort falsch.' }), { status: 401 });
  };
  const client = createAuthClient({ fetchImpl, storage, sessionStore: memoryStorage(), locationLike: { hostname: 'worldeco.danieljordan.de', search: '' } });
  const afterReg = await client.loginPassword('Daniel_Test', 'geheim123', { register: true, displayName: 'Daniel Test' });
  assert.equal(afterReg.authenticated, true);
  assert.equal(afterReg.user.id, 'u-1');
  assert.equal(storage.getItem('wr.session'), 'tok-1');
  assert.equal(JSON.parse(storage.getItem('wr.user')).username, 'daniel_test');
  assert.ok(calls[0].url.startsWith(`${DEFAULT_AUTH_API}/api/auth/password/register`));
  assert.equal(JSON.parse(calls[0].opts.body).displayName, 'Daniel Test');

  await client.init();
  assert.equal(storage.getItem('wr.session'), 'tok-2');
  assert.equal(calls.at(-1).url, `${DEFAULT_AUTH_API}/api/me`);
  assert.equal(calls.at(-1).opts.headers.Authorization, 'Bearer tok-1');

  await assert.rejects(() => client.loginPassword('daniel_test', 'falsch'), /Passwort falsch/);
});

test('Abgelaufene Session (401) wird beim init verworfen und lokaler Gast-Modus speichert kein fremdes Token', async () => {
  const storage = memoryStorage({ 'wr.session': 'expired-token', 'wr.user': JSON.stringify({ id: 'old' }) });
  const client = createAuthClient({
    fetchImpl: async () => new Response(JSON.stringify({ error: 'Bitte zuerst einloggen' }), { status: 401 }),
    storage, sessionStore: memoryStorage(), locationLike: { hostname: 'worldeco.danieljordan.de', search: '' }
  });
  const s = await client.init();
  assert.equal(s.authenticated, false);
  assert.equal(storage.getItem('wr.session'), null);
  client.continueLocally();
  assert.equal(client.snapshot().localOnly, true);
  assert.equal(client.storageScope(), 'local');
});
