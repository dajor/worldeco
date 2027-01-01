import { toneForValue } from './simulation.js';

export const SCENARIOS = [
  {
    id: 'green-wende',
    name: 'Grüne Wende ohne Rezession',
    tag: 'EUROPA · ÖKOLOGIE & WIRTSCHAFT',
    description: 'Bringe Europa durch 12 Haushaltsjahre: Am Ende steht die Umweltbelastung bei höchstens 8, ohne die Produktion unter 10 oder über 16 fallen zu lassen.',
    systemId: 'eu',
    countryId: 'kybernetien',
    goalText: 'Runde 12: Umweltlast ≤ 8 und Produktion 10–16'
  },
  {
    id: 'konsens-macht',
    name: 'Konsens-Macht',
    tag: 'EUROPA · VERTRAUEN',
    description: 'Erreiche am Ende von Runde 12 ein politisches Vertrauen von mindestens 16 – ganz ohne Schnellverfahren. Konsens braucht Geduld und Planung.',
    systemId: 'eu',
    countryId: 'kybinnien',
    goalText: 'Runde 12: Politik ≥ 16 und 0 Schnellverfahren'
  },
  {
    id: 'stabilitaetsmarathon',
    name: 'Stabilitätsmarathon',
    tag: 'USA · DAUERKRISENFEST',
    description: '12 Runden in der USA ohne eine einzige abgeschlossene Runde, in der ein Bereich in der roten Kritikzone (Zone 0–2) liegt. Marktstärke ohne sozialen Absturz.',
    systemId: 'usa',
    countryId: 'kybinnien',
    goalText: '12 Runden ohne rote Bereichswerte (Zone < 3)'
  }
];

export function getScenario(id) {
  return SCENARIOS.find(s => s.id === id) || null;
}

export function createScenarioStats() {
  return { badRounds: 0, fastTrackCount: 0 };
}

export function recordScenarioRound(game, prevState = null) {
  if (!game || !game.scenarioId) return game;
  const stats = { ...createScenarioStats(), ...(game.scenarioStats || {}) };
  const hasBad = game.values.some((v, i) => toneForValue(i, v) === 'bad');
  if (hasBad) stats.badRounds += 1;
  return { ...game, scenarioStats: stats };
}

export function recordScenarioSpecial(game, payload = {}) {
  if (!game || !game.scenarioId || !payload.fastTrack) return game;
  const stats = { ...createScenarioStats(), ...(game.scenarioStats || {}), fastTrackCount: (game.scenarioStats?.fastTrackCount || 0) + 1 };
  return { ...game, scenarioStats: stats };
}

export function evaluateScenario(game) {
  if (!game?.scenarioId) return null;
  const def = getScenario(game.scenarioId);
  if (!def) return null;
  const stats = { ...createScenarioStats(), ...(game.scenarioStats || {}) };
  const lostEarly = game.status === 'coup' || game.status === 'collapse';
  const finishedRounds = game.completedRounds >= (game.maxRounds || 12) || game.status === 'finished' || game.status === 'paradise';
  const liveBadCount = game.values.filter((v, i) => toneForValue(i, v) === 'bad').length;

  if (def.id === 'green-wende') {
    const envOk = game.values[2] <= 8;
    const prodOk = game.values[1] >= 10 && game.values[1] <= 16;
    const won = finishedRounds && envOk && prodOk && !lostEarly;
    return {
      id: def.id, name: def.name, goalText: def.goalText,
      finished: lostEarly || finishedRounds, won, lostEarly,
      progressText: `Umweltlast ${game.values[2]} (Ziel ≤ 8) · Produktion ${game.values[1]} (Ziel 10–16)`,
      checks: [
        { label: 'Umweltbelastung ≤ 8', met: envOk },
        { label: 'Produktion 10–16', met: prodOk },
        { label: 'Amtszeit stabil (kein Sturz/Kollaps)', met: !lostEarly }
      ],
      statusNote: lostEarly ? 'Szenario verloren – Regierung gestürzt oder System kollabiert.' : finishedRounds ? (won ? 'Auftrag erfüllt!' : 'Amtszeit beendet – Ziel nicht erreicht.') : `${game.completedRounds} / 12 Runden geschafft`
    };
  }

  if (def.id === 'konsens-macht') {
    const polOk = game.values[7] >= 16;
    const noFast = stats.fastTrackCount === 0;
    const won = finishedRounds && polOk && noFast && !lostEarly;
    return {
      id: def.id, name: def.name, goalText: def.goalText,
      finished: lostEarly || finishedRounds || !noFast, won, lostEarly,
      progressText: `Politik ${game.values[7]} (Ziel ≥ 16) · Schnellverfahren: ${stats.fastTrackCount}`,
      checks: [
        { label: 'Politik ≥ 16', met: polOk },
        { label: 'Kein Schnellverfahren', met: noFast },
        { label: 'Kein Staatsstreich / Kollaps', met: !lostEarly }
      ],
      statusNote: lostEarly ? 'Regierung gestürzt – Auftrag verloren.' : !noFast ? 'Auftrag verfehlt: Ein Schnellverfahren wurde beschlossen.' : finishedRounds ? (won ? 'Auftrag erfüllt!' : 'Amtszeit beendet – Ziel verfehlt.') : `${game.completedRounds} / 12 Runden geschafft`
    };
  }

  const cleanRounds = stats.badRounds === 0;
  const won = finishedRounds && cleanRounds && !lostEarly;
  return {
    id: def.id, name: def.name, goalText: def.goalText,
    finished: lostEarly || finishedRounds || !cleanRounds, won, lostEarly,
    progressText: `Runden ohne rote Werte: ${game.completedRounds - stats.badRounds} von ${game.completedRounds} · aktuell rot: ${liveBadCount}`,
    checks: [
      { label: 'Keine rote Zone in abgeschlossenen Runden', met: cleanRounds },
      { label: 'Kein Staatsstreich / Kollaps', met: !lostEarly }
    ],
    statusNote: lostEarly ? 'Regierung gestürzt – Auftrag verloren.' : !cleanRounds ? `Auftrag verfehlt: ${stats.badRounds} Runde(n) mit mindestens einem roten Bereich.` : finishedRounds ? (won ? 'Auftrag erfüllt!' : 'Ziel verfehlt.') : `${game.completedRounds} / 12 Runden fehlerfrei`
  };
}
