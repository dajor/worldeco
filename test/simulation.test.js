import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VARIABLES, COUNTRIES, DIRECT_VARS, LINKS, EVENTS,
  createInitialState, adjustAllocation, spentAP, simulateRound,
  applyEventChoice, getAdvisorAnalysis, continueAfterParadise, isIdealState
} from '../src/simulation.js';

test('Modell hat drei Länder, acht Bereiche, vier direkte und vier indirekte Größen', () => {
  assert.deepEqual(Object.values(COUNTRIES).map(c => c.name), ['Kybernetien', 'Kybinnien', 'Kyborien']);
  assert.equal(VARIABLES.length, 8);
  assert.equal(VARIABLES.filter(v => v.kind === 'direct').length, 4);
  assert.equal(VARIABLES.filter(v => v.kind === 'indirect').length, 4);
  assert.equal(LINKS.length, 18);
  assert.deepEqual([...DIRECT_VARS].sort((a, b) => a - b), [0, 1, 3, 4]);
});

test('Aktionspunkte begrenzen den Entwurf und Umrücken gibt Punkte zurück', () => {
  const state = createInitialState('kybernetien');
  let next = adjustAllocation(state, 0, 4);
  assert.equal(spentAP(next.allocations), 4);
  assert.equal(next.ap, state.ap);
  const same = adjustAllocation(next, 4, 100);
  assert.equal(spentAP(same.allocations), 12);
  assert.ok(same.allocations[4] >= 0);
  const refund = adjustAllocation(same, 0, -4);
  assert.equal(refund.allocations[0], 0);
  assert.equal(spentAP(refund.allocations), spentAP(same.allocations) - 4);
  assert.ok(refund.allocations[0] >= 0);
});

test('Produktion kann als einziger Hebel umgebaut werden; andere nur auf- und rücknehmbar im Jahresentwurf', () => {
  const state = createInitialState('kybernetien');
  assert.equal(adjustAllocation(state, 3, -2).allocations[3], 0);
  const cutProd = adjustAllocation(state, 1, -3);
  assert.equal(cutProd.allocations[1], -3);
  assert.equal(spentAP(cutProd.allocations), 3);
  const restored = adjustAllocation(cutProd, 1, 2);
  assert.equal(restored.allocations[1], -1);
  assert.equal(spentAP(restored.allocations), 1);
});

test('Mehr Produktion belastet die Umwelt überproportional stärker als Untätigkeit', () => {
  const base = createInitialState('kybernetien', { dynamicEvents: false });
  const idle = simulateRound(base, { 0: 0, 1: 0, 3: 0, 4: 0 }).state;
  const boom = simulateRound(base, { 0: 0, 1: 6, 3: 0, 4: 0 }).state;
  assert.ok(boom.values[2] > idle.values[2], `${boom.values[2]} vs ${idle.values[2]}`);
  assert.ok(boom.values[1] > idle.values[1]);
});

test('Sanierung und Umweltgesundheit erzeugen echte verzögerte Nachwirkungen', () => {
  const base = createInitialState('kybernetien', { dynamicEvents: false });
  const first = simulateRound(base, { 0: 6, 1: 0, 3: 0, 4: 2 }).state;
  assert.ok(first.delayedEffects.length >= 2);
  assert.ok(first.delayedEffects.every(d => d.dueRound > 1 && Number.isInteger(d.amount)));
  const second = simulateRound(first, { 0: 0, 1: 0, 3: 0, 4: 0 }).state;
  assert.ok(second.lastTrace.some(t => t.type === 'delay'));
  assert.ok(second.values.every(Number.isInteger));
});

test('Staatsstreich tritt bei kollabiertem politischen Vertrauen ein und ist abschaltbar', () => {
  const coupState = createInitialState('kybernetien', { dynamicEvents: false });
  coupState.values[7] = -12;
  const ended = simulateRound(coupState, { 0: 0, 1: 0, 3: 0, 4: 0 }).state;
  assert.equal(ended.status, 'coup');
  assert.equal(ended.endVariable, 7);

  const safeState = structuredClone(coupState);
  safeState.options.coupRisk = false;
  const continued = simulateRound(safeState, {}).state;
  assert.notEqual(continued.status, 'coup');
});

test('Paradieszustand über zwei Runden löst Selbstregulation aus und kann fortgesetzt werden', () => {
  const state = createInitialState('kybernetien', { dynamicEvents: false });
  state.values = [22, 12, 5, 22, 24, 13, 20, 22];
  state.paradiseStreak = 1;
  state.completedRounds = 5;
  state.round = 6;
  const result = simulateRound(state, {}).state;
  assert.equal(result.status, 'paradise');
  assert.ok(isIdealState(result.values));
  const continued = continueAfterParadise(result);
  assert.equal(continued.status, 'running');
  assert.equal(continued.round, 7);
  const nextRound = simulateRound(continued, {}).state;
  assert.notEqual(nextRound.status, 'paradise', 'Nach bewusster Fortsetzung darf der Frühsieg nicht erneut blockieren');
});

test('Ereignisentscheidungen verrechnen Kosten, Grenzen und Speicherstand konsistent', () => {
  let state = createInitialState('kyborien', { dynamicEvents: true });
  state.pendingEvent = 'recycling-tech';
  const after = applyEventChoice(state, 0);
  assert.equal(after.pendingEvent, null);
  assert.equal(after.ap, state.ap - 3);
  assert.ok(after.delayedEffects.length > 0);
  assert.deepEqual(after.seenEvents, ['recycling-tech']);
  const restored = JSON.parse(JSON.stringify(after));
  assert.equal(restored.countryId, 'kyborien');
  assert.ok(EVENTS.length >= 14);
});

test('KI-Berater hält Budget ein, verhindert Kollaps und verbessert das System', () => {
  const avgQuality = values => values.reduce((sum, value, i) => sum + VARIABLES[i].zones.reduce((z, zone) => value >= zone.min ? zone.score / 10 : z, 0), 0) / 8;
  for (const countryId of Object.keys(COUNTRIES)) {
    let state = createInitialState(countryId, { dynamicEvents: false });
    const initialQuality = avgQuality(state.values);
    for (let year = 0; year < 12 && state.status === 'running'; year++) {
      const advice = getAdvisorAnalysis(state);
      assert.ok(spentAP(advice.allocation) <= state.ap);
      assert.ok(advice.allocation[3] >= 0 && advice.allocation[4] >= 0 && advice.allocation[0] >= 0);
      state = simulateRound(state, advice.allocation).state;
      if (state.status === 'paradise') break;
    }
    assert.notEqual(state.status, 'coup', `${countryId} stürzte ab`);
    assert.notEqual(state.status, 'collapse', `${countryId} kollabierte`);
    assert.ok(avgQuality(state.values) > initialQuality + 0.2, `${countryId} Qualität ${initialQuality} → ${avgQuality(state.values)}`);
    if (countryId !== 'kyborien') assert.equal(state.status, 'paradise');
  }
});
