import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, simulateRound, applySpecialAction, applyEventChoice, adjustAllocation, DIRECT_VARS, getAdvisorAnalysis } from '../src/simulation.js';
import { explainRound, topChainsForArea, relatedLinksForArea } from '../src/attribution.js';

function diverseStates() {
  const states = [];
  for (const systemId of ['usa', 'china', 'eu', 'klassik']) {
    for (const countryId of ['kybernetien', 'kybinnien', 'kyborien']) {
      let st = createInitialState(countryId, { systemId, dynamicEvents: true });
      st.delayedEffects.push({ dueRound: 1, target: 4, source: 2, amount: -2, label: 'Test-Spätfolge Gesundheit' });
      st.delayedEffects.push({ dueRound: 1, target: 2, source: 0, amount: -1, label: 'Test-Spätfolge Umwelt' });
      st.modifiers.push({ label: 'Testprogramm', remaining: 3, values: { 3: 1 } });
      states.push({ state: st, alloc: { 0: 3, 1: 2, 4: 1, 3: 2 } });
      for (let r = 0; r < 4 && st.status === 'running'; r++) {
        if (st.pendingEvent) st = applyEventChoice(st, 0);
        if (systemId === 'usa') st = applySpecialAction(st, 'usStimulus');
        if (systemId === 'china') st = applySpecialAction(st, 'cnPlan', { focus: 'green' });
        if (systemId === 'eu') st = applySpecialAction(st, 'euPact', { fastTrack: r % 2 === 0 });
        const alloc = {};
        for (const k of DIRECT_VARS) alloc[k] = ((r + k + systemId.length) % 5) - (k === 1 ? 1 : 0);
        const res = simulateRound(st, alloc);
        states.push({ state: st, alloc });
        st = res.state;
      }
    }
  }
  return states;
}

test('Shapley-Zerlegung: Hebelanteile + Spätfolgen + Eigendynamik = exaktes Nettodelta aller 8 Bereiche', () => {
  const cases = diverseStates();
  let checked = 0;
  for (const { state, alloc } of cases) {
    const attr = explainRound(state, alloc);
    const result = simulateRound(state, alloc);
    for (let i = 0; i < 8; i++) {
      const a = attr.perArea[i];
      const leverSum = a.levers.reduce((s, l) => s + l.delta, 0);
      assert.ok(Math.abs(leverSum - a.policy) < 1e-9, `Leversumme != policy bei Bereich ${i}`);
      assert.ok(Math.abs(a.policy + a.prior + a.system - a.total) < 1e-9, `Teile != total bei Bereich ${i}`);
      assert.ok(Math.abs((state.values[i] + a.total) - result.after[i]) < 1e-9, `before + total != result.after bei Bereich ${i}: ${state.values[i]} + ${a.total} != ${result.after[i]}`);
      checked++;
    }
  }
  assert.ok(checked >= 8 * 30, `Genug Verläufe geprüft (${checked})`);
});

test('explainRound ist schnell genug (< 80 ms pro Berechnung im Mittel) und liefert Wirkketten für das Netz', () => {
  const st = createInitialState('kybernetien', { systemId: 'usa' });
  const advisor = getAdvisorAnalysis(st, st.allocations).allocation;
  simulateRound(st, advisor);
  const t0 = performance.now();
  let attr = null;
  for (let i = 0; i < 20; i++) attr = explainRound(st, { 0: 3, 1: 2, 4: 2, 3: 1 });
  const avgMs = (performance.now() - t0) / 20;
  assert.ok(avgMs < 80, `Durchschnitt ${avgMs.toFixed(1)} ms über Budget`);
  assert.ok(attr.perArea.length === 8);
  const res = simulateRound(st, advisor).state;
  const chains = topChainsForArea(res.lastTrace, 2, 3);
  assert.ok(chains.length > 0);
  assert.ok(chains.every(t => t.to === 2 && t.delta !== 0));
  assert.ok(Array.isArray(relatedLinksForArea(res.lastTrace, 2)));
  assert.ok(relatedLinksForArea(res.lastTrace, 2).length > 0);
});
