import { computeLeaderboardScore } from './leaderboardScore.js';

export function dailyKeyForDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < String(text).length; i++) {
    h ^= String(text).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 12345;
}

export function seedForDailyKey(key) {
  return hashSeed(`worldeco-daily-v1:${key}`);
}

export function todayDailyChallenge(now = new Date()) {
  const key = dailyKeyForDate(now);
  const seed = seedForDailyKey(key);
  const dateLabel = now.toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' });
  return { key, seed, label: `Daily Challenge · ${dateLabel}`, shortLabel: dateLabel };
}

export function randomDuelSeed() {
  try {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return (arr[0] >>> 0) || 12345;
  } catch {
    return (Math.floor(Math.random() * 4294967295) >>> 0) || 12345;
  }
}

function toBase64Url(jsonStr) {
  const bytes = new TextEncoder().encode(jsonStr);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(token) {
  const b64 = String(token).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(token).length + 3) % 4);
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function buildDuelSummary(game, fallbackName = 'Regent:in') {
  return {
    s: Number(game?.challenge?.seed) >>> 0 || (Number(game?.seed) >>> 0) || 12345,
    n: String(game?.playerName || fallbackName).slice(0, 20),
    c: game?.countryId || 'kybernetien',
    y: game?.systemId || 'klassik',
    v: Array.isArray(game?.values) ? game.values.map(n => Math.round(Number(n) || 0)) : [],
    r: Math.max(0, Math.min(12, Math.round(Number(game?.completedRounds) || 0))),
    st: ['running', 'finished', 'paradise', 'coup', 'collapse'].includes(game?.status) ? game.status : 'running'
  };
}

export function encodeDuelPayload(summary) {
  const clean = {
    s: Number(summary.s) >>> 0 || 12345,
    n: String(summary.n || 'Regent:in').slice(0, 20),
    c: String(summary.c || 'kybernetien'),
    y: String(summary.y || 'klassik'),
    v: summary.v.map(n => Math.round(Number(n) || 0)).slice(0, 8),
    r: summary.r,
    st: summary.st
  };
  return toBase64Url(JSON.stringify(clean));
}

export function decodeDuelPayload(token) {
  if (typeof token !== 'string' || !token || token.length > 2000 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const obj = JSON.parse(fromBase64Url(token));
    if (!obj || typeof obj !== 'object') return null;
    const s = Number(obj.s);
    const r = Math.round(Number(obj.r));
    const st = ['running', 'finished', 'paradise', 'coup', 'collapse'].includes(obj.st) ? obj.st : null;
    const validC = ['kybernetien', 'kybinnien', 'kyborien'].includes(obj.c);
    const validY = ['usa', 'china', 'eu', 'klassik'].includes(obj.y);
    if (!Number.isInteger(s) || s <= 0 || s > 4294967295 || !Number.isInteger(r) || r < 1 || r > 12 || !st || !validC || !validY) return null;
    if (!Array.isArray(obj.v) || obj.v.length !== 8 || !obj.v.every(n => typeof n === 'number' && Number.isFinite(n) && n >= -20 && n <= 60)) return null;
    return { s: s >>> 0, n: String(obj.n || 'Regent:in').slice(0, 20), c: obj.c, y: obj.y, v: obj.v.map(n => Math.round(n)), r, st };
  } catch {
    return null;
  }
}

export function duelInviteUrl(summary, locationLike = globalThis.location) {
  const origin = locationLike?.origin || 'https://worldeco.danieljordan.de';
  return `${origin}/?duell=${encodeDuelPayload(summary)}`;
}

export function computeDuelComparison(mineSummary, opponentSummary) {
  if (!mineSummary || !opponentSummary) return null;
  const myScore = computeLeaderboardScore(mineSummary.v, mineSummary.r, mineSummary.st).score;
  const oppScore = computeLeaderboardScore(opponentSummary.v, opponentSummary.r, opponentSummary.st).score;
  const diff = myScore - oppScore;
  return {
    myScore,
    oppScore,
    diff,
    winner: diff > 0 ? 'me' : diff < 0 ? 'opponent' : 'draw'
  };
}

export function filterFriendsBoard(data, usernames = [], myUserId = null) {
  const wanted = new Set(usernames.map(u => String(u).toLowerCase()));
  const entries = (Array.isArray(data?.entries) ? data.entries : [])
    .filter(e => (e.username && wanted.has(String(e.username).toLowerCase())) || (myUserId && e.userId === myUserId))
    .map((e, i) => ({ ...e, rank: i + 1 }));
  return {
    ...(data || {}),
    entries,
    totalEntries: entries.length,
    uniquePlayers: entries.length,
    isFriendsView: true
  };
}
