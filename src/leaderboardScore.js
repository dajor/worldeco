import { VARIABLES, qualityOf, isIdealState, clamp } from './simulation.js';

export const LEADERBOARD_BOARDS = ['all', 'usa', 'china', 'eu', 'klassik', 'daily'];
export const BOARD_LABELS = { all: 'Gesamt', usa: 'USA', china: 'China', eu: 'Europa', klassik: 'Klassik', daily: 'Daily' };
const STATUSES = ['running', 'finished', 'paradise', 'coup', 'collapse'];
const SYSTEMS = ['usa', 'china', 'eu', 'klassik'];
const COUNTRIES = ['kybernetien', 'kybinnien', 'kyborien'];

export function computeLeaderboardScore(rawValues, completedRounds, status) {
  if (!Array.isArray(rawValues) || rawValues.length !== 8 || !rawValues.every(n => typeof n === 'number' && Number.isFinite(n))) {
    throw new Error('values muss aus 8 Zahlen bestehen.');
  }
  const values = VARIABLES.map((v, i) => Math.round(clamp(rawValues[i], v.min, v.max)));
  const rounds = Math.round(clamp(Number(completedRounds) || 0, 0, 12));
  const st = STATUSES.includes(status) ? status : 'running';
  const avgQuality = values.reduce((sum, v, i) => sum + qualityOf(i, v), 0) / 8;
  const roundFactor = rounds / 12;
  const polBonus = values[7] >= 16 ? 6 : values[7] >= 8 ? 3 : values[7] < 0 ? -4 : 0;
  const outcomeBonus = st === 'paradise' ? 18 : st === 'finished' ? 6 : (st === 'running' && isIdealState(values) ? 4 : 0);
  let score = Math.round(avgQuality * 58 + roundFactor * 24 + polBonus + outcomeBonus);
  if (st === 'coup' || st === 'collapse') score = Math.min(score, 25);
  score = Math.round(clamp(score, 0, 100));

  let statusLabel = `Runde ${Math.max(1, rounds)} · offen`;
  if (st === 'paradise') statusLabel = 'Paradies';
  else if (st === 'finished') statusLabel = isIdealState(values) ? 'Zielzustand' : '12/12 Runden';
  else if (st === 'coup') statusLabel = `Sturz · R${Math.max(1, rounds)}`;
  else if (st === 'collapse') statusLabel = `Kollaps · R${Math.max(1, rounds)}`;

  return { score, values, completedRounds: rounds, status: st, statusLabel };
}

export function normalizeScoreSubmission(body) {
  if (!body || typeof body !== 'object') throw new Error('Ungültiger Request-Body.');
  const systemId = SYSTEMS.includes(body.systemId) ? body.systemId : 'klassik';
  const countryId = COUNTRIES.includes(body.countryId) ? body.countryId : 'kybernetien';
  const computed = computeLeaderboardScore(body.values, body.completedRounds, body.status);
  return {
    ...computed,
    systemId,
    countryId,
    runId: typeof body.runId === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(body.runId) ? body.runId : null,
    dailyKey: typeof body.dailyKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dailyKey) ? body.dailyKey : null,
    lq: computed.values[4],
    pol: computed.values[7],
    env: computed.values[2]
  };
}

export function publicEntryView(entry) {
  return {
    rank: entry.rank,
    userId: entry.userId,
    name: entry.name,
    username: entry.username,
    guest: Boolean(entry.guest),
    score: entry.score,
    lq: entry.lq,
    pol: entry.pol,
    env: entry.env,
    completedRounds: entry.completedRounds,
    systemId: entry.systemId,
    countryId: entry.countryId,
    status: entry.status,
    statusLabel: entry.statusLabel,
    achievedAt: entry.achievedAt
  };
}
