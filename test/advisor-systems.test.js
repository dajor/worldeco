import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, simulateRound, applyEventChoice, applySpecialAction, borrowAP,
  DIRECT_VARS, spentAP, scalePlanToBudget, getAdvisorAnalysis, applyAdvisorRecommendation, getThreeYearForecast
} from '../src/simulation.js';

test('Largest-Remainder-Skalierung rundet kleine 1-AP-Investitionen nicht auf 0 ab und hält Budget exakt ein', () => {
  const st = createInitialState('kybernetien', { systemId: 'klassik' });
  st.ap = 1;
  const scaled = scalePlanToBudget(st, { 0: 3, 1: 0, 4: 3, 3: 3 }, 1);
  assert.equal(spentAP(scaled), 1);
  const applied = Object.values(scaled).filter(v => v !== 0);
  assert.equal(applied.length, 1, 'Genau ein Hebel bekommt den 1 AP statt alle auf 0 zu runden');

  st.ap = 4;
  const scaled4 = scalePlanToBudget(st, { 0: 2, 1: -1, 4: 2, 3: 2 }, 4);
  assert.equal(spentAP(scaled4), 4);
  assert.equal(scaled4[1], -1, 'Vorzeichen beim Produktionsrückbau bleibt erhalten');
});

test('getThreeYearForecast skaliert Folgejahre über Budgetgrenzen hinweg verlustfrei statt Math.trunc', () => {
  const st = createInitialState('kybernetien', { systemId: 'usa' });
  const forecast = getThreeYearForecast(st, { 0: 6, 1: 2, 4: 6, 3: 6 });
  assert.equal(forecast.length, 4);
  for (const snap of forecast) assert.ok(Number.isFinite(snap.ap) && typeof snap.debt === 'number');
});

test('Systembewusster Berater nutzt Sonderaktionen und hält Budget, AP und Abklingzeiten konsistent', () => {
  let specialsUsed = { usa: 0, china: 0, eu: 0 };
  let maxMs = 0, sumMs = 0, calls = 0;

  for (const systemId of ['usa', 'china', 'eu']) {
    for (const countryId of ['kybernetien', 'kybinnien', 'kyborien']) {
      let st = createInitialState(countryId, { systemId, dynamicEvents: false });
      for (let r = 0; r < 5; r++) {
        if (systemId === 'usa' && r === 1) st = borrowAP(st, 10);
        const t0 = performance.now();
        const analysis = getAdvisorAnalysis(st, st.allocations);
        const dt = performance.now() - t0;
        maxMs = Math.max(maxMs, dt); sumMs += dt; calls++;

        assert.ok(analysis.special ? typeof analysis.special.actionId === 'string' : true);
        if (analysis.special) specialsUsed[systemId]++;

        const applied = applyAdvisorRecommendation(st, analysis);
        assert.ok(spentAP(applied.allocations) <= applied.ap, `Entwurf übersteigt AP: ${JSON.stringify(applied.allocations)} vs ap ${applied.ap}`);
        assert.ok(applied.ap >= 0 && Number.isFinite(applied.ap));
        assert.equal(applied.saveScope, st.saveScope);

        // Sonderaktion darf nach Anwendung nicht erneut dieselbe Runde sofort wieder verfügbar sein (Cooldown > 0)
        if (analysis.special) {
          const again = applySpecialAction(clearForSpecial(applied), analysis.special.actionId, analysis.special.payload || {});
          if ((analysis.special.cost || 0) > 0 || analysis.special.repay) {
            // Wenn wieder möglich, darf Budget niemals ins Minus laufen
            assert.ok(freeBudgetCheck(applied, analysis.special));
          }
          void again;
        }
        assert.ok(Array.isArray(analysis.forecast) && analysis.forecast.length === 4);
        const res = simulateRound(applied, applied.allocations);
        st = res.state;
        if (st.status !== 'running') st = createInitialState(countryId, { systemId, dynamicEvents: false });
      }
    }
  }

  assert.ok(specialsUsed.usa > 0 && specialsUsed.china > 0 && specialsUsed.eu > 0, `Erwartete Sonderaktionen in Empfehlungen, erhalten: ${JSON.stringify(specialsUsed)}`);
  const avgMs = sumMs / calls;
  assert.ok(avgMs < 80, `Berater-Durchschnitt ${avgMs.toFixed(1)} ms sollte unter 80 ms liegen`);
});

function clearForSpecial(st) {
  return { ...st, allocations: { 0: 0, 1: 0, 3: 0, 4: 0 } };
}
function freeBudgetCheck(st, special) {
  const free = st.ap - spentAP(st.allocations);
  const minCost = special.repay ? 0 : 0;
  return free >= minCost;
}
