const localClamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const FACTION_DEFS = [
  { key: 'industry', name: 'Industrie & Markt', short: 'Wirtschaft', color: '#d4832f', description: 'Mag Produktionswachstum und Aufträge; kritisiert Produktionsrückbau und zu hohe Umweltlast.' },
  { key: 'environment', name: 'Umweltbewegung', short: 'Umwelt', color: '#2f8f68', description: 'Belohnt Sanierung und sinkende Umweltlast; straft steigende Belastung schnell mit Vertrauensverlust.' },
  { key: 'labor', name: 'Arbeitnehmer & Gewerkschaften', short: 'Arbeit', color: '#3c78b4', description: 'Steht auf Arbeitsplätze und steigende Lebensqualität; lehnt harte Produktionskürzungen ab.' },
  { key: 'families', name: 'Familien & Alltag', short: 'Familien', color: '#b58a2e', description: 'Empfindlich gegenüber Lebensqualität und Verschmutzung im Alltag.' },
  { key: 'state', name: 'Verwaltung & Institutionen', short: 'Verwaltung', color: '#56747d', description: 'Will Aufklärung, Bildung und politische Stabilität; reagiert empfindlich auf Politik-Einbrüche.' }
];

const FACTION_KEYS = FACTION_DEFS.map(f => f.key);
const VAR_MIN = [0, 0, 0, 0, 0, 5, 15, -11];
const VAR_MAX = [29, 29, 29, 29, 29, 35, 48, 36];
const POL_MIN = -11, POL_MAX = 37;

export const ELECTION_THRESHOLD = 45;

export function isElectionYear(round, maxRounds = 12) {
  if (round <= 0) return false;
  const mid = Math.max(2, Math.round(maxRounds / 2));
  return round === mid || round >= maxRounds;
}

export function nextElectionRound(round, maxRounds = 12) {
  const mid = Math.max(2, Math.round(maxRounds / 2));
  if (round <= mid) return mid;
  if (round <= maxRounds) return maxRounds;
  return null;
}

export function createInitialFactions(countryId = 'kybernetien', systemId = 'klassik') {
  const f = { industry: 52, environment: 50, labor: 50, families: 52, state: 55 };
  if (systemId === 'usa') { f.industry = 62; f.environment = 42; f.labor = 48; }
  if (systemId === 'china') { f.state = 64; f.environment = 44; f.labor = 54; }
  if (systemId === 'eu') { f.environment = 58; f.state = 60; f.industry = 48; }
  if (countryId === 'kyborien') { f.families = Math.max(35, f.families - 10); f.industry = Math.max(35, f.industry - 8); }
  return f;
}

export function computeFactionDeltas(prevValues, nextValues, allocations = {}) {
  const dv = i => (Number(nextValues[i] || 0) - Number(prevValues[i] || 0));
  const a0 = Number(allocations[0] || 0), a1 = Number(allocations[1] || 0), a3 = Number(allocations[3] || 0), a4 = Number(allocations[4] || 0);
  const raw = {
    industry: a1 * 0.8 + dv(1) * 0.6 - dv(2) * 0.4 - a0 * 0.25,
    environment: a0 * 0.7 - dv(2) * 1.4 + dv(0) * 0.35,
    labor: dv(1) * 0.85 + dv(4) * 0.5 - (a1 < 0 ? 1.5 : 0) + (dv(1) === 0 && a1 === 0 ? -0.5 : 0),
    families: dv(4) * 1.8 - dv(2) * 0.9 - Math.max(0, dv(6) - 1) * 0.5 + (dv(3) > 0 ? 0.8 : 0),
    state: dv(3) * 0.6 + (dv(7) > 0 ? 1.2 : dv(7) < 0 ? -1.4 : 0) + (a3 + a4 > 0 ? 0.5 : 0)
  };
  const out = {};
  for (const k of FACTION_KEYS) out[k] = Math.round(localClamp(raw[k], -9, 9));
  return out;
}

export function applyFactionApproval(factions, deltas) {
  const next = {};
  for (const k of FACTION_KEYS) next[k] = Math.round(localClamp(Number(factions?.[k] ?? 52) + (deltas?.[k] || 0), 4, 96));
  return next;
}

export function averageFactionApproval(factions) {
  const sum = FACTION_KEYS.reduce((s, k) => s + Number(factions?.[k] ?? 52), 0);
  return sum / FACTION_KEYS.length;
}

export function factionPoliticalPressure(factions) {
  return Math.round(localClamp((averageFactionApproval(factions) - 50) * 0.12, -3, 3));
}

export function computePolling(values, factions, systemId = 'klassik', round = 1) {
  const polScore = localClamp(Number(values[7] || 0), -11, 36);
  const envPenalty = Math.max(0, Number(values[2] || 0) - 13) * 0.9;
  const lqBoost = (Number(values[4] || 0) - 12) * 0.85;
  const factionBonus = (averageFactionApproval(factions) - 50) * 0.22;
  const sysBias = systemId === 'usa' ? 2 : systemId === 'eu' ? 2 : systemId === 'china' ? 3 : 0;
  const wave = Math.sin(round * 1.7) * 2.2;
  return Math.round(localClamp(50 + polScore * 1.15 + lqBoost - envPenalty + factionBonus + sysBias + wave, 5, 95));
}

export const CAMPAIGN_ACTIONS = [
  {
    kind: 'rally', name: 'Bürgerdialog & Sozialzusagen', nameChina: 'Basis-Mobilisierung', cost: 4,
    summary: 'Sofort Lebensqualität +2 und Familien-Zustimmung +6 sowie +4 Punkte Wahlumfrage-Boost. Konservativer Kurs ohne Spätfolgen.'
  },
  {
    kind: 'ads', name: 'Große Medienkampagne', nameChina: 'Konzertierte Kampagne', cost: 6,
    summary: '+10 Punkte Wahlumfrage-Boost sofort, aber Verwaltung -3 Zustimmung. Viel Geld für schnelle Zustimmung.'
  },
  {
    kind: 'attack', name: 'Konfrontations- & Polarisierungskurs', nameChina: 'Scharfe Kursbekämpfung', cost: 2,
    summary: '+8 Umfrage-Punkte billig, aber Umwelt -6 und Familien -3 Zustimmung sowie −3 Politik als Spätfolge im Folgejahr.'
  }
];

export function applyCampaignAction(state, kind) {
  const def = CAMPAIGN_ACTIONS.find(a => a.kind === kind);
  if (!def || !state || state.status !== 'running' || state.options?.elections === false) return state;
  if (!isElectionYear(state.round, state.maxRounds)) return state;
  if ((state.lastCampaignRound || 0) === state.round) return state;
  const allocations = state.allocations || {};
  const spent = Object.values(allocations).reduce((s, v) => s + Math.abs(Number(v || 0)), 0);
  const free = Math.max(0, state.ap - spent);
  if (free < def.cost) return state;

  const next = structuredClone(state);
  next.ap -= def.cost;
  next.electionBonus = Number(next.electionBonus || 0) + (kind === 'rally' ? 4 : kind === 'ads' ? 10 : 8);
  next.factions = { ...(next.factions || createInitialFactions(next.countryId, next.systemId)) };
  next.factions = applyFactionApproval(next.factions, kind === 'rally' ? { families: 6 } : kind === 'ads' ? { state: -3 } : { environment: -6, families: -3 });
  next.lastCampaignRound = next.round;

  let summaryLabel = '';
  if (kind === 'rally') {
    const prev = next.values[4];
    next.values[4] = localClamp(prev + 2, VAR_MIN[4], VAR_MAX[4]);
    summaryLabel = `${next.systemId === 'china' ? 'Basis-Mobilisierung' : 'Bürgerdialog'}: Lebensqualität ${next.values[4] - prev >= 0 ? '+' : ''}${next.values[4] - prev} sofort, Umfrage-Boost +4`;
  } else if (kind === 'ads') {
    summaryLabel = `${next.systemId === 'china' ? 'Konzertierte Kampagne' : 'Medienkampagne'}: Umfrage-Boost +10 sofort`;
  } else {
    const prev = next.values[7];
    next.values[7] = localClamp(prev + 2, POL_MIN, POL_MAX);
    next.delayedEffects.push({ dueRound: next.round + 1, target: 7, source: 7, amount: -3, label: 'Polarisierungsfolgen des Wahlkampfes' });
    summaryLabel = `${next.systemId === 'china' ? 'Scharfe Kursbekämpfung' : 'Konfrontationskurs'}: Politik +2 sofort, Umfrage +8 – Spätfolge −3 Politik nächstes Jahr`;
  }
  next.lastSystemAction = { id: `campaign_${kind}`, title: summaryLabel, detail: `Wahl-/Vertrauensaktion in Jahr ${next.round}; derzeit ${next.electionBonus} Bonuspunkte im Umfragewind.`, cost: def.cost, applied: [], queued: 0, fastTrack: false };
  next.systemLog = next.systemLog || [];
  next.systemLog.unshift({ round: next.round, title: summaryLabel, detail: next.lastSystemAction.detail, cost: def.cost, changes: [] });
  return next;
}

export function currentPollPreview(state) {
  const base = computePolling(state.values, state.factions || createInitialFactions(state.countryId, state.systemId), state.systemId, state.round);
  return Math.round(localClamp(base + Number(state.electionBonus || 0), 5, 96));
}

export function resolveElectionAtRoundEnd(state, values) {
  const maxRounds = state.maxRounds || 12;
  if (!isElectionYear(state.completedRounds, maxRounds)) return { resolved: false };
  const systemId = state.systemId || 'klassik';
  const isPlenum = systemId === 'china';
  const support = currentPollPreview(state);
  const won = isPlenum ? (support >= 42 && values[7] >= -2) : support >= ELECTION_THRESHOLD;
  const kind = isPlenum ? 'plenum' : 'election';
  state.electionHistory = Array.isArray(state.electionHistory) ? state.electionHistory : [];
  state.electionHistory.unshift({ round: state.completedRounds, support, won, kind });
  state.electionBonus = 0;
  return { resolved: true, support, won, kind, round: state.completedRounds };
}

export function electionEndReason(systemId, round, support, won, maxRounds) {
  const isPlenum = systemId === 'china';
  if (isPlenum) {
    return won
      ? `Zentraler Parteitag in Jahr ${round}: Der Kurs wird mit ${support} % Stabilitätszustimmung bestätigt.`
      : `Zentraler Parteitag in Jahr ${round}: Nur ${support} % Stabilitätszustimmung – das Plenum entzieht der Führung das Vertrauen.`;
  }
  if (round >= maxRounds) {
    return won
      ? `Abschlusswahl nach 12 Haushaltsjahren gewonnen: ${support} % Zustimmung! Ihre Regierung geht gestärkt aus dem Wahljahr.`
      : `Amtszeit vollendet, aber bei der Abschlusswahl mit nur ${support} % abgewählt – ein bitterer Schluss aktenkundig.`;
  }
  return won
    ? `Zwischenwahl in Jahr ${round} gewonnen: ${support} % Zustimmung geben Ihrer Regierung neuen Rückhalt.`
    : `Abgewählt bei der Zwischenwahl in Jahr ${round}: Nur ${support} % Zustimmung. Parlament und Wähler entziehen der Regierung das Mandat.`;
}


export function buildPromiseOffers(state) {
  const round = Number(state.round || 1);
  const maxRounds = state.maxRounds || 12;
  if (round >= maxRounds || (state.promises || []).length >= 3) return [];
  const activeFactions = new Set((state.promises || []).map(p => p.factionKey));
  const activeMetrics = new Set((state.promises || []).map(p => p.metricVar));
  const due = Math.min(maxRounds, round + 2);
  const v = state.values;
  const candidates = [
    { metricVar: 2, target: Math.max(4, Math.round(v[2]) - 3), op: '<=', factionKey: 'environment' },
    { metricVar: 4, target: Math.round(v[4]) + 3, op: '>=', factionKey: 'families' },
    { metricVar: 1, target: Math.min(28, Math.round(v[1]) + 3), op: '>=', factionKey: 'industry' },
    { metricVar: 3, target: Math.min(28, Math.round(v[3]) + 3), op: '>=', factionKey: 'state' },
    { metricVar: 0, target: Math.min(28, Math.round(v[0]) + 3), op: '>=', factionKey: 'environment' },
    { metricVar: 7, target: Math.round(v[7]) + 4, op: '>=', factionKey: 'labor' }
  ];
  const offers = [];
  for (const c of candidates) {
    if (offers.length >= 3) break;
    if (activeFactions.has(c.factionKey) || activeMetrics.has(c.metricVar)) continue;
    if (c.op === '<=' && v[c.metricVar] <= c.target + 1) continue;
    const labelMap = { 2: 'Umweltlast', 4: 'Lebensqualität', 1: 'Produktion', 3: 'Aufklärung', 0: 'Sanierung', 7: 'Politikvertrauen' };
    const label = `${labelMap[c.metricVar]} bis Runde ${due} auf ${c.op === '<=' ? 'höchstens' : 'mindestens'} ${c.target}`;
    offers.push({
      id: `p_r${round}_m${c.metricVar}_t${c.target}`,
      factionKey: c.factionKey,
      metricVar: c.metricVar,
      target: c.target,
      op: c.op,
      dueRound: due,
      label,
      rewardPol: 4,
      penaltyPol: -5,
      factionReward: 14,
      factionPenalty: -18,
      createdRound: round
    });
  }
  return offers;
}

export function promiseProgress(promise, values) {
  const val = Number(values[promise.metricVar] || 0);
  const met = promise.op === '<=' ? val <= promise.target : val >= promise.target;
  return { met, current: val, target: promise.target };
}

export function evaluatePromisesAtRoundEnd(state, values, factions, trace, clampFn) {
  const promises = Array.isArray(state.promises) ? state.promises : [];
  const remaining = [];
  const results = [];
  const history = Array.isArray(state.promiseHistory) ? [...state.promiseHistory] : [];
  let currentFactions = factions;
  for (const p of promises) {
    if (Number(p.dueRound) > state.completedRounds) { remaining.push(p); continue; }
    const val = values[p.metricVar];
    const kept = p.op === '<=' ? val <= p.target : val >= p.target;
    const beforePol = values[7];
    const desired = kept ? p.rewardPol : p.penaltyPol;
    values[7] = clampFn(beforePol + desired, POL_MIN, POL_MAX);
    const actualDelta = values[7] - beforePol;
    currentFactions = applyFactionApproval(currentFactions, { [p.factionKey]: kept ? p.factionReward : p.factionPenalty });
    if (trace) trace.push({ order: -4, type: 'promise', from: p.metricVar, to: 7, delta: actualDelta, before: beforePol, after: values[7], label: `${kept ? 'Versprechen eingelöst' : 'Versprechen gebrochen'}: ${p.label}` });
    const record = { id: p.id, label: p.label, kept, round: state.completedRounds, factionKey: p.factionKey };
    results.push(record);
    history.unshift(record);
  }
  state.promises = remaining;
  state.promiseHistory = history.slice(0, 12);
  state.lastPromiseResults = results;
  return currentFactions;
}

export function factionMeta(key) {
  return FACTION_DEFS.find(f => f.key === key) || FACTION_DEFS[0];
}


export function acceptPromiseOffer(state, offer) {
  if (!state || !offer || state.status !== 'running') return state;
  const list = Array.isArray(state.promises) ? state.promises : [];
  if (list.length >= 3 || list.some(p => p.id === offer.id || p.metricVar === offer.metricVar || p.factionKey === offer.factionKey)) return state;
  const next = structuredClone(state);
  next.promises = [...list, { ...offer }];
  next.systemLog = next.systemLog || [];
  next.systemLog.unshift({ round: next.round, title: 'Versprechen gegeben', detail: `${offer.label} – eingelöst: +${offer.rewardPol} Politik, gebrochen: ${offer.penaltyPol} Politik.`, changes: [] });
  return next;
}
