import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { computeLeaderboardScore, normalizeScoreSubmission } from '../src/leaderboardScore.js';

function makeKv() {
  const data = new Map();
  const writes = [];
  return {
    writes,
    async get(key, opts = {}) {
      const raw = data.get(key);
      if (raw === undefined) return null;
      if (opts && opts.type === 'json') return JSON.parse(raw);
      return raw;
    },
    async put(key, value) { data.set(key, String(value)); writes.push(key); }
  };
}

const userA = { id: 'user-a', username: 'regent_a', displayName: 'Regent A', isGuest: false };
const userB = { id: 'user-b', username: 'regent_b', displayName: 'Regent B', isGuest: false };

function setupWorker() {
  const kv = makeKv();
  const env = { WORLECO_KV: kv };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const auth = opts.headers?.Authorization;
    if (auth === 'Bearer token-a') return new Response(JSON.stringify({ user: userA, token: 'x' }), { status: 200 });
    if (auth === 'Bearer token-b') return new Response(JSON.stringify({ user: userB, token: 'x' }), { status: 200 });
    return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
  };
  return { kv, env, restore: () => { globalThis.fetch = origFetch; } };
}

function req(path, { method = 'GET', token, body, origin = 'https://worldeco.danieljordan.de' } = {}) {
  const headers = { Origin: origin };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return new Request('https://worldeco-api.danieljordan.de' + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
}

test('Punkteformel belohnt Paradies und deckelt Staatsstreich/Kollaps auf maximal 25 Punkte', () => {
  const great = [22, 12, 5, 22, 24, 13, 20, 24];
  const p = computeLeaderboardScore(great, 9, 'paradise');
  const f = computeLeaderboardScore(great, 12, 'finished');
  const c = computeLeaderboardScore(great, 8, 'coup');
  assert.ok(p.score > f.score);
  assert.ok(p.score <= 100 && p.score > 60);
  assert.ok(c.score <= 25);
});

test('Bestenlisten-API ist öffentlich lesbar und schützt Einträge mit World-Race-Token und Fremdnamen-Schutz', async () => {
  const { kv, env, restore } = setupWorker();
  try {
    const unauth = await worker.fetch(req('/api/leaderboard', { method: 'POST', body: {} }), env);
    assert.equal(unauth.status, 401);
    const badTok = await worker.fetch(req('/api/leaderboard', { method: 'POST', token: 'bad', body: { values: [1,9,13,4,9,20,23,0], completedRounds: 5 } }), env);
    assert.equal(badTok.status, 401);
    const evilOrigin = await worker.fetch(req('/api/leaderboard', { origin: 'https://evil.example' }), env);
    assert.equal(evilOrigin.status, 403);

    const payloadA = { values: [18,12,8,18,21,13,20,20], completedRounds: 8, status: 'finished', systemId: 'usa', countryId: 'kybernetien', name: 'GEFÄLSCHT', score: 99999 };
    const postA = await worker.fetch(req('/api/leaderboard', { method: 'POST', token: 'token-a', body: payloadA }), env);
    assert.equal(postA.status, 200);
    const resA = await postA.json();
    assert.ok(resA.entry.score < 100);
    assert.equal(resA.entry.name, 'Regent A');
    assert.equal(resA.rank, 1);

    // Lower repeat score must not overwrite personal best on the board
    const writesBefore = kv.writes.length;
    await worker.fetch(req('/api/leaderboard', { method: 'POST', token: 'token-a', body: { ...payloadA, values: [1,2,25,2,3,5,10,-2], completedRounds: 2, status: 'running' } }), env);
    const boardWritesAfter = kv.writes.slice(writesBefore).filter(k => k.startsWith('lb:'));
    assert.equal(boardWritesAfter.length, 0);

    const postB = await worker.fetch(req('/api/leaderboard', { method: 'POST', token: 'token-b', body: { ...payloadA, values: [22,12,5,22,24,13,20,24], completedRounds: 9, status: 'paradise', systemId: 'eu' } }), env);
    assert.equal(postB.status, 200);

    const getAll = await worker.fetch(req('/api/leaderboard?board=all'), env);
    assert.equal(getAll.status, 200);
    assert.equal(getAll.headers.get('access-control-allow-origin'), 'https://worldeco.danieljordan.de');
    const all = await getAll.json();
    assert.equal(all.entries.length, 2);
    assert.equal(all.entries[0].name, 'Regent B');
    assert.equal(all.entries[0].systemId, 'eu');
    assert.equal(all.uniquePlayers, 2);

    const getUsa = await (await worker.fetch(req('/api/leaderboard?board=usa'), env)).json();
    assert.equal(getUsa.entries.length, 1);
    assert.equal(getUsa.entries[0].name, 'Regent A');
    const getEu = await (await worker.fetch(req('/api/leaderboard?board=eu'), env)).json();
    assert.equal(getEu.entries.length, 1);
    assert.equal(getEu.entries[0].name, 'Regent B');
  } finally {
    restore();
  }
});
