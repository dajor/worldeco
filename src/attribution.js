import { DIRECT_VARS, VARIABLES, LINKS, simulateRound } from './simulation.js';

export const ZERO_ALLOCATION = Object.freeze({ 0: 0, 1: 0, 3: 0, 4: 0 });
const LEVER_NAMES = { 0: 'Sanierung', 1: 'Produktion', 4: 'Lebensqualität', 3: 'Aufklärung' };
const SHAPLEY_WEIGHTS = [1 / 4, 1 / 12, 1 / 12, 1 / 4];

export function effectiveAllocations(state, allocationsInput) {
  const allocations = {};
  let budgetLeft = state.ap;
  for (const key of DIRECT_VARS) {
    const wanted = Math.round(Number(allocationsInput?.[key] || 0));
    const minAlloc = key === 1 ? -(state.values[key] - VARIABLES[key].min) : 0;
    const bounded = Math.max(minAlloc, Math.min(VARIABLES[key].max - state.values[key], wanted));
    const allowed = bounded >= 0 ? Math.min(bounded, budgetLeft) : (Math.abs(bounded) <= budgetLeft ? bounded : 0);
    allocations[key] = allowed;
    budgetLeft -= Math.abs(allowed);
  }
  return allocations;
}

export function explainRound(inputState, allocationsInput) {
  if (!inputState || !Array.isArray(inputState.values)) return null;
  const cleanState = {
    ...structuredClone(inputState),
    pendingEvent: null,
    options: { ...(inputState.options || {}), dynamicEvents: false }
  };
  const before = [...cleanState.values];
  const effective = effectiveAllocations(cleanState, allocationsInput);

  const noPriorState = {
    ...cleanState,
    consensusQueue: [],
    delayedEffects: [],
    modifiers: (cleanState.modifiers || []).filter(m => !m.values)
  };
  const systemOnlyValues = simulateRound(noPriorState, ZERO_ALLOCATION).state.values;
  const baselineValues = simulateRound(cleanState, ZERO_ALLOCATION).state.values;

  const valuesByMask = new Array(16).fill(null);
  valuesByMask[0] = baselineValues;
  for (let mask = 1; mask < 16; mask++) {
    const subset = { ...ZERO_ALLOCATION };
    for (let k = 0; k < 4; k++) {
      if (mask & (1 << k)) subset[DIRECT_VARS[k]] = effective[DIRECT_VARS[k]];
    }
    valuesByMask[mask] = simulateRound(cleanState, subset).state.values;
  }

  const after = valuesByMask[15];
  const perArea = [];
  for (let i = 0; i < 8; i++) {
    const levers = [];
    let policySum = 0;
    for (let k = 0; k < 4; k++) {
      const bit = 1 << k;
      let contribution = 0;
      for (let mask = 0; mask < 16; mask++) {
        if (mask & bit) continue;
        const othersCount = ((mask & 1) ? 1 : 0) + ((mask & 2) ? 1 : 0) + ((mask & 4) ? 1 : 0) + ((mask & 8) ? 1 : 0);
        contribution += SHAPLEY_WEIGHTS[othersCount] * ((valuesByMask[mask | bit][i] - baselineValues[i]) - (valuesByMask[mask][i] - baselineValues[i]));
      }
      policySum += contribution;
      if (Math.abs(contribution) >= 0.05) levers.push({ key: DIRECT_VARS[k], name: LEVER_NAMES[DIRECT_VARS[k]], delta: contribution });
    }
    levers.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    perArea.push({
      index: i,
      total: after[i] - before[i],
      policy: policySum,
      system: systemOnlyValues[i] - before[i],
      prior: baselineValues[i] - systemOnlyValues[i],
      levers
    });
  }

  return {
    round: cleanState.round,
    perArea
  };
}

export function topChainsForArea(lastTrace, index, limit = 4) {
  if (!Array.isArray(lastTrace)) return [];
  return lastTrace
    .filter(t => t.to === index && t.delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, limit);
}

export function relatedLinksForArea(lastTrace, index) {
  const stepLinks = new Set();
  for (const t of lastTrace || []) {
    if (t.to !== index || !t.delta) continue;
    if (t.order > 0) stepLinks.add(t.order);
    const link = LINKS.find(l => l.nr === t.order);
    if (!link && t.from !== t.to) {
      const found = LINKS.find(l => l.from === t.from && l.to === t.to);
      if (found) stepLinks.add(found.nr);
    }
  }
  for (const l of LINKS) {
    if (l.to === index && l.from !== index) stepLinks.add(l.nr);
  }
  return [...stepLinks];
}
