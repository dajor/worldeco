import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LB_API, resolveLeaderboardBase, postLeaderboardScore } from '../src/leaderboardApi.js';

test('Produktions-Basis ist die sofort verfügbare Workers-API mit gültigem Zertifikat', () => {
  assert.equal(DEFAULT_LB_API, 'https://worleco-api.c9n-community.workers.dev');
});

test('Leaderboard API-Override ist nur auf Loopback und nur für lokale HTTP-Ziele erlaubt', () => {
  assert.equal(resolveLeaderboardBase({ hostname: 'worldeco.danieljordan.de', search: '?lbApi=http://localhost:8796' }), DEFAULT_LB_API);
  assert.equal(resolveLeaderboardBase({ hostname: 'localhost', search: '?lbApi=http://localhost:8796' }), 'http://localhost:8796');
  assert.equal(resolveLeaderboardBase({ hostname: 'localhost', search: '?lbApi=https://evil.example' }), DEFAULT_LB_API);
});

test('Punktestand-POST sendet keine selbst gewählten Namen oder Scores mit und nutzt Bearer-Token', async () => {
  let seen = null;
  const game = { values: [10, 12, 8, 11, 15, 14, 22, 12], completedRounds: 4, status: 'running', systemId: 'eu', countryId: 'kybernetien' };
  const fakeFetch = async (url, opts) => { seen = { url, opts }; return new Response(JSON.stringify({ ok: true, entry: { score: 55 } }), { status: 200 }); };
  await postLeaderboardScore(game, 'token-xyz', { base: 'http://localhost:8796', fetchImpl: fakeFetch });
  assert.equal(seen.url, 'http://localhost:8796/api/leaderboard');
  assert.equal(seen.opts.headers.Authorization, 'Bearer token-xyz');
  const body = JSON.parse(seen.opts.body);
  assert.equal(body.name, undefined);
  assert.equal(body.score, undefined);
  assert.equal(body.systemId, 'eu');
  assert.deepEqual(body.values, game.values);
});
