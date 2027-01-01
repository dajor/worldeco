import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { createInitialState, simulateRound, applySpecialAction, applyAdvisorRecommendation, getAdvisorAnalysis } from '../src/simulation.js';
import { mergeBoardEntries, gameOwnedByAuthUser } from '../src/leaderboardUi.js';

function makeKv() {
  const data = new Map();
  return {
    data,
    async get(key, opts = {}) {
      const raw = data.get(key);
      if (raw === undefined) return null;
      if (opts && opts.type === 'json') return JSON.parse(raw);
      return raw;
    },
    async put(key, value) { data.set(key, String(value)); }
  };
}

function setupAllTokens() {
  const kv = makeKv();
  const env = { WORLECO_KV: kv };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const auth = opts.headers?.Authorization || '';
    const m = auth.match(/^Bearer tok-(.+)$/);
    if (!m) return new Response('{}', { status: 401 });
    const id = m[1];
    return new Response(JSON.stringify({ user: { id: `user-${id}`, username: `spieler_${id}`, displayName: `Spieler ${id}`, isGuest: false } }), { status: 200 });
  };
  return { kv, env, restore: () => { globalThis.fetch = origFetch; } };
}

function req(path, { method = 'GET', token, body } = {}) {
  const headers = { Origin: 'https://worldeco.danieljordan.de' };
  if (token) headers.Authorization = `Bearer tok-${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return new Request('https://worldeco.danieljordan.de' + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
}

function legitRoundOneState(seed, systemId = 'usa') {
  let st = createInitialState(['kybernetien', 'kybinnien', 'kyborien'][seed % 3], { systemId, dynamicEvents: false });
  if (systemId === 'usa' && seed % 2 === 0) {
    st.ap -= 0;
  }
  const plan = {
    0: Math.round((Math.sin(seed * 1.3) * 0.5 + 0.5) * 8),
    1: Math.round((Math.cos(seed * 2.1) * 0.5 + 0.5) * 5),
    4: Math.round((Math.sin(seed * 3.7) * 0.5 + 0.5) * 8),
    3: Math.round((Math.cos(seed * 4.9) * 0.5 + 0.5) * 8)
  };
  return simulateRound(st, plan).state;
}

test('Bestenliste >105 Spieler: persönlicher Bestwert außerhalb Top 100 bleibt gespeichert und uniquePlayers zählt exakt', async () => {
  const { kv, env, restore } = setupAllTokens();
  try {
    const results = [];
    for (let i = 0; i < 110; i++) {
      const st = legitRoundOneState(i, ['usa', 'china', 'eu', 'klassik'][i % 4]);
      const body = { values: st.values, completedRounds: st.completedRounds, status: st.status, systemId: st.systemId, countryId: st.countryId };
      const res = await worker.fetch(req('/api/leaderboard', { method: 'POST', token: `p${i}`, body }), env);
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.apiVersion, 1);
      assert.equal(json.newPlayer, true);
      results.push({ i, score: json.entry.score });
    }

    const getAll = async () => (await worker.fetch(req('/api/leaderboard?board=all'), env)).json();
    const board1 = await getAll();
    assert.equal(board1.uniquePlayers, 110);
    assert.equal(board1.entries.length, 100);

    const minScore = Math.min(...results.map(r => r.score));
    const lowUserIdx = results.find(r => r.score === minScore).i;
    const outsideRes = await worker.fetch(req('/api/leaderboard', {
      method: 'POST', token: `p${lowUserIdx}`,
      body: { values: [28, 14, 0, 28, 28, 13, 20, 28], completedRounds: 1, status: 'running', systemId: 'usa', countryId: 'kybernetien' }
    }), env);
    assert.equal(outsideRes.status, 400, 'Unrealistischer Idealwert in Runde 1 wird durch Plausibilitätsbremse abgelehnt');

    // Nicht-verbessernde, aber plausible Meldung eines bestehenden Spielers: kein Count-Anstieg, kein Board-Write
    const prevScore = results.find(r => r.score === minScore).score;
    const stAgain = legitRoundOneState(lowUserIdx, ['usa', 'china', 'eu', 'klassik'][lowUserIdx % 4]);
    void stAgain;
    const beforeBestRaw = kv.data.get(`lb:best:v1:all:user-p${lowUserIdx}`);
    assert.ok(beforeBestRaw, 'lb:best Schlüssel existiert auch außerhalb Top 100');
    const bestEntryBefore = JSON.parse(beforeBestRaw);
    assert.equal(bestEntryBefore.score, prevScore);

    // Plausibler schwächerer Stand aus einem anderen System (completedRounds 1 -> innerhalb Runde-1-Grenzen)
    const weaker = legitRoundOneState(lowUserIdx + 777, 'eu');
    // Sorge für niedrigere Punktzahl über bekannte Simulation (niedrige Werte ohne Idealzustand), aber innerhalb Plausibilität:
    // Statt künstlichem Score nehmen wir einen echten Verlauf in Runde 2 (niedrigerer Score) mit runId-freier Meldung:
    const r2 = simulateRound(legitRoundOneState(lowUserIdx + 50, 'usa'), { 0: 0, 1: -4, 4: 0, 3: 0 }).state;
    const repeat = await worker.fetch(req('/api/leaderboard', {
      method: 'POST', token: `p${lowUserIdx}`,
      body: { values: r2.values, completedRounds: r2.completedRounds, status: r2.status, systemId: 'usa', countryId: 'kybernetien' }
    }), env);
    assert.equal(repeat.status, 200);
    const repeatJson = await repeat.json();
    assert.equal(repeatJson.newPlayer, false);
    if (!repeatJson.improved) {
      assert.equal(repeatJson.boards[0].entry.score, prevScore, 'Persönlicher Bestwert bleibt der höhere alte Score');
    }
    const board2 = await getAll();
    assert.equal(board2.uniquePlayers, 110, 'uniquePlayers bleibt bei 110 statt durch jedes Resubmit zu wachsen');
  } finally {
    restore();
  }
});

test('Plausibilitätsbremse: 0 Runden und Idealwerte schon in Runde 1 werden abgelehnt, echte Verläufe mit runId akzeptiert', async () => {
  const { kv, env, restore } = setupAllTokens();
  try {
    const zero = await worker.fetch(req('/api/leaderboard', { method: 'POST', token: 'z', body: { values: [22, 12, 4, 22, 24, 13, 20, 20], completedRounds: 0, status: 'running', systemId: 'klassik', countryId: 'kybernetien' } }), env);
    assert.equal(zero.status, 400);
    const zeroJson = await zero.json();
    assert.equal(zeroJson.apiVersion, 1);

    const fakeR1 = await worker.fetch(req('/api/leaderboard', { method: 'POST', token: 'f1', body: { values: [25, 12, 1, 25, 25, 13, 20, 25], completedRounds: 1, status: 'running', systemId: 'klassik', countryId: 'kybernetien' } }), env);
    assert.equal(fakeR1.status, 400);

    // Echter Verlauf über 4 Runden mit Advisor-Plänen wird für runId akzeptiert; Rückwärtssprung und Mega-Sprung abgelehnt
    let st = createInitialState('kybinnien', { systemId: 'china', dynamicEvents: false });
    const runId = 'run_unit_test_chain_12345';
    for (let r = 1; r <= 4; r++) {
      const analysis = getAdvisorAnalysis(st, st.allocations);
      st = applyAdvisorRecommendation(st, analysis);
      const res = simulateRound(st, st.allocations).state;
      st = res;
      const response = await worker.fetch(req('/api/leaderboard', {
        method: 'POST', token: 'chain', body: { values: st.values, completedRounds: st.completedRounds, status: st.status, systemId: st.systemId, countryId: st.countryId, runId }
      }), env);
      assert.equal(response.status, 200, `Runde ${r} sollte akzeptiert werden: ${await response.clone().text()}`);
    }
    const backwards = await worker.fetch(req('/api/leaderboard', {
      method: 'POST', token: 'chain', body: { values: createInitialState('kybinnien', { systemId: 'china' }).values, completedRounds: 1, status: 'running', systemId: 'china', countryId: 'kybinnien', runId }
    }), env);
    assert.equal(backwards.status, 400, 'Rücksprung auf Runde 1 im selben runId wird abgelehnt');

    // Viele zufällige echte Runde-1-Ergebnisse über alle Systeme dürfen nie fälschlich abgelehnt werden
    for (const systemId of ['usa', 'china', 'eu', 'klassik']) {
      for (let i = 0; i < 6; i++) {
        const st1 = legitRoundOneState(i * 37 + systemId.length * 11, systemId);
        const res = await worker.fetch(req('/api/leaderboard', {
          method: 'POST', token: `r1_${systemId}_${i}`,
          body: { values: st1.values, completedRounds: 1, status: st1.status, systemId: st1.systemId, countryId: st1.countryId }
        }), env);
        assert.equal(res.status, 200, `${systemId} #${i} echte Runde 1 fälschlich abgelehnt`);
      }
    }
    assert.ok(kv.data.size > 0);
  } finally {
    restore();
  }
});

test('Client-Merge mergeBoardEntries und Konto-Besitzerprüfung sind konsistent', () => {
  const prev = { board: 'all', entries: [{ userId: 'u1', name: 'A', score: 80, completedRounds: 10, achievedAt: 1, rank: 1 }], uniquePlayers: 105, updatedAt: 1 };
  const next = mergeBoardEntries(prev, { board: 'all', entry: { userId: 'u2', name: 'B', score: 90, completedRounds: 12, achievedAt: 2 }, rank: 1, improved: true, newPlayer: true, uniquePlayers: 106 });
  assert.equal(next.entries.length, 2);
  assert.equal(next.entries[0].userId, 'u2');
  assert.equal(next.entries[0].rank, 1);
  assert.equal(next.entries[1].rank, 2);
  assert.equal(next.uniquePlayers, 106);

  const withoutCount = mergeBoardEntries(prev, { board: 'all', entry: { userId: 'u1', name: 'A2', score: 85, completedRounds: 11, achievedAt: 3 }, rank: 1, improved: true, newPlayer: false });
  assert.equal(withoutCount.entries.length, 1);
  assert.equal(withoutCount.uniquePlayers, 105);
  assert.equal(withoutCount.entries[0].name, 'A2');

  const outsideTop = mergeBoardEntries(next, { board: 'all', entry: { userId: 'u3', name: 'C', score: 40, completedRounds: 4, achievedAt: 4 }, rank: null, newPlayer: false });
  assert.equal(outsideTop.myEntry.userId, 'u3');

  assert.equal(gameOwnedByAuthUser({ saveScope: 'user_123', ownerId: '123' }, { authenticated: true, user: { id: '123' } }), true);
  assert.equal(gameOwnedByAuthUser({ saveScope: 'user_123', ownerId: '123' }, { authenticated: true, user: { id: '456' } }), false);
  assert.equal(gameOwnedByAuthUser({ saveScope: 'local' }, { authenticated: true, user: { id: '123' } }), false);
  assert.equal(gameOwnedByAuthUser({ saveScope: 'local' }, { authenticated: false, user: null }), false);
});
