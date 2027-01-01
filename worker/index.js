import { normalizeScoreSubmission, publicEntryView, BOARD_LABELS, LEADERBOARD_BOARDS } from '../src/leaderboardScore.js';
import { createInitialState, VARIABLES } from '../src/simulation.js';

const PRODUCTION_AUTH_URL = 'https://worldrace.danieljordan.de';
const API_VERSION = 1;
const userCache = new Map();

const ROUND1_PLAUSIBILITY = {
  usa: { min: [-3, -16, -12, -5, -14, -16, -5, -15], max: [31, 27, 18, 29, 29, 5, 5, 13] },
  china: { min: [-3, -16, -8, -6, -13, -16, -5, -8], max: [25, 24, 18, 25, 18, 5, 5, 8] },
  eu: { min: [-3, -10, -8, -3, -8, -8, -1, -6], max: [10, 11, 6, 8, 10, 4, 5, 7] },
  klassik: { min: [-3, -13, -7, -4, -13, -16, -5, -12], max: [17, 19, 14, 14, 16, 5, 5, 7] }
};
const YEAR_STEP_CAP = [18, 24, 20, 18, 20, 14, 7, 16];
const SAME_ROUND_CAP = [12, 10, 8, 10, 10, 6, 5, 10];
const DAY_SECONDS = 86400;

function cleanText(value, max = 24, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const s = value.replace(/[<>\x00-\x1f\x7f]/g, '').trim().slice(0, max);
  return s || fallback;
}

function cleanRunId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(value) ? value : null;
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (origin === 'https://worldeco.danieljordan.de' || origin === 'https://worleco.pages.dev') return true;
  if (/^https:\/\/[a-z0-9-]+\.worleco\.pages\.dev$/i.test(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return false;
}

function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function jsonResponse(request, data, status = 200, extra = {}) {
  const payload = data && typeof data === 'object' && !Array.isArray(data) ? { apiVersion: API_VERSION, ...data } : data;
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(request),
      ...extra
    }
  });
}

async function verifyWorldRaceUser(request, env) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ') || auth.length > 2048) return { user: null, status: 401 };
  const token = auth.slice(7).trim();
  const now = Date.now();
  const cached = userCache.get(token);
  if (cached && cached.exp > now) return { user: cached.user, status: 200 };

  const base = (env.WORLDRACE_AUTH_URL || PRODUCTION_AUTH_URL).replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/api/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined
    });
    if (!res.ok) return { user: null, status: 401 };
    const data = await res.json();
    const u = data?.user;
    if (!u || typeof u.id !== 'string') return { user: null, status: 401 };
    const user = {
      id: u.id,
      username: cleanText(u.username, 24, 'spieler'),
      displayName: cleanText(u.displayName || u.username, 24, 'Spieler'),
      isGuest: Boolean(u.isGuest)
    };
    if (userCache.size > 500) userCache.clear();
    userCache.set(token, { user, exp: now + 60000 });
    return { user, status: 200 };
  } catch {
    return { user: null, status: 503 };
  }
}

function compareEntries(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  if (b.completedRounds !== a.completedRounds) return b.completedRounds - a.completedRounds;
  if (a.achievedAt !== b.achievedAt) return a.achievedAt - b.achievedAt;
  return String(a.name).localeCompare(String(b.name), 'de');
}

async function readBoard(kv, board, cached = true, keySuffix = board) {
  const opts = cached ? { type: 'json', cacheTtl: 30 } : { type: 'json' };
  return (await kv.get(`lb:v1:${keySuffix}`, opts)) || { entries: [], updatedAt: 0 };
}

function todayUtcKey() {
  return new Date().toISOString().slice(0, 10);
}

function isValidDailyKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const t = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(t)) return false;
  return Math.abs(t - Date.parse(`${todayUtcKey()}T00:00:00Z`)) <= 2 * DAY_SECONDS * 1000;
}

function withoutRanks(entries) {
  return entries.map(({ rank, ...rest }) => rest);
}

function checkPlausibility(sub) {
  if (sub.completedRounds < 1) return 'Mindestens eine abgeschlossene Runde ist für die Bestenliste nötig.';
  if (sub.completedRounds === 1) {
    const init = createInitialState(sub.countryId, { systemId: sub.systemId }).values;
    const bounds = ROUND1_PLAUSIBILITY[sub.systemId] || ROUND1_PLAUSIBILITY.klassik;
    for (let i = 0; i < 8; i++) {
      const lo = Math.max(VARIABLES[i].min, init[i] + bounds.min[i]);
      const hi = Math.min(VARIABLES[i].max, init[i] + bounds.max[i]);
      if (sub.values[i] < lo || sub.values[i] > hi) {
        return `Plausibilitätsprüfung: „${VARIABLES[i].name}“ (${sub.values[i]}) ist nach einer Runde nicht erreichbar.`;
      }
    }
  }
  return null;
}

async function checkRunProgress(kv, userId, sub) {
  const runId = cleanRunId(sub.runId);
  if (!runId) return { ok: true, runKey: null, prevRun: null };
  const runKey = `lb:run:v1:${userId}:${runId}`;
  const prevRun = await kv.get(runKey, { type: 'json' });
  if (prevRun && Array.isArray(prevRun.values) && prevRun.values.length === 8) {
    if (sub.completedRounds < prevRun.completedRounds) {
      return { ok: false, status: 400, error: 'Plausibilitätsprüfung: Rundenverlauf liegt vor dem bereits gemeldeten Stand dieses Spiels.' };
    }
    const deltaRounds = sub.completedRounds - prevRun.completedRounds;
    for (let i = 0; i < 8; i++) {
      const limit = deltaRounds > 0 ? YEAR_STEP_CAP[i] * deltaRounds + 6 : SAME_ROUND_CAP[i];
      if (Math.abs(sub.values[i] - prevRun.values[i]) > limit) {
        return { ok: false, status: 400, error: `Plausibilitätsprüfung: Zu großer Sprung bei „${VARIABLES[i].name}“ gegenüber dem letzten Stand.` };
      }
    }
  }
  return { ok: true, runKey, prevRun };
}

async function recordSubmission(env, user, sub) {
  const kv = env.WORLECO_KV;
  const hourBucket = Math.floor(Date.now() / 3600000);
  const rateKey = `rl:lb:v1:${user.id}:${hourBucket}`;
  const used = Number((await kv.get(rateKey)) || '0');
  if (used >= 30) return { ok: false, status: 429, error: 'Zu viele Bestenlisten-Meldungen – bitte später erneut versuchen.' };
  await kv.put(rateKey, String(used + 1), { expirationTtl: 4000 });

  const plausibilityError = checkPlausibility(sub);
  if (plausibilityError) return { ok: false, status: 400, error: plausibilityError };
  const runCheck = await checkRunProgress(kv, user.id, sub);
  if (!runCheck.ok) return runCheck;

  const now = Date.now();
  const cleanName = cleanText(user.displayName || user.username, 24, 'Spieler');
  const dailyTarget = sub.dailyKey && isValidDailyKey(sub.dailyKey) ? sub.dailyKey : null;
  const uniqueTargets = Array.from(new Set(dailyTarget ? ['all', sub.systemId, 'daily'] : ['all', sub.systemId]));
  const results = [];
  const writes = [];

  for (const board of uniqueTargets) {
    const suffix = board === 'daily' ? `daily:${dailyTarget}` : board;
    const current = await readBoard(kv, board, false, suffix);
    const prevTopEntries = Array.isArray(current.entries) ? current.entries.map(e => ({ ...e })) : [];
    const inTopIdx = prevTopEntries.findIndex(e => e.userId === user.id);
    const bestKey = `lb:best:v1:${suffix}:${user.id}`;
    let baseBest = (await kv.get(bestKey, { type: 'json' })) || null;
    if (!baseBest && inTopIdx >= 0) baseBest = prevTopEntries[inTopIdx];

    const isNewPlayer = !baseBest;
    const improved = !baseBest || sub.score > baseBest.score || (sub.score === baseBest.score && sub.completedRounds > baseBest.completedRounds);
    const renamed = Boolean(baseBest && baseBest.name !== cleanName);

    let bestEntry;
    if (improved) {
      bestEntry = {
        userId: user.id,
        name: cleanName,
        username: cleanText(user.username, 24, cleanName),
        guest: Boolean(user.isGuest),
        score: sub.score,
        lq: sub.lq,
        pol: sub.pol,
        env: sub.env,
        completedRounds: sub.completedRounds,
        systemId: board === 'all' ? sub.systemId : board,
        countryId: sub.countryId,
        status: sub.status,
        statusLabel: sub.statusLabel,
        achievedAt: now,
        firstAchievedAt: baseBest?.firstAchievedAt || now,
        lastPlayedAt: now
      };
    } else {
      bestEntry = renamed ? { ...baseBest, name: cleanName } : { ...baseBest };
    }

    if (improved || renamed) writes.push(kv.put(bestKey, JSON.stringify(bestEntry)));

    const merged = inTopIdx >= 0 ? [...prevTopEntries] : [...prevTopEntries];
    const existingMergedIdx = merged.findIndex(e => e.userId === user.id);
    if (existingMergedIdx >= 0) merged[existingMergedIdx] = { ...bestEntry };
    else merged.push({ ...bestEntry });

    const sortedAll = [...merged].sort(compareEntries);
    const fullIdx = sortedAll.findIndex(e => e.userId === user.id);
    const rank = fullIdx >= 0 && fullIdx < 100 ? fullIdx + 1 : null;
    const capped = sortedAll.slice(0, 100).map((e, i) => ({ ...e, rank: i + 1 }));

    if (JSON.stringify(withoutRanks(capped)) !== JSON.stringify(withoutRanks(prevTopEntries))) {
      writes.push(kv.put(`lb:v1:${suffix}`, JSON.stringify({ entries: capped, updatedAt: now })));
    }

    const countKey = `lb:count:v1:${suffix}`;
    let uniquePlayers = Number(await kv.get(countKey)) || 0;
    if (isNewPlayer) {
      uniquePlayers = Math.max(uniquePlayers, prevTopEntries.length) + 1;
      writes.push(kv.put(countKey, String(uniquePlayers)));
    } else {
      uniquePlayers = Math.max(uniquePlayers, prevTopEntries.length);
    }

    results.push({ board, label: board === 'daily' ? `Daily ${dailyTarget}` : BOARD_LABELS[board], improved, entry: publicEntryView({ ...bestEntry, rank }), rank, newPlayer: isNewPlayer, uniquePlayers });
  }

  if (runCheck.runKey) {
    const prev = runCheck.prevRun;
    if (!prev || sub.completedRounds >= (prev.completedRounds || 0)) {
      writes.push(kv.put(runCheck.runKey, JSON.stringify({ completedRounds: sub.completedRounds, values: sub.values, ts: now }), { expirationTtl: 14 * DAY_SECONDS }));
    }
  }

  if (writes.length) await Promise.all(writes);
  const allResult = results.find(r => r.board === 'all') || results[0];
  return {
    ok: true,
    improved: allResult.improved,
    entry: allResult.entry,
    rank: allResult.rank,
    newPlayer: allResult.newPlayer,
    uniquePlayers: allResult.uniquePlayers,
    boards: results.map(r => ({ board: r.board, label: r.label, improved: r.improved, rank: r.rank, newPlayer: r.newPlayer, uniquePlayers: r.uniquePlayers, entry: r.entry }))
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    if (origin && !isAllowedOrigin(origin)) return jsonResponse(request, { error: 'Origin nicht erlaubt.' }, 403);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const path = url.pathname.replace(/\/+$/, '');
    if (request.method === 'GET' && path === '/api/health') {
      return jsonResponse(request, { ok: true, service: 'worldeco-leaderboard', boards: LEADERBOARD_BOARDS });
    }

    if (request.method === 'GET' && path === '/api/leaderboard') {
      const board = LEADERBOARD_BOARDS.includes(url.searchParams.get('board')) ? url.searchParams.get('board') : 'all';
      const kv = env.WORLECO_KV;
      const dailyDate = board === 'daily' ? (isValidDailyKey(url.searchParams.get('date')) ? url.searchParams.get('date') : todayUtcKey()) : null;
      const suffix = dailyDate ? `daily:${dailyDate}` : board;
      const data = await readBoard(kv, board, true, suffix);
      const countRaw = await kv.get(`lb:count:v1:${suffix}`, { cacheTtl: 30 });
      const entries = (Array.isArray(data.entries) ? data.entries : []).slice(0, 100).map((e, i) => publicEntryView({ ...e, rank: i + 1 }));
      const uniquePlayers = Number(countRaw) || entries.length;
      return jsonResponse(request, { board, label: dailyDate ? `Daily ${dailyDate}` : BOARD_LABELS[board], ...(dailyDate ? { dailyKey: dailyDate } : {}), entries, totalEntries: entries.length, uniquePlayers, updatedAt: data.updatedAt || 0 });
    }

    if (request.method === 'POST' && path === '/api/leaderboard') {
      const contentLength = Number(request.headers.get('Content-Length') || '0');
      if (contentLength > 16384) return jsonResponse(request, { error: 'Payload zu groß.' }, 413);
      const verified = await verifyWorldRaceUser(request, env);
      if (!verified.user) {
        return jsonResponse(request, { error: verified.status === 503 ? 'World-Race-Auth ist gerade nicht erreichbar.' : 'Bitte mit einem gültigen World-Race-Konto anmelden.' }, verified.status);
      }
      let body;
      try { body = await request.json(); } catch { return jsonResponse(request, { error: 'Ungültiges JSON.' }, 400); }
      try {
        const sub = normalizeScoreSubmission(body);
        const result = await recordSubmission(env, verified.user, sub);
        if (!result.ok) return jsonResponse(request, { error: result.error }, result.status);
        return jsonResponse(request, result);
      } catch (e) {
        return jsonResponse(request, { error: e?.message || 'Ungültiger Punktestand.' }, 400);
      }
    }

    return jsonResponse(request, { error: 'Nicht gefunden.' }, 404);
  }
};
