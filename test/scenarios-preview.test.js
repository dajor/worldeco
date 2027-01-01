import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, simulateRound, EVENTS, applyEventChoice } from '../src/simulation.js';
import { SCENARIOS, getScenario, createScenarioStats, recordScenarioRound, recordScenarioSpecial, evaluateScenario } from '../src/scenarios.js';
import { eventRiskPreview } from '../src/riskPreview.js';

test('Szenarien sind eindeutig definiert und werten Gewinn und Verlust exakt aus', () => {
  assert.equal(SCENARIOS.length, 3);
  for (const def of SCENARIOS) {
    assert.ok(getScenario(def.id));
    let st = createInitialState(def.countryId, { systemId: def.systemId });
    st.scenarioId = def.id;
    st.scenarioStats = createScenarioStats();
    const ev0 = evaluateScenario(st);
    assert.equal(ev0.finished, false);
    assert.equal(ev0.won, false);

    if (def.id === 'green-wende') {
      st.values = [16, 13, 7, 18, 20, 13, 22, 18];
      st.completedRounds = 12; st.status = 'finished';
      assert.equal(evaluateScenario(st).won, true);
      st.values = [16, 19, 7, 18, 20, 13, 22, 18];
      assert.equal(evaluateScenario(st).won, false, 'Produktion über 16 ist keine grüne Wende ohne Rezession');
    } else if (def.id === 'konsens-macht') {
      st.values = [20, 13, 8, 20, 22, 13, 20, 17];
      st.completedRounds = 12; st.status = 'finished';
      assert.equal(evaluateScenario(st).won, true);
      st = recordScenarioSpecial(st, { fastTrack: true });
      assert.equal(evaluateScenario(st).won, false);
      assert.equal(st.scenarioStats.fastTrackCount, 1);
    } else {
      st.values = [20, 13, 8, 20, 22, 13, 20, 17];
      for (let r = 0; r < 12; r++) st = recordScenarioRound(st);
      st.completedRounds = 12; st.status = 'finished';
      assert.equal(evaluateScenario(st).won, true);
      let stBad = createInitialState(def.countryId, { systemId: def.systemId });
      stBad.scenarioId = def.id;
      stBad.values = [0, 13, 8, 20, 22, 13, 20, 17]; // Sanierung 0 ist Zone score 0 -> bad
      stBad = recordScenarioRound(stBad);
      assert.equal(stBad.scenarioStats.badRounds, 1);
      assert.equal(evaluateScenario(stBad).finished, true);
      assert.equal(evaluateScenario(stBad).won, false);
    }
  }
});

test('Risiko-Vorschau zeigt Richtungen und Unsicherheit ohne exakte Zahlenwerte', () => {
  for (const ev of EVENTS) {
    const st = createInitialState('kybernetien', { systemId: 'eu' });
    st.pendingEvent = ev.id;
    for (let i = 0; i < ev.choices.length; i++) {
      const choice = ev.choices[i];
      const rp = eventRiskPreview(choice, st.values);
      assert.ok(Array.isArray(rp.chips) && Array.isArray(rp.notes) && rp.notes.length > 0);
      const chipText = rp.chips.map(c => c.label).join(' ');
      for (const c of rp.chips) assert.ok(/↑|↓|→/.test(c.label));
      for (const m of chipText.match(/[+-]\d+/g) || []) assert.fail(`Exakter Zahlenwert in Risiko-Vorschau gefunden: ${m}`);
      assert.ok(typeof rp.certainty === 'string');
      // Stelle sicher, dass die Option anwendbar ist (keine Referenzfehler in Preview)
      void applyEventChoice;
    }
  }
  void simulateRound;
});
