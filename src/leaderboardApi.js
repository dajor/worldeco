import { isLoopbackHost } from './auth.js';
import { LEADERBOARD_BOARDS } from './leaderboardScore.js';

export const DEFAULT_LB_API = 'https://worldeco.danieljordan.de';

export function resolveLeaderboardBase({ hostname = '', search = '', sessionStorage: sessionStore = null } = {}) {
  if (isLoopbackHost(hostname)) {
    const params = new URLSearchParams(search.startsWith('?') ? search : search ? `?${search}` : '');
    const candidate = params.get('lbApi') || sessionStore?.getItem('worleco.lbApiBase') || '';
    if (candidate) {
      try {
        const url = new URL(candidate);
        if (isLoopbackHost(url.hostname) && url.protocol === 'http:') {
          sessionStore?.setItem('worleco.lbApiBase', url.origin);
          return url.origin;
        }
      } catch { /* fall through to local relative proxy */ }
    }
    return '';
  }
  if (hostname === 'worldeco.danieljordan.de') return '';
  return DEFAULT_LB_API;
}

export async function fetchLeaderboard(board = 'all', { base = DEFAULT_LB_API, fetchImpl = globalThis.fetch.bind(globalThis), date } = {}) {
  const cleanBoard = LEADERBOARD_BOARDS.includes(board) ? board : 'all';
  const dateParam = cleanBoard === 'daily' && typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `&date=${encodeURIComponent(date)}` : '';
  const res = await fetchImpl(`${base}/api/leaderboard?board=${encodeURIComponent(cleanBoard)}${dateParam}`, { headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Bestenliste konnte nicht geladen werden (HTTP ${res.status}).`);
  return data;
}

export async function postLeaderboardScore(game, token, { base = DEFAULT_LB_API, fetchImpl = globalThis.fetch.bind(globalThis) } = {}) {
  const res = await fetchImpl(`${base}/api/leaderboard`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      values: game.values,
      completedRounds: game.completedRounds,
      status: game.status,
      systemId: game.systemId || 'klassik',
      countryId: game.countryId || 'kybernetien',
      runId: typeof game.runId === 'string' ? game.runId : undefined,
      dailyKey: game.challenge?.mode === 'daily' && typeof game.challenge.key === 'string' ? game.challenge.key : undefined
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Punktestand konnte nicht gemeldet werden (HTTP ${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}
