import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POLITICAL_SYSTEMS, SPECIAL_ACTIONS,
  createInitialState, adjustAllocation, spentAP, simulateRound,
  borrowAP, repayDebt, applySpecialAction, applyEventChoice, getConsensusSplit, getAdvisorAnalysis, freeAP
} from '../src/simulation.js';

test('Drei politische Systeme sind wählbar und starten mit unterschiedlicher Budgetkraft', () => {
  for (const id of ['usa', 'china', 'eu']) assert.ok(POLITICAL_SYSTEMS[id]);
  const classic = createInitialState('kybernetien', { systemId: 'klassik' });
  const usa = createInitialState('kybernetien', { systemId: 'usa' });
  const china = createInitialState('kybinnien', { systemId: 'china' });
  const eu = createInitialState('kybernetien', { systemId: 'eu' });
  assert.equal(classic.systemId, 'klassik');
  assert.ok(usa.ap > classic.ap + 4, `USA ${usa.ap} vs Klassik ${classic.ap}`);
  assert.equal(china.ap, 14);
  assert.equal(eu.ap, 13);
  assert.ok(eu.values[0] > classic.values[0] && eu.values[2] < classic.values[2]);
});

test('USA: Kreditlinie liefert sofort AP, Zinsen und Tilgung verändern den Folgehaushalt', () => {
  let s = createInitialState('kybernetien', { systemId: 'usa', dynamicEvents: false });
  const afterBorrow = borrowAP(s, 10);
  assert.equal(afterBorrow.debt, 10);
  assert.equal(afterBorrow.ap, s.ap + 10);
  const result = simulateRound(afterBorrow, {});
  assert.ok(result.budget.items.some(i => i.label === 'Zinslast auf Staatschulden' && i.value === -2));
  const repaid = repayDebt(afterBorrow, 5);
  assert.equal(repaid.debt, 5);
  assert.equal(repaid.ap, afterBorrow.ap - 5);
});

test('China: Planerträge verstärken 3 auf 4, Beschlüsse wirken ohne Konsenswarteschlange', () => {
  let s = createInitialState('kybinnien', { systemId: 'china', dynamicEvents: false });
  s = adjustAllocation(s, 0, 3);
  const result = simulateRound(s, s.allocations);
  const investStep = result.trace.find(t => t.type === 'invest' && t.to === 0);
  assert.ok(investStep);
  assert.equal(investStep.delta, 4);
  assert.equal(result.state.consensusQueue.length, 0);

  const baseValues = [5, 9, 29, 0, 8, 15, 20, 10];
  const cn = createInitialState('kybinnien', { systemId: 'china', dynamicEvents: false });
  cn.values = [...baseValues];
  const cl = createInitialState('kybinnien', { systemId: 'klassik', dynamicEvents: false });
  cl.values = [...baseValues];
  const cnEnd = simulateRound(cn, {}).state.values[7];
  const clEnd = simulateRound(cl, {}).state.values[7];
  assert.ok(cnEnd > clEnd + 2, `China Politik ${cnEnd} vs Klassik ${clEnd}`);
});

test('Europa: Konsens teilt Entwürfe in Sofort- und Folgejahrsteil und Sozialstaat dämpft Verluste', () => {
  let s = createInitialState('kybernetien', { systemId: 'eu', dynamicEvents: false });
  s = adjustAllocation(s, 0, 3);
  s = adjustAllocation(s, 4, 1);
  const split = getConsensusSplit(s, s.allocations);
  assert.equal(split.now[0] + split.next[0], 3);
  assert.equal(split.now[4], 0);
  assert.ok(split.next[0] >= 1 && split.next[4] === 1);

  const first = simulateRound(s, s.allocations).state;
  assert.ok(first.consensusQueue.length >= 2);
  const second = simulateRound(first, {}).state;
  assert.ok(second.lastTrace.some(t => t.type === 'consensus'));
  assert.equal(second.consensusQueue.length, 0);

  const baseValues = [2, 11, 26, 5, 16, 18, 23, 8];
  const eu = createInitialState('kybernetien', { systemId: 'eu', dynamicEvents: false });
  eu.values = [...baseValues];
  const cl = createInitialState('kybernetien', { systemId: 'klassik', dynamicEvents: false });
  cl.values = [...baseValues];
  const euLoss = baseValues[4] - simulateRound(eu, {}).state.values[4];
  const clLoss = baseValues[4] - simulateRound(cl, {}).state.values[4];
  assert.ok(euLoss <= clLoss, `EU Verlust ${euLoss} vs Klassik ${clLoss}`);
});

test('Spezialaktionen kosten AP, setzen Abklingzeiten und wirken jeweils systemspezifisch', () => {
  let us = createInitialState('kybernetien', { systemId: 'usa' });
  us.ap = 20;
  const dereg = applySpecialAction(us, 'usDereg');
  assert.equal(dereg.ap, 17);
  assert.ok(dereg.modifiers.some(m => m.apPerRound === 3));
  assert.equal(dereg.cooldowns.usDereg, 2);
  assert.equal(applySpecialAction(dereg, 'usDereg'), dereg, 'Cooldown verhindert Doppelnutzung');
  assert.equal(applySpecialAction(us, 'cnMega', { lever: 4 }), us, 'Fremdsystemaktion abgelehnt');

  let cn = createInitialState('kybinnien', { systemId: 'china' });
  cn.ap = 20;
  const plan = applySpecialAction(cn, 'cnPlan', { focus: 'green' });
  assert.ok(plan.values[0] >= cn.values[0] + 4);
  assert.equal(plan.cooldowns.cnPlan, 3);
  const mega = applySpecialAction(cn, 'cnMega', { lever: 4 });
  assert.equal(mega.values[4], Math.min(29, cn.values[4] + 6));

  const eu = createInitialState('kybernetien', { systemId: 'eu' });
  eu.ap = 20;
  const consensusPact = applySpecialAction(eu, 'euPact');
  assert.ok(consensusPact.consensusQueue.length > 0);
  const fastPact = applySpecialAction(eu, 'euPact', { fastTrack: true });
  assert.equal(fastPact.ap, eu.ap - 7);
  assert.equal(fastPact.consensusQueue.length, 0);
  assert.equal(SPECIAL_ACTIONS.length, 6);
});

test('Sonderaktionen und Tilgung greifen nicht in bereits im Entwurf verplante AP ein', () => {
  let us = createInitialState('kybernetien', { systemId: 'usa' });
  us.ap = 18;
  us = adjustAllocation(us, 3, 6);
  us = adjustAllocation(us, 4, 6);
  assert.equal(freeAP(us), 6);
  const afterSpecial = applySpecialAction(us, 'usStimulus');
  assert.equal(afterSpecial.allocations[3], 6);
  assert.ok(spentAP(afterSpecial.allocations) <= afterSpecial.ap);
  assert.equal(afterSpecial.ap, 13);
  assert.equal(freeAP(afterSpecial), 1);
  assert.equal(repayDebt(afterSpecial, 5), afterSpecial, 'Tilgung mit nur 1 freiem AP abgelehnt');
  const borrowed = borrowAP(afterSpecial, 5);
  assert.equal(freeAP(borrowed), 6);
});

test('Systemeigene Ereignisse und KI-Prognosen laufen für alle drei Systeme fehlerfrei', () => {
  let us = createInitialState('kybernetien', { systemId: 'usa', dynamicEvents: true });
  us.debt = 4;
  us.pendingEvent = 'debt-ceiling-us';
  us = applyEventChoice(us, 0);
  assert.equal(us.debt, 14);
  assert.equal(us.pendingEvent, null);

  for (const id of ['usa', 'china', 'eu']) {
    let s = createInitialState(POLITICAL_SYSTEMS[id].defaultTerrain, { systemId: id, dynamicEvents: true });
    for (let y = 0; y < 6 && s.status === 'running'; y++) {
      if (s.pendingEvent) {
        const costOrder = [0, 1];
        const pick = costOrder.find(ci => applyEventChoice(s, ci).pendingEvent !== s.pendingEvent);
        s = applyEventChoice(s, pick ?? 0);
      }
      const advice = getAdvisorAnalysis(s);
      s = simulateRound(s, advice.allocation).state;
      assert.ok(s.values.every(n => Number.isFinite(n) && Number.isInteger(n)));
      assert.ok(s.ap >= 1);
    }
  }
});
