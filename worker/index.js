import { normalizeScoreSubmission, publicEntryView, BOARD_LABELS, LEADERBOARD_BOARDS } from '../src/leaderboardScore.js';

const PRODUCTION_AUTH_URL = 'https://worldrace.danieljordan.de';
const userCache = new Map();

function cleanText(value, max = 24, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const s = value.replace(/[<>\x00-\x1f\x7f]/g, '').trim().slice(0, max);
  return s || fallback;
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
  return new Response(JSON.stringify(data), {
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

async function readBoard(kv, board, cached = true) {
  const opts = cached ? { type: 'json', cacheTtl: 30 } : { type: 'json' };
  return (await kv.get(`lb:v1:${board}`, opts)) || { entries: [], updatedAt: 0 };
}

async function recordSubmission(env, user, sub) {
  const kv = env.WORLECO_KV;
  const hourBucket = Math.floor(Date.now() / 3600000);
  const rateKey = `rl:lb:v1:${user.id}:${hourBucket}`;
  const used = Number((await kv.get(rateKey)) || '0');
  if (used >= 30) return { ok: false, status: 429, error: 'Zu viele Bestenlisten-Meldungen – bitte später erneut versuchen.' };
  await kv.put(rateKey, String(used + 1), { expirationTtl: 4000 });

  const now = Date.now();
  const cleanName = cleanText(user.displayName || user.username, 24, 'Spieler');
  const targets = ['all', sub.systemId];
  const uniqueTargets = Array.from(new Set(targets));
  const results = [];
  const writes = [];

  for (const board of uniqueTargets) {
    const current = await readBoard(kv, board, false);
    const entries = Array.isArray(current.entries) ? current.entries.map(e => ({ ...e })) : [];
    const idx = entries.findIndex(e => e.userId === user.id);
    const prev = idx >= 0 ? entries[idx] : null;
    const improved = !prev || sub.score > prev.score || (sub.score === prev.score && sub.completedRounds > prev.completedRounds);
    const renamed = prev && prev.name !== cleanName;
    let entry;
    let rank = null;
    let changed = false;

    if (improved) {
      entry = {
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
        firstAchievedAt: prev?.firstAchievedAt || now,
        lastPlayedAt: now
      };
      if (idx >= 0) entries[idx] = entry; else entries.push(entry);
      changed = true;
    } else {
      entry = prev;
      if (renamed) {
        entry = { ...prev, name: cleanName };
        entries[idx] = entry;
        changed = true;
      }
    }

    const sortedAll = [...entries].sort(compareEntries);
    const fullRank = sortedAll.findIndex(e => e.userId === user.id);
    rank = fullRank >= 0 && fullRank < 100 ? fullRank + 1 : null;
    entry = publicEntryView({ ...entry, rank });

    if (changed) {
      const capped = sortedAll.slice(0, 100).map((e, i) => ({ ...e, rank: i + 1 }));
      writes.push(kv.put(`lb:v1:${board}`, JSON.stringify({ entries: capped, updatedAt: now })));
      if (idx < 0) {
        const countRaw = await kv.get(`lb:count:v1:${board}`);
        const count = (Number(countRaw) || entries.length - 1) + 1;
        writes.push(kv.put(`lb:count:v1:${board}`, String(count)));
      }
    }

    results.push({ board, improved, entry, rank });
  }

  if (writes.length) await Promise.all(writes);
  const allResult = results.find(r => r.board === 'all') || results[0];
  return { ok: true, improved: allResult.improved, entry: allResult.entry, rank: allResult.rank, boards: results.map(r => ({ board: r.board, label: BOARD_LABELS[r.board], improved: r.improved, rank: r.rank })) };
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
      const data = await readBoard(kv, board, true);
      const countRaw = await kv.get(`lb:count:v1:${board}`, { cacheTtl: 30 });
      const entries = (Array.isArray(data.entries) ? data.entries : []).slice(0, 100).map((e, i) => publicEntryView({ ...e, rank: i + 1 }));
      const uniquePlayers = Number(countRaw) || entries.length;
      return jsonResponse(request, { board, label: BOARD_LABELS[board], entries, totalEntries: entries.length, uniquePlayers, updatedAt: data.updatedAt || 0 });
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
