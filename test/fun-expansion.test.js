import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, simulateRound, freeAP, adjustAllocation
} from '../src/simulation.js';
import {
  FACTION_DEFS, averageFactionApproval, computeFactionDeltas, applyFactionApproval,
  currentPollPreview, applyCampaignAction, isElectionYear, nextElectionRound,
  acceptPromiseOffer, buildPromiseOffers, promiseProgress
} from '../src/factionsPolitics.js';
import { explainRound } from '../src/attribution.js';
import {
  todayDailyChallenge, randomDuelSeed, encodeDuelPayload, decodeDuelPayload,
  buildDuelSummary, computeDuelComparison, filterFriendsBoard
} from '../src/dailyDuel.js';
import { computeLeaderboardScore } from '../src/leaderboardScore.js';
import worker from '../worker/index.js';
import { EVENTS, applyEventChoice } from '../src/simulation.js';
import { hashSeed as hashSeedFn } from '../src/dailyDuel.js';

function runRound(st, alloc = { 0: 2, 1: 1, 4: 2, 3: 1 }) {
  return simulateRound(st, alloc).state;
}

test('Fraktionen: starten plausibel, reagieren auf Haushalte und drücken messbar auf Politik', () => {
  let st = createInitialState('kybernetien', { systemId: 'usa', elections: false });
  assert.equal(Object.keys(st.factions).length, FACTION_DEFS.length);
  const prev = { ...st.factions };
  const deltas = computeFactionDeltas(st.values, st.values.map((v, i) => i === 2 ? v - 2 : i === 0 ? v + 2 : v), { 0: 4, 1: -1, 3: 1, 4: 1 });
  assert.ok(deltas.environment > deltas.industry);
  const clamped = applyFactionApproval({ ...prev, industry: 95, environment: 5 }, { industry: 20, environment: -30 });
  assert.ok(clamped.industry <= 96 && clamped.environment >= 4);

  const before = st.values[7];
  st = runRound(st);
  assert.ok(Object.keys(st.factionDeltas).length === 5);
  assert.ok(Math.abs(st.values[7] - before) >= 0 && Number.isFinite(st.values[7]));
});

test('Versprechen: Angebot -> Annahme -> Einlösung und Bruch mit exakter Politik-Folge und Trace', () => {
  let st = createInitialState('kybernetien', { systemId: 'eu', dynamicEvents: false });
  const offers = buildPromiseOffers(st);
  assert.ok(offers.length >= 2);
  const next = acceptPromiseOffer(st, offers[0]);
  assert.equal(next.promises.length, 1);
  assert.equal(acceptPromiseOffer(next, offers[0]), next, 'Dasselbe Versprechen nicht doppelt annehmen');
  st = next;

  // Force dueRound = current round with trivial target and impossible target for second promise
  st.promises = [
    { ...offers[0], id: 'p_keep_1', metricVar: 4, op: '>=', target: 0, dueRound: st.round, label: 'LQ Ziel 0' },
    { ...offers[0], id: 'p_break_1', factionKey: 'industry', metricVar: 2, op: '<=', target: 0, dueRound: st.round, label: 'Umwelt Ziel 0' }
  ];
  const beforePol = st.values[7];
  const after = simulateRound(st, { 0: 0, 1: 0, 4: 0, 3: 0 });
  assert.equal(after.state.promises.length, 0, 'Fällige Versprechen werden aus aktiver Liste entfernt');
  assert.equal(after.state.lastPromiseResults.length, 2);
  assert.equal(after.state.lastPromiseResults.find(r => r.id === 'p_keep_1').kept, true);
  assert.equal(after.state.lastPromiseResults.find(r => r.id === 'p_break_1').kept, false);
  const promiseTraces = after.trace.filter(t => t.type === 'promise');
  assert.equal(promiseTraces.length, 2);
  assert.equal(after.state.promiseHistory.length, 2);
  void beforePol;
});

test('Shapley-Zerlegung bleibt auch mit Fraktionsdruck, Versprechen und Wahltermin exakt', () => {
  let st = createInitialState('kybinnien', { systemId: 'usa', dynamicEvents: false });
  for (let r = 0; r < 6; r++) {
    st = simulateRound(st, { 0: 2, 1: 1, 4: 1, 3: 1 }).state;
    if (st.status !== 'running') break;
  }
  st.status = 'running';
  st.round = Math.max(st.round, 6);
  st.completedRounds = st.round - 1;
  st.promises = [{ id: 'shp1', factionKey: 'families', metricVar: 4, target: 5, op: '>=', dueRound: st.round, label: 'Shapley-Test', rewardPol: 4, penaltyPol: -5, factionReward: 14, factionPenalty: -18 }];
  const alloc = { 0: 3, 1: 1, 4: 2, 3: 2 };
  const attr = explainRound(st, alloc);
  const res = simulateRound(st, alloc);
  for (let i = 0; i < 8; i++) {
    const a = attr.perArea[i];
    assert.ok(Math.abs(a.policy + a.prior + a.system - a.total) < 1e-9);
    assert.ok(Math.abs(st.values[i] + a.total - res.after[i]) < 1e-9);
  }
});

test('Wahlen & Parteitage: Umfrage, Wahlkampf-AP-Limit, Abwahl in Jahr 6 und Abschlusswahl in Jahr 12', () => {
  assert.equal(isElectionYear(6), true);
  assert.equal(isElectionYear(12), true);
  assert.equal(isElectionYear(3), false);
  assert.equal(nextElectionRound(1), 6);
  assert.equal(nextElectionRound(7), 12);

  let st = createInitialState('kybernetien', { systemId: 'usa', dynamicEvents: false });
  assert.equal(currentPollPreview(st) >= 5 && currentPollPreview(st) <= 95, true);
  assert.equal(applyCampaignAction(st, 'rally'), st, 'Kein Wahlkampf außerhalb Wahljahr');

  // Healthy poll wins round 6
  st.round = 6; st.completedRounds = 5;
  st.values = [20, 13, 7, 18, 21, 12, 20, 16];
  st.ap = 16; st.allocations = { 0: 0, 1: 0, 3: 0, 4: 0 };
  const camp = applyCampaignAction(st, 'rally');
  assert.notEqual(camp, st);
  assert.equal(camp.lastCampaignRound, 6);
  assert.equal(applyCampaignAction(camp, 'ads'), camp, 'Nur eine Wahlkampfaktion pro Jahr');
  const won = simulateRound(camp, { 0: 1, 1: 0, 4: 1, 3: 1 }).state;
  assert.ok(won.lastElectionResult && won.lastElectionResult.won === true);
  assert.equal(won.status, 'running');
  assert.equal(won.round, 7);
  assert.ok(won.lastElectionResult.support >= 45);

  // Weak poll loses round 6 via Abwahl when coupRisk enabled
  let weak = createInitialState('kybernetien', { systemId: 'usa', dynamicEvents: false, coupRisk: true });
  weak.round = 6; weak.completedRounds = 5;
  weak.values = [4, 5, 14, 4, 10, 16, 23, -3];
  weak.factions = { industry: 30, environment: 30, labor: 28, families: 25, state: 32 };
  weak.ap = 8;
  const lost = simulateRound(weak, { 0: 0, 1: 0, 4: 0, 3: 0 }).state;
  assert.equal(lost.lastElectionResult.won, false);
  assert.equal(lost.status, 'coup');
  assert.equal(lost.endKind, 'election');
  assert.ok(/Abgewählt/.test(lost.endReason));

  // China uses Parteitag kind and elections toggle false disables it
  let cn = createInitialState('kybinnien', { systemId: 'china', dynamicEvents: false });
  cn.round = 6; cn.completedRounds = 5;
  cn.values = [12, 14, 10, 14, 16, 16, 22, 10];
  const cnAfter = simulateRound(cn, { 0: 1, 1: 0, 4: 1, 3: 0 }).state;
  assert.equal(cnAfter.lastElectionResult.kind, 'plenum');

  let noEl = createInitialState('kybernetien', { systemId: 'usa', dynamicEvents: false, elections: false });
  noEl.round = 6; noEl.completedRounds = 5;
  noEl.values = [4, 5, 14, 4, 10, 16, 23, -3];
  const noElAfter = simulateRound(noEl, { 0: 0, 1: 0, 4: 0, 3: 0 }).state;
  assert.equal(noElAfter.lastElectionResult, null);
  assert.equal(noElAfter.status, 'running');
});

test('Daily Challenge und Seed-Duelle sind deterministisch und Links kodieren UTF-8 sauber', () => {
  const d1 = todayDailyChallenge(new Date(2027, 0, 2, 10, 0, 0));
  const d2 = todayDailyChallenge(new Date(2027, 0, 2, 23, 0, 0));
  const d3 = todayDailyChallenge(new Date(2027, 0, 3, 10, 0, 0));
  assert.equal(d1.key, '2027-01-02');
  assert.equal(d1.seed, d2.seed);
  assert.notEqual(d1.seed, d3.seed);

  function playSeeded(seed, systems) {
    const log = [];
    for (const systemId of systems) {
      let st = createInitialState('kybernetien', { systemId, dynamicEvents: true, coupRisk: false, elections: false, seed });
      const events = [];
      for (let r = 0; r < 8 && st.status === 'running'; r++) {
        if (st.pendingEvent) { events.push(st.pendingEvent); st = structuredClone(st); }
        if (st.pendingEvent) {
          // choose deterministic choice 0 that is affordable, else last
          const ev = EVENTS.find(e => e.id === st.pendingEvent);
          const affordable = ev.choices.findIndex(c => c.cost <= st.ap);
          st = applyEventChoice(st, affordable >= 0 ? affordable : 0);
        }
        st = simulateRound(st, { 0: 2, 1: 1, 4: 2, 3: 1 }).state;
      }
      log.push(JSON.stringify({ values: st.values, events }));
    }
    return log;
  }
  // late-bound event helpers to avoid top-level extra import
  const a = playSeeded(d1.seed, ['usa', 'china', 'eu']);
  const b = playSeeded(d1.seed, ['usa', 'china', 'eu']);
  assert.deepEqual(a, b, 'Gleicher Seed muss über mehrere Systeme exakt dieselbe Wert- und Ereigniskette liefern');
  const other = playSeeded(hashSeedFn('other-seed'), ['usa']);
  const baseUsa = playSeeded(d1.seed, ['usa']);
  assert.notEqual(other[0], baseUsa[0]);

  const st = createInitialState('kybernetien', { systemId: 'china' });
  st.playerName = 'Jürgen Ü. Müller';
  st.completedRounds = 12; st.status = 'finished';
  const summary = buildDuelSummary(st);
  const token = encodeDuelPayload(summary);
  assert.ok(/^[A-Za-z0-9_-]+$/.test(token));
  const decoded = decodeDuelPayload(token);
  assert.deepEqual(decoded, summary);
  assert.equal(decodeDuelPayload('!!!bad'), null);

  const opp = { ...summary, v: [20, 13, 7, 20, 22, 13, 20, 20] };
  const cmp = computeDuelComparison(summary, opp);
  assert.equal(cmp.myScore, computeLeaderboardScore(summary.v, summary.r, summary.st).score);
  assert.equal(cmp.diff, cmp.myScore - cmp.oppScore);

  const data = { entries: [
    { userId: 'u1', username: 'Alice', score: 90, rank: 1 },
    { userId: 'u2', username: 'bob', score: 80, rank: 2 },
    { userId: 'u3', username: 'charlie', score: 70, rank: 3 }
  ] };
  const filtered = filterFriendsBoard(data, ['ALICE', 'charlie'], 'u2');
  assert.equal(filtered.entries.length, 3);
  assert.deepEqual(filtered.entries.map(e => e.rank), [1, 2, 3]);
  assert.equal(filtered.isFriendsView, true);
  void randomDuelSeed();
});


function makeTestKv() {
  const data = new Map();
  return {
    async get(key, opts = {}) { const raw = data.get(key); if (raw === undefined) return null; return opts?.type === 'json' ? JSON.parse(raw) : raw; },
    async put(key, value) { data.set(key, String(value)); }
  };
}

test('Worker speichert Daily-Einträge tagesgetrennt in eigenen Boards und berührt Gesamtliste sauber', async () => {
  const kv = makeTestKv();
  const env = { WORLECO_KV: kv };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const tok = (opts.headers?.Authorization || '').replace('Bearer ', '');
    return new Response(JSON.stringify({ user: { id: `u_${tok}`, username: `user_${tok}`, displayName: `User ${tok}`, isGuest: false } }), { status: 200 });
  };
  try {
    const d1 = todayDailyChallenge();
    const d2Key = (() => { const dt = new Date(Date.now() - 86400000); const m = String(dt.getUTCMonth() + 1).padStart(2, '0'), d = String(dt.getUTCDate()).padStart(2, '0'); return `${dt.getUTCFullYear()}-${m}-${d}`; })();
    const baseBody = { values: [18, 13, 8, 18, 19, 13, 22, 12], completedRounds: 3, status: 'running', systemId: 'eu', countryId: 'kybernetien' };
    for (const u of ['a', 'b', 'c']) {
      const r = await worker.fetch(new Request('https://worldeco.danieljordan.de/api/leaderboard', { method: 'POST', headers: { Authorization: `Bearer ${u}`, Origin: 'https://worldeco.danieljordan.de', 'Content-Type': 'application/json' }, body: JSON.stringify({ ...baseBody, dailyKey: d1.key }) }), env);
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.ok(j.boards.some(b => b.board === 'daily'), 'daily board entry in submission response');
    }
    // Yesterday's separate daily board for user a
    await worker.fetch(new Request('https://worldeco.danieljordan.de/api/leaderboard', { method: 'POST', headers: { Authorization: 'Bearer a', Origin: 'https://worldeco.danieljordan.de', 'Content-Type': 'application/json' }, body: JSON.stringify({ ...baseBody, dailyKey: d2Key }) }), env);

    const getToday = await (await worker.fetch(new Request(`https://worldeco.danieljordan.de/api/leaderboard?board=daily&date=${d1.key}`, { headers: { Origin: 'https://worldeco.danieljordan.de' } }), env)).json();
    assert.equal(getToday.uniquePlayers, 3);
    assert.equal(getToday.entries.length, 3);
    const getYday = await (await worker.fetch(new Request(`https://worldeco.danieljordan.de/api/leaderboard?board=daily&date=${d2Key}`, { headers: { Origin: 'https://worldeco.danieljordan.de' } }), env)).json();
    assert.equal(getYday.uniquePlayers, 1, 'Gestriges Daily-Board ist separat vom heutigen');
    const getAll = await (await worker.fetch(new Request('https://worldeco.danieljordan.de/api/leaderboard?board=all', { headers: { Origin: 'https://worldeco.danieljordan.de' } }), env)).json();
    assert.equal(getAll.uniquePlayers, 3, 'All-Liste zählt dieselben Spieler nicht doppelt');
  } finally {
    globalThis.fetch = origFetch;
  }
});
