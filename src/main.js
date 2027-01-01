import './styles.css';
import appMeta from '../package.json';
import { installAuthUi } from './authUi.js';
import { installLeaderboardUi } from './leaderboardUi.js';
import {
  VARIABLES, LINKS, DIRECT_VARS, COUNTRIES, EVENTS,
  createInitialState, adjustAllocation, clearAllocations, simulateRound,
  applyEventChoice, getForecast, getThreeYearForecast, getAdvisorAnalysis,
  continueAfterParadise, evaluateBalance, qualityOf, toneForValue, normalizeValue,
  getZone, spentAP, isIdealState, clamp,
  POLITICAL_SYSTEMS, SPECIAL_ACTIONS, CHINA_PLAN_FOCUSES,
  getPoliticalSystem, getConsensusSplit, borrowAP, repayDebt, applySpecialAction, freeAP,
  applyAdvisorRecommendation, compactForecastState
} from './simulation.js';
import { explainRound, topChainsForArea, relatedLinksForArea } from './attribution.js';
import { SCENARIOS, getScenario, createScenarioStats, recordScenarioRound, recordScenarioSpecial, evaluateScenario } from './scenarios.js';
import { eventRiskPreview } from './riskPreview.js';
import {
  FACTION_DEFS, factionMeta, averageFactionApproval, factionPoliticalPressure,
  currentPollPreview, CAMPAIGN_ACTIONS, applyCampaignAction, isElectionYear, nextElectionRound,
  buildPromiseOffers, promiseProgress, acceptPromiseOffer, ELECTION_THRESHOLD
} from './factionsPolitics.js';
import { todayDailyChallenge, randomDuelSeed, decodeDuelPayload, buildDuelSummary, computeDuelComparison, duelInviteUrl } from './dailyDuel.js';
import { computeLeaderboardScore } from './leaderboardScore.js';
import { AmbientSoundscape } from './soundscape.js';
import { nextVisualStyle, VISUAL_STYLE_LABELS, VISUAL_STYLES } from './visualStyleMath.js';
import { EcoWorld } from './world.js';
import { ZONE_SHAPES } from './worldData.js';
import { NetworkView, curveChartSvg } from './network.js';
import { historyChartSvg, radarChartSvg, sparklineSvg, SERIES_COLORS } from './charts.js';
import { icon, VAR_ICONS } from './icons.js';
import { countryArt, eventArt, coupArt, laurelSeal, systemArt } from './illustrations.js';

const SAVE_KEY = 'worleco.save.v1';
const LEGACY_SAVE_KEY = 'ecopolis.save.v1';
const SOUND_KEY = 'worleco.sound.v1';
const RISK_PREVIEW_KEY = 'worleco.riskPreview.v1';
const TONE_HEX = { good: '#2f8f68', ok: '#6a9b53', mid: '#c99a32', warn: '#d57335', bad: '#c94b3c' };
const LEVER_ORDER = [0, 1, 4, 3];
const INDIRECT_ORDER = [2, 7, 6, 5];

const $ = sel => document.querySelector(sel);
const modalRoot = $('#modal-root');
const worldCanvas = $('#world-canvas');
let game = createInitialState('kybernetien');
let started = false;
let activeModal = null;
let networkOpen = false;
let simulating = false;
let leftCollapsed = false;
let policyCollapsed = false;
let visibleSeries = new Set([0, 1, 2, 3, 4, 5, 6, 7]);
let lastSimResult = null;
let buildingCardTarget = null;
let authUi = null;
let leaderboardUi = null;
let hallDetailStep = 0;
let advisorWorker = null;
let advisorWorkerFailed = false;
let advisorReqSeq = 0;
let advisorModalToken = 0;
const advisorPending = new Map();
let cinemaMode = false;
let replayTimer = null;
let replayActive = false;
let replayIndex = 0;
let pendingDuelChallenge = null;
try {
  const token = new URLSearchParams(window.location.search).get('duell');
  if (token) pendingDuelChallenge = decodeDuelPayload(token);
} catch { pendingDuelChallenge = null; }

class SoundEngine {
  constructor() {
    this.enabled = localStorage.getItem(SOUND_KEY) !== 'off' && localStorage.getItem('ecopolis.sound.v1') !== 'off';
    this.ctx = null;
  }
  ensure() {
    if (!this.enabled) return false;
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    } catch { return false; }
  }
  tone(freq, duration = 0.07, type = 'sine', gain = 0.035, delay = 0) {
    if (!this.ensure()) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(t); osc.stop(t + duration + 0.02);
  }
  click() { this.tone(520, 0.045, 'triangle', 0.025); }
  chime() { this.tone(392, .18, 'sine', .04); this.tone(523, .22, 'sine', .04, .12); this.tone(659, .3, 'sine', .035, .24); }
  alarm() { this.tone(180, .35, 'sawtooth', .03); this.tone(140, .4, 'sawtooth', .03, .32); }
  toggle() {
    this.enabled = !this.enabled;
    localStorage.setItem(SOUND_KEY, this.enabled ? 'on' : 'off');
    if (this.enabled) this.chime();
    this.ambient.update(game?.values, this.enabled && !document.hidden);
    return this.enabled;
  }
}
const sound = new SoundEngine();
sound.ambient = new AmbientSoundscape();
window.addEventListener('pointerdown', () => { if (sound.enabled) sound.ambient.unlock(); }, { capture: true });
document.addEventListener('visibilitychange', () => { sound.ambient.update(game?.values, sound.enabled && !document.hidden); });

function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    if (!el.dataset.hydrated) {
      el.innerHTML = icon(el.dataset.icon, el.dataset.iconSize ? Number(el.dataset.iconSize) : 18);
      el.dataset.hydrated = '1';
    }
  });
}

function fmt(v) {
  const rounded = Math.round(v * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function validSave(obj) {
  return obj && typeof obj === 'object' && COUNTRIES[obj.countryId] && Array.isArray(obj.values) && obj.values.length === 8 &&
    obj.values.every(n => typeof n === 'number' && Number.isFinite(n)) && typeof obj.ap === 'number' && typeof obj.round === 'number';
}

function activeAuthScope() {
  return authUi?.auth?.storageScope?.() || 'local';
}

function storageKeyForScope(scope) {
  const clean = scope || 'local';
  return clean === 'local' ? SAVE_KEY : `${SAVE_KEY}.${clean}`;
}

function saveStorageKey() {
  return storageKeyForScope(game?.saveScope || 'local');
}

function readSavedGame() {
  return readSavedGameForScope(activeAuthScope());
}

function readSavedGameForScope(scope) {
  try {
    const key = storageKeyForScope(scope);
    const raw = localStorage.getItem(key) || (key === SAVE_KEY ? localStorage.getItem(LEGACY_SAVE_KEY) : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validSave(parsed) ? parsed : null;
  } catch { return null; }
}

function saveGame() {
  if (!started) return;
  if (!game.saveScope) game.saveScope = 'local';
  try { localStorage.setItem(saveStorageKey(), JSON.stringify(game)); } catch { /* storage optional */ }
}

function makeRunId() {
  try { return crypto.randomUUID(); } catch { return `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`; }
}

function normalizeLoadedGame(raw) {
  const systemId = POLITICAL_SYSTEMS[raw.systemId] ? raw.systemId : 'klassik';
  const base = createInitialState(raw.countryId, { ...(raw.options || {}), systemId });
  const merged = { ...base, ...raw, systemId };
  merged.debt = Number(raw.debt || 0);
  merged.cooldowns = { ...(raw.cooldowns || {}) };
  merged.consensusQueue = Array.isArray(raw.consensusQueue) ? raw.consensusQueue : [];
  merged.systemLog = Array.isArray(raw.systemLog) ? raw.systemLog : [];
  merged.lastConsensus = raw.lastConsensus || base.lastConsensus;
  merged.options = { ...base.options, ...(raw.options || {}) };
  merged.allocations = { 0: 0, 1: 0, 3: 0, 4: 0, ...(raw.allocations || {}) };
  merged.delayedEffects = Array.isArray(raw.delayedEffects) ? raw.delayedEffects : [];
  merged.modifiers = Array.isArray(raw.modifiers) ? raw.modifiers : [];
  merged.history = Array.isArray(raw.history) && raw.history.length ? raw.history : base.history;
  merged.eventLog = Array.isArray(raw.eventLog) ? raw.eventLog : [];
  merged.lastDeltas = Array.isArray(raw.lastDeltas) && raw.lastDeltas.length === 8 ? raw.lastDeltas : [0,0,0,0,0,0,0,0];
  merged.saveScope = typeof raw.saveScope === 'string' ? raw.saveScope : (raw.ownerId ? `user_${raw.ownerId}` : activeAuthScope());
  merged.ownerId = merged.saveScope.startsWith('user_') ? merged.saveScope.slice(5) : null;
  merged.runId = typeof raw.runId === 'string' ? raw.runId : makeRunId();
  merged.scenarioId = typeof raw.scenarioId === 'string' && getScenario(raw.scenarioId) ? raw.scenarioId : null;
  merged.scenarioStats = { ...createScenarioStats(), ...(raw.scenarioStats || {}) };
  merged.factions = raw.factions && typeof raw.factions === 'object' ? raw.factions : base.factions;
  merged.promises = Array.isArray(raw.promises) ? raw.promises : [];
  merged.promiseHistory = Array.isArray(raw.promiseHistory) ? raw.promiseHistory : [];
  merged.electionBonus = Number(raw.electionBonus || 0);
  merged.electionHistory = Array.isArray(raw.electionHistory) ? raw.electionHistory : [];
  merged.challenge = raw.challenge && typeof raw.challenge === 'object' ? raw.challenge : null;
  merged.lastElectionResult = raw.lastElectionResult || null;
  return merged;
}

function toast(message, type = '') {
  const root = $('#toast-root');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .25s';
    setTimeout(() => el.remove(), 260);
  }, 3400);
}

const world = new EcoWorld(worldCanvas, {
  minimap: $('#minimap'),
  pinsContainer: $('#map-pins'),
  state: game,
  countryId: game.countryId,
  onZoneClick: index => {
    if (!started || simulating || networkOpen) return;
    world.selectedVar = index;
    handleAreaOpen(index);
    renderAreas();
  },
  onBuildingClick: building => {
    if (!started || !building || networkOpen) { hideBuildingCard(false); return; }
    if (simulating) return;
    showBuildingCard(building);
  }
});

const networkView = new NetworkView($('#network-view'), {
  onInspectVar: idx => openAreaModal(idx),
  onLocateVar: idx => {
    setNetworkOpen(false);
    closeModal(false);
    world.focusVar(idx);
  }
});

function isCompactViewport() {
  return window.matchMedia('(max-width: 820px), (max-height: 560px) and (max-width: 1000px)').matches;
}
function computeInsets() {
  if (cinemaMode) return { left: 0, right: 0, top: 20, bottom: 70 };
  if (!started) return { left: 0, right: 0, top: 0, bottom: 0 };
  const w = window.innerWidth;
  if (isCompactViewport()) {
    const sheetClosed = document.body.classList.contains('mobile-sheet-closed');
    const sheetH = $('#policy-panel').offsetHeight || 360;
    const vvh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const usableH = Math.min(window.innerHeight, vvh);
    return { left: 6, right: 6, top: 58, bottom: sheetClosed ? 84 : Math.min(usableH * 0.68, sheetH) + 16 };
  }
  return {
    left: leftCollapsed ? 14 : $('#left-hud').offsetWidth + 28,
    right: policyCollapsed ? 24 : $('#policy-panel').offsetWidth + 28,
    top: 88,
    bottom: window.innerHeight < 700 ? 22 : 92
  };
}

function refreshInsets(resetHome = false) {
  const ins = computeInsets();
  if (resetHome) world.setInsets(ins);
  else world.insets = ins;
}

let wasCompactViewport = isCompactViewport();
window.addEventListener('resize', () => {
  const compactNow = isCompactViewport();
  if (compactNow !== wasCompactViewport) {
    wasCompactViewport = compactNow;
    if (compactNow) document.body.classList.add('mobile-sheet-closed');
    else document.body.classList.remove('mobile-sheet-closed');
  }
  world.resize();
  refreshInsets(false);
});

function updateVisualViewportVars() {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  const top = vv ? vv.offsetTop : 0;
  document.documentElement.style.setProperty('--vvh', `${Math.round(h)}px`);
  document.documentElement.style.setProperty('--vvo', `${Math.round(top)}px`);
  refreshInsets(false);
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateVisualViewportVars);
  window.visualViewport.addEventListener('scroll', updateVisualViewportVars);
}
updateVisualViewportVars();

function buildStaticHud() {
  const areaRoot = $('#areas-list');
  let html = `<div class="area-group-label">Direkt steuerbar · 4 Hebel</div>`;
  for (const idx of LEVER_ORDER) html += areaRowHtml(idx, true);
  html += `<div class="area-group-label">Indirekt beeinflusst · 4 Bereiche</div>`;
  for (const idx of INDIRECT_ORDER) html += areaRowHtml(idx, false);
  areaRoot.innerHTML = html;
  areaRoot.addEventListener('click', ev => {
    const why = ev.target.closest('[data-why-badge]');
    if (why) {
      ev.stopPropagation();
      if (simulating) return;
      openAreaModal(Number(why.dataset.whyBadge), true);
      return;
    }
    const row = ev.target.closest('[data-area-row]');
    if (!row || simulating) return;
    const idx = Number(row.dataset.areaRow);
    openAreaModal(idx);
  });

  const leverRoot = $('#lever-list');
  leverRoot.innerHTML = LEVER_ORDER.map(idx => leverCardHtml(idx)).join('');

  leverRoot.addEventListener('click', ev => {
    const detailBtn = ev.target.closest('[data-toggle-lever-details]');
    if (detailBtn) {
      const idx = detailBtn.dataset.toggleLeverDetails;
      const body = leverRoot.querySelector(`[data-lever-details="${idx}"]`);
      body.hidden = !body.hidden;
      detailBtn.setAttribute('aria-expanded', String(!body.hidden));
      detailBtn.classList.toggle('open', !body.hidden);
      refreshInsets(false);
      return;
    }
    const linkBtn = ev.target.closest('[data-open-link]');
    if (linkBtn) openNetworkForLink(Number(linkBtn.dataset.openLink));
  });

  leverRoot.querySelectorAll('[data-lever-range]').forEach(input => {
    input.addEventListener('input', () => {
      const idx = Number(input.dataset.leverRange);
      const target = Number(input.value);
      let guard = 0;
      while (game.allocations[idx] !== target && guard++ < 40) {
        const diff = target - game.allocations[idx];
        const next = adjustAllocation(game, idx, Math.sign(diff));
        if (next === game) break;
        game = next;
      }
      sound.click();
      world.setState(game, game.allocations);
      renderDynamic();
      saveGame();
    });
  });

  leverRoot.querySelectorAll('[data-step-btn]').forEach(btn => {
    const idx = Number(btn.dataset.stepBtn);
    const dir = Number(btn.dataset.dir);
    let holdTimeout = null, holdInterval = null, didRepeat = false;
    const clear = () => { clearTimeout(holdTimeout); clearInterval(holdInterval); holdTimeout = holdInterval = null; };
    btn.addEventListener('pointerdown', () => {
      didRepeat = false;
      clear();
      holdTimeout = setTimeout(() => {
        didRepeat = true;
        holdInterval = setInterval(() => applyDraftStep(idx, dir), 85);
      }, 380);
    });
    btn.addEventListener('pointerup', clear);
    btn.addEventListener('pointercancel', clear);
    btn.addEventListener('pointerleave', clear);
    btn.addEventListener('click', () => {
      if (didRepeat) { didRepeat = false; return; }
      applyDraftStep(idx, dir);
    });
  });

  $('#round-ticks').innerHTML = Array.from({ length: 12 }, (_, i) => `<span class="round-tick" data-tick="${i + 1}"></span>`).join('');
}

function areaRowHtml(idx, direct) {
  const v = VARIABLES[idx];
  return `<button type="button" class="area-row" data-area-row="${idx}" data-direct="${direct}">
    <div class="area-row-top">
      <span class="area-icon" data-role="icon" style="color:${v.color};background:${v.color}18">${icon(VAR_ICONS[idx], 15)}</span>
      <span class="area-name">${v.name}${direct ? '<i class="direct-mini-dot" title="Direkt steuerbar"></i>' : ''}</span>
      <span class="area-state"><b data-role="val">${v.name}</b><em data-role="delta"></em><span class="why-badge" data-why-badge="${idx}" role="button" tabindex="-1" title="Warum hat sich dieser Wert verändert?">?</span></span>
    </div>
    <div class="area-row-bottom">
      <div class="area-mini-track"><div class="area-mini-fill" data-role="fill"></div><div class="area-mini-alloc" data-role="ghost"></div></div>
      <span class="area-zone-text" data-role="zone"></span>
    </div>
  </button>`;
}

function leverCardHtml(idx) {
  const v = VARIABLES[idx];
  const outLinks = LINKS.filter(l => l.from === idx && l.to !== idx).slice(0, 5);
  return `<article class="lever-card" data-lever-card="${idx}">
    <div class="lever-head">
      <div class="lever-icon" style="background:${v.color}1c;color:${v.color}">${icon(VAR_ICONS[idx], 19)}</div>
      <div class="lever-title-wrap">
        <div class="lever-title-line"><h3>${v.name}</h3><span class="lever-current">Stand <b data-lever-cur="${idx}">${game.values[idx]}</b></span></div>
        <p class="lever-subtitle">${v.subtitle}</p>
      </div>
    </div>
    <div class="lever-control-row">
      <button type="button" class="step-btn" data-step-btn="${idx}" data-dir="-1" aria-label="${v.name} verringern oder zurücknehmen">${icon('minus', 16)}</button>
      <div class="alloc-readout-wrap"><div class="alloc-readout zero" data-lever-alloc="${idx}">0</div><span class="alloc-readout-label" data-lever-label="${idx}">kein Eingriff</span></div>
      <input class="lever-range" type="range" data-lever-range="${idx}" min="0" max="20" value="0" step="1" title="Geplante Veränderung für ${v.name}" aria-label="Geplante Veränderung für ${v.name}" />
      <button type="button" class="step-btn step-plus" data-step-btn="${idx}" data-dir="1" aria-label="${v.name} erhöhen">${icon('plus', 16)}</button>
    </div>
    <div class="lever-preview-track" style="--tone:${v.color}"><div class="lever-preview-base" data-lever-base="${idx}"></div><div class="lever-preview-ghost" data-lever-ghost="${idx}"></div></div>
    <div class="lever-meta-row"><span class="lever-zone-line" data-lever-zone="${idx}"></span><span class="forecast-pill" data-lever-forecast="${idx}"></span><button type="button" class="lever-info-btn" data-toggle-lever-details="${idx}" aria-expanded="false" title="Wirkung, Verzögerung & Kurven" aria-label="Details zu ${v.name}">i</button></div>
    <div class="lever-detail-body" data-lever-details="${idx}" hidden>
      <p>${v.effectNote}</p>
      <div class="detail-link-pills">${outLinks.map(l => `<button type="button" class="mini-link-btn" data-open-link="${l.nr}">→ ${l.to === 8 ? 'Aktionspunkte' : VARIABLES[l.to].name} ${icon('arrow', 11)}</button>`).join('')}</div>
    </div>
  </article>`;
}

function applyDraftStep(idx, dir) {
  if (simulating || game.status !== 'running') return;
  const next = adjustAllocation(game, idx, dir);
  if (next === game) return;
  game = next;
  sound.click();
  world.setState(game, game.allocations);
  renderDynamic();
  saveGame();
}

function handleAreaOpen(index) {
  if (isCompactViewport()) {
    $('#left-hud').classList.remove('mobile-open');
    if (DIRECT_VARS.includes(index)) setMobileSheet(false);
  }
  openAreaModal(index);
}

function renderDynamic() {
  const running = game.status === 'running';
  const values = game.values;
  const spent = spentAP(game.allocations);
  const preview = running ? getForecast(game, game.allocations) : game;

  $('#top-round').textContent = String(game.completedRounds === game.maxRounds ? game.maxRounds : game.round);
  $('#top-max-round').textContent = `/ ${game.maxRounds}`;
  const activeSystem = getPoliticalSystem(game.systemId);
  $('#top-country-pill').textContent = activeSystem.id === 'klassik' ? COUNTRIES[game.countryId].name : `${activeSystem.name} · ${COUNTRIES[game.countryId].name}`;
  $('#country-kicker').textContent = activeSystem.id === 'klassik' ? `${COUNTRIES[game.countryId].name} · ${COUNTRIES[game.countryId].type}` : `${activeSystem.name}-Modell · ${COUNTRIES[game.countryId].type}`;
  $('#policy-year').textContent = String(game.round);
  document.querySelectorAll('[data-tick]').forEach(el => {
    const r = Number(el.dataset.tick);
    el.classList.toggle('done', r <= game.completedRounds);
    el.classList.toggle('current', r === game.round && running);
  });

  const health = Math.round(values.reduce((sum, v, i) => sum + qualityOf(i, v), 0) / 8 * 100);
  $('#health-number').textContent = String(health);
  const ring = $('#health-ring');
  ring.style.strokeDashoffset = String(188.5 * (1 - health / 100));
  ring.style.stroke = TONE_HEX[health >= 78 ? 'good' : health >= 62 ? 'ok' : health >= 48 ? 'mid' : health >= 35 ? 'warn' : 'bad'];
  const overallLabel = health >= 78 ? 'Starkes Gleichgewicht' : health >= 62 ? 'Solider Zustand' : health >= 46 ? 'Durchwachsen' : health >= 26 ? 'Angespannte Ausgangslage' : 'Kritische Lage';
  const overallTone = health >= 78 ? 'good' : health >= 62 ? 'ok' : health >= 46 ? 'mid' : health >= 26 ? 'warn' : 'bad';
  $('#overall-badge').className = `tone-badge tone-${overallTone}`;
  $('#overall-badge').textContent = overallLabel;
  $('#overall-comment').textContent = overallSummary(values);
  const stabilityPct = clamp((values[7] + 11) / 41 * 100, 0, 100);
  $('#stability-fill').style.width = `${stabilityPct}%`;
  $('#stability-label').textContent = getZone(7, values[7]).label;

  const crisisBanner = $('#crisis-banner');
  if (values[7] <= -5) {
    crisisBanner.hidden = false; crisisBanner.className = 'crisis-banner';
    crisisBanner.textContent = `Akute Staatsstreich-Gefahr: Politik bei ${values[7]}. Ab −10 bricht die Regierung zusammen. Sofort Lebensqualität verbessern.`;
  } else if (values[7] < -1 || values[4] <= 6 || values[2] >= 23) {
    crisisBanner.hidden = false; crisisBanner.className = 'crisis-banner warn';
    crisisBanner.textContent = values[4] <= 6 ? 'Sozialer Notstand: niedrige Lebensqualität zieht Politikvertrauen und Vermehrungsrate nach unten.' : values[2] >= 23 ? 'Ökologischer Alarm: Die natürliche Selbstreinigung ist überfordert.' : 'Politisches Misstrauen: Unbequeme Beschlüsse werden schwerer durchsetzbar.';
  } else crisisBanner.hidden = true;

  renderAreas();
  renderFactionsCard();
  renderElectionBox();
  sound.ambient.update(values, sound.enabled && !document.hidden);
  const challengePill = $('#challenge-pill');
  if (challengePill) {
    if (game.challenge) {
      challengePill.hidden = false;
      challengePill.textContent = game.challenge.mode === 'daily' ? `Daily · ${game.challenge.key?.slice(5)}` : game.challenge.opponent ? `Duell vs ${game.challenge.opponent.n}` : 'Duell (dein Lauf)';
    } else challengePill.hidden = true;
  }

  $('#ap-current').textContent = String(game.ap);
  $('#ap-spent').textContent = String(spent);
  $('#peek-ap').textContent = String(Math.max(0, game.ap - spent));
  $('#ap-unspent-note').textContent = `${Math.max(0, game.ap - spent)} Punkte bleiben unverplant`;
  const tokenCount = clamp(Math.max(game.ap, spent, 14), 14, 36);
  $('#ap-tokens').innerHTML = Array.from({ length: tokenCount }, (_, i) => `<span class="ap-token ${i >= Math.max(game.ap, spent) ? 'empty' : i < spent ? 'spent' : ''}"></span>`).join('');
  $('#reset-alloc-btn').disabled = spent === 0 || simulating;

  renderSystemMechanics();
  if (buildingCardTarget && !$('#building-card').hidden) renderBuildingCard(buildingCardTarget);
  for (const idx of LEVER_ORDER) updateLeverCard(idx, preview);

  $('#forecast-ap').textContent = String(running ? preview.ap : game.ap);
  const totalInvest = DIRECT_VARS.reduce((s, k) => s + Math.max(0, game.allocations[k]), 0);
  const activeCuts = Math.abs(Math.min(0, game.allocations[1]));
  $('#forecast-note').textContent = running
    ? `Bei diesem Entwurf (${spent} AP Einsatz: ${totalInvest} Aufbau, ${activeCuts} Rückbau) bleiben voraussichtlich ${preview.ap} AP für Jahr ${game.completedRounds + 2} übrig.`
    : 'Die Regierungszeit ist beendet. Öffnen Sie die Bilanz für das Gesamtergebnis.';
  $('#budget-breakdown').innerHTML = (preview.budgetBreakdown || []).map(item => `<div class="budget-line"><span>${item.label}</span><b class="${item.value >= 0 ? 'pos' : 'neg'}">${item.value >= 0 ? '+' : ''}${item.value}</b></div>`).join('');

  const delayed = game.delayedEffects || [];
  const activeMods = game.modifiers || [];
  $('#delayed-box').innerHTML = `<button type="button" class="delayed-summary-btn" id="open-delayed-btn"><span><b>${delayed.length} verzögerte Nachwirkungen</b> · ${activeMods.length} laufende Programme</span>${icon('chevron', 15)}</button>`;
  $('#open-delayed-btn').addEventListener('click', openDelayedModal);
  renderScenarioBar();

  $('#simulate-btn').disabled = simulating;
  $('#simulate-btn').innerHTML = game.pendingEvent ? `Erst Ereignis entscheiden ${icon('alert', 17)}` : running ? `Haushalt verabschieden ${icon('arrow', 17)}` : `Ergebnis & Urkunde ansehen ${icon('chart', 16)}`;
  $('#policy-subnote').textContent = !running ? 'Die Amtszeit ist beendet. Klicken Sie, um Bilanz oder Urkunde wieder zu öffnen.' : game.pendingEvent ? 'Eine offene Ereigniskarte verlangt eine Entscheidung. Klicken Sie hier, um sie zu öffnen.' : 'Verrechnet Rückkopplungen, Nachwirkungen und neuen Haushalt.';
}

function updateLeverCard(idx, preview) {
  const alloc = game.allocations[idx] || 0;
  const value = game.values[idx];
  const card = document.querySelector(`[data-lever-card="${idx}"]`);
  card.classList.toggle('has-allocation', alloc !== 0);
  card.querySelector(`[data-lever-cur="${idx}"]`).textContent = fmt(value);
  const allocEl = card.querySelector(`[data-lever-alloc="${idx}"]`);
  allocEl.textContent = alloc > 0 ? `+${alloc}` : String(alloc);
  allocEl.classList.toggle('zero', alloc === 0);
  card.querySelector(`[data-lever-label="${idx}"]`).textContent = alloc === 0 ? 'kein Eingriff' : alloc > 0 ? `${alloc} AP geplant` : `${Math.abs(alloc)} AP Rückbau`;

  const range = card.querySelector(`[data-lever-range="${idx}"]`);
  const maxAlloc = Math.min(VARIABLES[idx].max - value, game.ap);
  const minAlloc = idx === 1 ? -Math.min(value, game.ap) : 0;
  range.min = String(minAlloc);
  range.max = String(Math.max(0, maxAlloc));
  range.value = String(clamp(alloc, minAlloc, Math.max(0, maxAlloc)));
  range.disabled = simulating || game.status !== 'running';
  range.title = `Bereich ${minAlloc} bis ${Math.max(0, maxAlloc)} Aktionspunkte · aktuell ${alloc}`;

  const minus = card.querySelector(`[data-step-btn="${idx}"][data-dir="-1"]`);
  const plus = card.querySelector(`[data-step-btn="${idx}"][data-dir="1"]`);
  minus.disabled = simulating || adjustAllocation(game, idx, -1) === game;
  plus.disabled = simulating || adjustAllocation(game, idx, 1) === game;

  const curPct = normalizeValue(idx, value);
  const nextPct = normalizeValue(idx, value + alloc);
  const baseEl = card.querySelector(`[data-lever-base="${idx}"]`);
  const ghostEl = card.querySelector(`[data-lever-ghost="${idx}"]`);
  baseEl.style.width = `${Math.min(curPct, nextPct)}%`;
  baseEl.style.background = TONE_HEX[toneForValue(idx, value)];
  ghostEl.style.left = `${Math.min(curPct, nextPct)}%`;
  ghostEl.style.width = `${Math.abs(nextPct - curPct)}%`;
  ghostEl.style.display = alloc ? 'block' : 'none';

  card.querySelector(`[data-lever-zone="${idx}"]`).textContent = getZone(idx, value + alloc).label;
  card.querySelector(`[data-lever-forecast="${idx}"]`).textContent = `Prognose: ${fmt(preview.values[idx])}`;
}

function renderAreas() {
  document.querySelectorAll('[data-area-row]').forEach(row => {
    const idx = Number(row.dataset.areaRow);
    const value = game.values[idx];
    row.classList.toggle('selected', world.selectedVar === idx);
    row.querySelector('[data-role="val"]').textContent = fmt(value);
    const delta = game.lastDeltas[idx] || 0;
    const deltaEl = row.querySelector('[data-role="delta"]');
    deltaEl.textContent = Math.abs(delta) >= 0.5 ? `${delta > 0 ? '+' : ''}${fmt(delta)}` : '';
    deltaEl.className = delta === 0 ? '' : (qualityOf(idx, value) - qualityOf(idx, value - delta)) > 0 ? 'area-delta pos' : 'area-delta neg';
    const fill = row.querySelector('[data-role="fill"]');
    fill.style.width = `${normalizeValue(idx, value)}%`;
    fill.style.background = TONE_HEX[toneForValue(idx, value)];
    const ghost = row.querySelector('[data-role="ghost"]');
    const alloc = game.allocations[idx] || 0;
    const allocPct = alloc ? (alloc / (VARIABLES[idx].max - VARIABLES[idx].min)) * 100 : 0;
    ghost.style.width = `${Math.abs(allocPct)}%`;
    ghost.style.background = alloc > 0 ? '#e4a341' : '#3c78b4';
    ghost.style.marginLeft = alloc > 0 ? `${normalizeValue(idx, value)}%` : '0';
    ghost.style.display = alloc && VARIABLES[idx].kind === 'direct' ? 'block' : 'none';
    row.querySelector('[data-role="zone"]').textContent = getZone(idx, value).label;
  });
}

function overallSummary(values) {
  if (isIdealState(values)) return 'Alle acht Bereiche ziehen gemeinsam an einem Strang.';
  if (values[7] <= -4) return 'Das politische Fundament bröckelt. Handlungsfähigkeit sinkt.';
  if (values[2] >= 19) return 'Die Umweltbelastung überfordert die natürlichen Kreisläufe.';
  if (values[4] < 11) return 'Der Alltag vieler Menschen ist hart – Proteste nehmen zu.';
  if (values[1] >= 22) return 'Hohe Produktion, aber Überkapazität und Umweltdruck.';
  if (values[0] < 5) return 'Raubbau und Reparaturbetrieb ohne tiefe Erneuerung.';
  return 'Das System hält die Balance – einzelne Ketten verdienen Beobachtung.';
}

function setTicker(title, text) {
  $('#ticker-title').textContent = title;
  $('#ticker-text').textContent = text;
  $('#last-trace-btn').disabled = !(game.lastTrace && game.lastTrace.length);
}

function setMobileSheet(open) {
  if (!isCompactViewport()) {
    policyCollapsed = !open;
    $('#policy-panel').classList.toggle('collapsed', policyCollapsed);
    const peek = $('#mobile-policy-peek');
    peek.hidden = !policyCollapsed;
    peek.classList.toggle('desktop-peek', policyCollapsed);
    refreshInsets(false);
    return;
  }
  document.body.classList.toggle('mobile-sheet-closed', !open);
  refreshInsets(false);
}

function openModal(html, options = {}) {
  if (replayActive) stopReplay();
  closeModal(false);
  modalRoot.innerHTML = `<div class="modal-backdrop"><div class="modal ${options.className || ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  const backdrop = modalRoot.querySelector('.modal-backdrop');
  const modal = modalRoot.querySelector('.modal');
  activeModal = { locked: Boolean(options.locked), onClose: options.onClose || null, element: modal, type: options.type || '' };
  if (!options.locked) {
    backdrop.addEventListener('click', ev => { if (ev.target === backdrop) closeModal(true); });
  }
  modal.querySelectorAll('[data-close-modal]').forEach(btn => btn.addEventListener('click', () => closeModal(true)));
  hydrateIcons(modal);
  if (options.onMount) options.onMount(modal);
  const focusTarget = modal.querySelector('button:not(:disabled), input:not(:disabled)');
  if (focusTarget && options.autoFocus !== false) setTimeout(() => focusTarget.focus({ preventScroll: true }), 30);
}

function closeModal(invokeCallback = true) {
  const current = activeModal;
  activeModal = null;
  modalRoot.innerHTML = '';
  if (invokeCallback && current?.onClose) current.onClose();
}

function closeButton() {
  return `<button type="button" class="modal-close" data-close-modal aria-label="Dialog schließen">${icon('close', 18)}</button>`;
}

function systemFlagMini(systemId) {
  if (systemId === 'usa') return `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#f5f2ea"/><path d="M0 2h24M0 6h24M0 10h24M0 14h24" stroke="#c94037" stroke-width="2"/><rect width="10" height="8.5" fill="#284d86"/></svg>`;
  if (systemId === 'china') {
    const star = (cx, cy, r) => {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const rad = i % 2 === 0 ? r : r * 0.42;
        return `${(cx + Math.cos(a) * rad).toFixed(2)},${(cy + Math.sin(a) * rad).toFixed(2)}`;
      }).join(' ');
      return `<polygon points="${pts}" fill="#f5cf49"/>`;
    };
    return `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#d9342b"/>${star(5.4, 5.2, 2.5)}${star(10.2, 2.5, 0.95)}${star(11.6, 4.8, 0.95)}${star(11.5, 7.8, 0.95)}${star(10.0, 10.2, 0.95)}</svg>`;
  }
  if (systemId === 'eu') return `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#2a559e"/><circle cx="12" cy="8" r="4.3" fill="none" stroke="#f3cb45" stroke-width="1.7" stroke-dasharray="1.4 1.5"/></svg>`;
  return `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#2f6f73"/><path d="M5 12 12 4l7 8Z" fill="none" stroke="#f4c56d" stroke-width="1.6"/></svg>`;
}

function terrainOptionsHtml(selected) {
  return Object.values(COUNTRIES).map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${c.name} (${c.type})</option>`).join('');
}

function systemChoiceCardHtml(systemId) {
  const s = POLITICAL_SYSTEMS[systemId];
  const pros = s.strengths.map(t => `<div class="system-trait pro"><b>+</b><span>${t}</span></div>`).join('');
  const cons = s.tradeoffs.map(t => `<div class="system-trait con"><b>–</b><span>${t}</span></div>`).join('');
  return `<article class="system-choice" data-system-card="${systemId}">
    <div class="system-choice-art" data-system-art="${systemId}">${systemArt(systemId)}<span class="system-choice-badge">${s.badge}</span></div>
    <div class="system-choice-copy">
      <div class="system-choice-title"><h4>${s.name}</h4><span class="system-flag-chip">${systemFlagMini(systemId)}</span></div>
      <p class="system-alignment">${s.alignment}</p>
      <div class="system-pros-cons">${pros}${cons}</div>
      <div class="system-special-box"><b>System-Macht & Sonderregeln</b>${s.specialSummary}</div>
      <label class="terrain-select-label">Ökologische Start-Landschaft
        <select class="terrain-select" data-system-terrain="${systemId}">${terrainOptionsHtml(s.defaultTerrain)}</select>
      </label>
      <button type="button" class="btn ${systemId === 'usa' ? 'primary' : systemId === 'china' ? 'accent' : 'secondary'}" data-start-system="${systemId}">Als ${s.name} regieren ${icon('arrow', 16)}</button>
    </div>
  </article>`;
}

function challengeIntroHtml() {
  const daily = todayDailyChallenge();
  const o = pendingDuelChallenge;
  const duelCard = o ? (() => {
    const oppScore = computeLeaderboardScore(o.v, o.r, o.st).score;
    const sysName = getPoliticalSystem(o.y).name;
    return `<div class="duel-invite-banner"><div class="duel-invite-copy"><span class="eyebrow">DUELL-HERAUSFORDERUNG VON ${escHtml(o.n.toUpperCase())}</span>
      <h4>${escHtml(o.n)} hat ${oppScore} Punkte geholt (${o.r} Runden · ${sysName})</h4>
      <p>Gleiche Ereignis-Reihenfolge (Seed #${o.s}). Übernimm für den fairsten Vergleich Land und Modell der Herausforderung.</p></div>
      <div class="inline-actions"><button type="button" class="btn accent" id="start-duel-from-link-btn">Duell gegen ${escHtml(o.n)} starten ${icon('arrow', 15)}</button><button type="button" class="btn ghost tiny" id="dismiss-duel-link-btn">Nur frei spielen</button></div></div>`;
  })() : '';
  return `<div class="challenge-intro-wrap">
    ${duelCard}
    <div class="daily-duel-bar">
      <div class="daily-box"><div class="daily-box-head"><span class="eyebrow">DAILY CHALLENGE · GLEICHE BEDINGUNGEN FÜR ALLE</span><b>${escHtml(daily.shortLabel)}</b></div>
        <p>Heute eine feste Ereigniskette (Seed #${daily.seed.toString(16).slice(0, 5)}) – die Daily-Bestenliste misst nur diese Bedingungen. Wähle deine Machtform:</p>
        <div class="inline-actions"><button type="button" class="btn primary tiny" data-daily-system="usa">Daily USA</button><button type="button" class="btn accent tiny" data-daily-system="china">Daily China</button><button type="button" class="btn secondary tiny" data-daily-system="eu">Daily Europa</button></div>
      </div>
      <div class="duel-own-box"><span class="eyebrow">FREUNDE-DUELL PER LINK</span><p>Spiele deinen Lauf mit festem Seed, schick am Ende den Link an Freunde – sie spielen die exakt gleichen Ereignisse und bekommen den Direktvergleich.</p><button type="button" class="btn secondary tiny" id="start-own-duel-btn">${icon('sparkle', 13)} Eigenen Duell-Lauf starten</button></div>
    </div>
  </div>`;
}

function startDailyChallenge(systemId = 'usa') {
  const daily = todayDailyChallenge();
  const sys = POLITICAL_SYSTEMS[systemId] ? systemId : 'usa';
  const terrain = POLITICAL_SYSTEMS[sys]?.defaultTerrain || 'kybernetien';
  startNewGame(terrain, {
    systemId: sys,
    dynamicEvents: true,
    coupRisk: true,
    tutorial: false,
    challenge: { mode: 'daily', key: daily.key, seed: daily.seed }
  });
}

function startOwnDuelRun(opponent = null, systemId = null, countryId = null) {
  const seed = opponent?.s || randomDuelSeed();
  const y = systemId || opponent?.y || 'usa';
  const c = countryId || opponent?.c || POLITICAL_SYSTEMS[y]?.defaultTerrain || 'kybernetien';
  startNewGame(c, {
    systemId: y,
    dynamicEvents: true,
    coupRisk: true,
    tutorial: false,
    challenge: { mode: 'duel', seed, opponent: opponent || null }
  });
}

function openIntro(fromGame = false) {
  const saved = readSavedGame();
  const options = game.options || { dynamicEvents: true, coupRisk: true, tutorial: true };
  const classicCards = Object.values(COUNTRIES).map(c => `<article class="country-choice">
      <div class="country-illustration">${countryArt(c.id)}<span class="difficulty-chip">${c.difficulty}</span></div>
      <div class="country-choice-copy"><div class="country-type-line">${c.type}</div><h4>${c.name}</h4><p class="country-tagline">${c.tagline}</p>
      <button type="button" class="btn secondary" data-start-country="${c.id}" style="margin-top:10px">Klassik: ${c.name}</button></div>
    </article>`).join('');
  const savedSystem = POLITICAL_SYSTEMS[saved?.systemId] || POLITICAL_SYSTEMS.klassik;
  const savedLabel = saved ? (savedSystem.id === 'klassik' ? COUNTRIES[saved.countryId].name : `${savedSystem.name}-Modell in ${COUNTRIES[saved.countryId].name}`) : '';

  openModal(`${!fromGame && !started ? '' : closeButton()}
    <div class="intro-top">
      <div class="intro-brand-row">
        <div>
          <span class="eyebrow light">KYBERNETISCHE SIMULATION · DREI POLITISCHE SYSTEME</span>
          <h1 class="intro-title">worldeco <span>Welche Machtform regiert?</span></h1>
          <p class="intro-subtitle">Spielen Sie USA, China oder Europa mit ihren eigenen politischen Stärken, Nachteilen und Sonderaktionen. Jede Machtform hat echte Vorteile – und andere Mechanismen, mit denen sie scheitern kann.</p>
        </div>
        <span class="intro-badge">v${appMeta.version} · 3 Systeme</span>
      </div>
    </div>
    <div class="intro-countries">
      ${saved ? `<div class="saved-game-bar"><div><b>Gespeicherter Spielstand</b><p>${savedLabel} · Runde ${saved.round} · lokal gespeichert</p></div><button type="button" class="btn secondary" data-resume-saved>${icon('play', 15)} Fortsetzen</button></div>` : ''}
      ${challengeIntroHtml()}
      <div class="section-kicker-row"><h3>Wählen Sie Ihr politisches Modell</h3><span class="eyebrow">Jedes System hat echte Vorteile</span></div>
      <div class="system-choice-grid">${['usa', 'china', 'eu'].map(systemChoiceCardHtml).join('')}</div>
      <div class="classic-mode-bar"><span><b>worldeco Klassik</b> mit Original-Regeln – in Kybernetien, Kybinnien oder Kyborien.</span><button type="button" class="btn ghost tiny" id="toggle-classic-btn">Klassik anzeigen</button></div>
      <div class="country-choice-grid classic-choice-grid" id="classic-grid" hidden>${classicCards}</div>
      <div class="classic-mode-bar"><span><b>Szenario-Aufträge</b> – drei kurze Herausforderungen mit messbarem Ziel</span><button type="button" class="btn ghost tiny" id="toggle-scenarios-btn">Szenarien anzeigen</button></div>
      <div class="scenario-picker-grid" id="scenario-grid" hidden>${SCENARIOS.map(s => `<article class="scenario-card"><span class="eyebrow">${s.tag}</span><h4>${s.name}</h4><p>${s.description}</p><p class="muted-copy" style="font-size:10.5px"><b>Ziel:</b> ${s.goalText}</p><button type="button" class="btn secondary tiny" data-start-scenario="${s.id}">Szenario starten ${icon('arrow', 13)}</button></article>`).join('')}</div>
    </div>
    <div class="intro-options">
      <div class="option-checks">
        <label class="check-label"><input type="checkbox" id="opt-events" ${options.dynamicEvents ? 'checked' : ''}/> Dynamische Ereigniskarten</label>
        <label class="check-label"><input type="checkbox" id="opt-coup" ${options.coupRisk ? 'checked' : ''}/> Staatsstreich-Gefahr</label>
        <label class="check-label"><input type="checkbox" id="opt-tutorial" ${options.tutorial ? 'checked' : ''}/> Spielhinweise</label>
        <label class="check-label"><input type="checkbox" id="opt-elections" ${options.elections !== false ? 'checked' : ''}/> Wahltermine & Wahlkampf</label>
      </div>
      <button type="button" class="btn ghost tiny" id="intro-leaderboard-btn">${icon('trophy', 15)} Bestenliste</button>
      <button type="button" class="btn ghost tiny" id="intro-help-btn">${icon('help', 15)} Regeln & Bedienung</button>
      <p class="intro-footnote">Politische Systemmodelle sind bewusste, spielerisch zugespitzte Archetypen. Basisprinzip: <a href="https://www.frederic-vester.de/deu/ecopolicy/" target="_blank" rel="noopener">ecopolicy</a> von Frederic Vester.</p>
    </div>`, {
    className: 'intro-modal', autoFocus: false, type: 'intro',
    onMount(modal) {
      modal.querySelectorAll('[data-start-system]').forEach(btn => btn.addEventListener('click', () => {
        const systemId = btn.dataset.startSystem;
        const countryId = modal.querySelector(`[data-system-terrain="${systemId}"]`).value;
        startNewGame(countryId, {
          systemId,
          dynamicEvents: modal.querySelector('#opt-events').checked,
          coupRisk: modal.querySelector('#opt-coup').checked,
          tutorial: modal.querySelector('#opt-tutorial').checked,
          elections: modal.querySelector('#opt-elections')?.checked !== false
        });
      }));
      modal.querySelectorAll('[data-start-country]').forEach(btn => btn.addEventListener('click', () => {
        startNewGame(btn.dataset.startCountry, {
          systemId: 'klassik',
          dynamicEvents: modal.querySelector('#opt-events').checked,
          coupRisk: modal.querySelector('#opt-coup').checked,
          tutorial: modal.querySelector('#opt-tutorial').checked,
          elections: modal.querySelector('#opt-elections')?.checked !== false
        });
      }));
      modal.querySelector('#toggle-classic-btn').addEventListener('click', ev => {
        const grid = modal.querySelector('#classic-grid');
        grid.hidden = !grid.hidden;
        ev.currentTarget.textContent = grid.hidden ? 'Klassik anzeigen' : 'Klassik ausblenden';
      });
      modal.querySelector('#toggle-scenarios-btn')?.addEventListener('click', ev => {
        const grid = modal.querySelector('#scenario-grid');
        grid.hidden = !grid.hidden;
        ev.currentTarget.textContent = grid.hidden ? 'Szenarien anzeigen' : 'Szenarien ausblenden';
      });
      modal.querySelectorAll('[data-start-scenario]').forEach(btn => btn.addEventListener('click', () => {
        const s = getScenario(btn.dataset.startScenario);
        if (!s) return;
        startNewGame(s.countryId, {
          systemId: s.systemId,
          scenarioId: s.id,
          dynamicEvents: modal.querySelector('#opt-events').checked,
          coupRisk: modal.querySelector('#opt-coup').checked,
          tutorial: false
        });
      }));
      const resumeBtn = modal.querySelector('[data-resume-saved]');
      if (resumeBtn) resumeBtn.addEventListener('click', () => {
        const raw = readSavedGame();
        if (raw) resumeSavedGame(raw);
      });
      modal.querySelector('#intro-help-btn').addEventListener('click', () => openHelpModal(() => openIntro(fromGame)));
      modal.querySelector('#intro-leaderboard-btn').addEventListener('click', () => leaderboardUi?.openLeaderboard({ fromIntro: true }));
      modal.querySelectorAll('[data-daily-system]').forEach(btn => btn.addEventListener('click', () => startDailyChallenge(btn.dataset.dailySystem)));
      modal.querySelector('#start-duel-from-link-btn')?.addEventListener('click', () => { if (pendingDuelChallenge) startOwnDuelRun(pendingDuelChallenge); });
      modal.querySelector('#dismiss-duel-link-btn')?.addEventListener('click', () => { pendingDuelChallenge = null; try { history.replaceState({}, '', location.pathname); } catch { /* ignore */ } openIntro(fromGame); });
      modal.querySelector('#start-own-duel-btn')?.addEventListener('click', () => startOwnDuelRun(null));
    }
  });
}

function startNewGame(countryId, options = game.options) {
  const challenge = options.challenge && typeof options.challenge === 'object' ? structuredClone(options.challenge) : null;
  const opts = { ...options, systemId: options.systemId || game.systemId || 'klassik' };
  if (challenge?.seed) opts.seed = challenge.seed;
  game = createInitialState(countryId, opts);
  game.challenge = challenge;
  if (challenge) game.options.dynamicEvents = true;
  const authState = authUi?.auth?.snapshot?.();
  game.saveScope = authState?.authenticated && authState.user?.id ? `user_${authState.user.id}` : 'local';
  game.ownerId = game.saveScope === 'local' ? null : game.saveScope.slice(5);
  game.runId = makeRunId();
  game.scenarioId = options.scenarioId && getScenario(options.scenarioId) ? options.scenarioId : null;
  game.scenarioStats = createScenarioStats();
  if (authState?.authenticated && authState.user && game.saveScope !== 'local') game.playerName = authState.user.displayName || authState.user.username;
  if (replayActive) stopReplay();
  setCinemaMode(false);
  started = true;
  simulating = false;
  leftCollapsed = false; policyCollapsed = false;
  document.body.classList.remove('pre-game');
  $('#left-hud').classList.remove('collapsed', 'mobile-open');
  $('#policy-panel').classList.remove('collapsed');
  $('#restore-left-btn').hidden = false;
  $('#mobile-policy-peek').hidden = true;
  if (isCompactViewport()) document.body.classList.add('mobile-sheet-closed');
  else document.body.classList.remove('mobile-sheet-closed');
  setNetworkOpen(false);
  closeModal(false);
  world.resize();
  world.setCountry(countryId);
  world.setState(game, game.allocations);
  world.pinsHidden = false;
  world.selectedVar = null;
  world.selectedBuilding = null;
  world.cutawayMode = 'auto';
  hideBuildingCard(false);
  updateCutawayButton();
  world.lightMode = 'day';
  refreshInsets(true);
  const activeSystem = getPoliticalSystem(game.systemId);
  setTicker(`Willkommen: ${activeSystem.id === 'klassik' ? COUNTRIES[countryId].name : `${activeSystem.name}-Modell in ${COUNTRIES[countryId].name}`}.`, `Sie starten mit ${game.ap} Aktionspunkten. ${activeSystem.id === 'klassik' ? COUNTRIES[countryId].tagline : activeSystem.tagline}`);
  if (game.challenge) {
    if (game.challenge.mode === 'daily') {
      toast(`Daily Challenge gestartet – gleiche Ereignis-Reihenfolge für alle (Seed #${game.challenge.seed.toString(16).slice(0, 6)})`, 'good');
    } else {
      toast(game.challenge.opponent ? `Duell gegen ${game.challenge.opponent.n} – dieselben Ereignisse, jetzt besser regieren!` : 'Duell-Lauf gestartet – am Ende per Link an Freunde weitergeben', 'good');
    }
  }
  $('#onboarding-tip').hidden = !game.options.tutorial;
  renderAll();
  saveGame();
  toast(`${activeSystem.id === 'klassik' ? COUNTRIES[countryId].name : `${activeSystem.name}-Modell`}: Amtszeit begonnen`, 'good');
}

function resumeSavedGame(raw) {
  game = normalizeLoadedGame(raw);
  started = true;
  if (replayActive) stopReplay();
  setCinemaMode(false);
  document.body.classList.remove('pre-game');
  $('#left-hud').classList.remove('collapsed', 'mobile-open');
  $('#policy-panel').classList.remove('collapsed');
  $('#restore-left-btn').hidden = false;
  if (isCompactViewport()) document.body.classList.add('mobile-sheet-closed');
  closeModal(false);
  setNetworkOpen(false);
  world.resize();
  world.setCountry(game.countryId);
  world.setState(game, game.allocations);
  world.pinsHidden = false;
  refreshInsets(true);
  setTicker(`Spielstand geladen: Runde ${game.round} in ${COUNTRIES[game.countryId].name}.`, overallSummary(game.values));
  renderAll();
  toast('Gespeichertes Spiel wiederhergestellt', 'good');
  if (game.status === 'coup') openEndModal('coup');
  else if (game.status === 'collapse') openEndModal('collapse');
  else if (game.status === 'paradise') openParadiseModal();
  else if (game.status === 'finished') openCertificateModal();
  else if (game.pendingEvent) openEventModal();
}

function openAreaModal(index, focusWhy = false) {
  const v = VARIABLES[index];
  const value = game.values[index];
  const tone = toneForValue(index, value);
  const zones = [...v.zones].sort((a, b) => a.min - b.min);
  const span = v.max - v.min;
  const bands = zones.map((z, i) => {
    const end = i + 1 < zones.length ? zones[i + 1].min : v.max;
    const width = Math.max(1.5, ((end - z.min) / span) * 100);
    const color = TONE_HEX[z.score >= 10 ? 'good' : z.score >= 6 ? 'ok' : z.score >= 5 ? 'mid' : z.score >= 3 ? 'warn' : 'bad'];
    return `<div class="zone-band" style="width:${width}%;background:${color}55" title="${z.label}"></div>`;
  }).join('');
  const incoming = LINKS.filter(l => l.to === index);
  const outgoing = LINKS.filter(l => l.from === index && l.to !== index);
  const direct = v.kind === 'direct';
  const alloc = game.allocations[index] || 0;

  openModal(`${closeButton()}
    <div class="modal-body">
      <div class="modal-header">
        <span class="eyebrow">${direct ? 'Direkt steuerbarer Hebel' : 'Indirekt beeinflusster Bereich'} · ${v.short}</span>
        <h2>${v.name}</h2>
        <p class="modal-lead">${v.description}</p>
      </div>
      <div class="report-hero" style="background:${v.color}">
        <div class="report-ap-big"><strong>${fmt(value)}</strong><span>${v.unit} · Skala ${v.min} bis ${v.max}</span></div>
        <div><span class="eyebrow light">AKTUELLER ZUSTAND</span><h3 style="color:#fff">${getZone(index, value).label}</h3><p style="color:rgba(255,255,255,.85)">${v.effectNote}</p></div>
      </div>
      <div class="zone-scale">${bands}<div class="zone-scale-marker" style="left:${normalizeValue(index, value)}%"></div></div>
      <div class="zone-scale-labels"><span>${v.min}</span><span>Zielbereiche und Belastungszonen</span><span>${v.max}</span></div>
      ${areaWhySectionHtml(index)}
      ${direct ? `<div class="area-modal-invest">
        <div><p>Direkt in diesem Haushalt geplant: <b>+${alloc === 0 ? '0' : ''}${alloc}</b></p><small class="muted-copy">${index === 1 ? 'Produktion darf auch zurückgebaut werden – Rückbau kostet ebenfalls AP.' : 'Ausbau kostet 1 Aktionspunkt je Stufe.'}</small></div>
        <div class="inline-actions">
          <button type="button" class="step-btn" data-area-step="-1" ${adjustAllocation(game, index, -1) === game ? 'disabled' : ''}>${icon('minus', 17)}</button>
          <button type="button" class="step-btn step-plus" data-area-step="1" ${adjustAllocation(game, index, 1) === game ? 'disabled' : ''}>${icon('plus', 17)}</button>
        </div>
      </div>` : ''}
      <div class="two-col">
        <div class="subpanel"><h4>Wovon hängt ${v.name} ab?</h4><div class="effect-pills">${incoming.map(l => `<button class="effect-pill" type="button" data-modal-link="${l.nr}">← ${l.from === index ? 'Eigendynamik' : VARIABLES[l.from].name}</button>`).join('')}</div></div>
        <div class="subpanel"><h4>Was verändert ${v.name}?</h4><div class="effect-pills">${outgoing.length ? outgoing.map(l => `<button class="effect-pill" type="button" data-modal-link="${l.nr}">→ ${l.to === 8 ? 'Aktionspunkte (Budget)' : VARIABLES[l.to].name}</button>`).join('') : '<span class="muted-copy">Keine direkten Folgeverbindungen im Netz.</span>'}</div></div>
      </div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn secondary" id="area-focus-btn">${icon('target', 16)} Im Land hineinzoomen</button>
      <button type="button" class="btn secondary" id="area-network-btn">${icon('network', 16)} Im Wirkungsnetz</button>
      <span class="spacer"></span>
      <button type="button" class="btn primary" data-close-modal>Schließen</button>
    </div>`, {
    onMount(modal) {
      modal.querySelectorAll('[data-area-step]').forEach(btn => btn.addEventListener('click', () => {
        applyDraftStep(index, Number(btn.dataset.areaStep));
        openAreaModal(index);
      }));
      modal.querySelectorAll('[data-modal-link]').forEach(btn => btn.addEventListener('click', () => openNetworkForLink(Number(btn.dataset.modalLink))));
      modal.querySelector('#area-focus-btn').addEventListener('click', () => {
        closeModal(false); setNetworkOpen(false); setMobileSheet(false);
        world.focusVar(index);
      });
      modal.querySelector('#area-network-btn').addEventListener('click', () => {
        closeModal(false); setNetworkOpen(true);
        networkView.highlightedLinks = null;
        networkView.selectedNode = index; networkView.selectedLink = null;
        networkView.render(game);
      });
      modal.querySelector('#why-network-highlight')?.addEventListener('click', () => {
        const links = relatedLinksForArea(game.lastTrace, index);
        closeModal(false); setNetworkOpen(true);
        networkView.selectedNode = null; networkView.selectedLink = null;
        networkView.highlightedLinks = new Set(links);
        networkView.render(game);
      });
      if (focusWhy) setTimeout(() => modal.querySelector('#area-why-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 40);
    }
  });
}

function fmtSigned(v) {
  const n = Math.round(Number(v || 0) * 10) / 10;
  return `${n > 0 ? '+' : ''}${fmt(n)}`;
}

function areaWhySectionHtml(index) {
  const attr = game.lastAttribution?.perArea?.[index];
  const chains = topChainsForArea(game.lastTrace, index, 5);
  if (!attr) {
    return `<div class="why-panel" id="area-why-section"><b>Warum hat sich ${VARIABLES[index].name} verändert?</b><p class="body-copy" style="margin-top:5px">Noch ist keine Haushaltsrunde abgeschlossen. Nach der ersten Runde zerlegen wir hier exakt, was dein Haushalt, alte Spätfolgen und die Systemeigendynamik jeweils beigetragen haben.</p></div>`;
  }
  const leverChips = attr.levers.map(l => `<span class="lever-share-chip">${l.name} <b>${fmtSigned(l.delta)}</b></span>`).join('') || '<span class="muted-copy">Kein nennenswerter Anteil der 4 Hebel.</span>';
  return `<div class="why-panel" id="area-why-section">
    <span class="eyebrow">WARUM? · EXAKTE ZERLEGUNG AUS RUNDE ${game.lastAttribution.round}</span>
    <div class="why-metrics">
      <div class="why-metric"><b style="color:#237454">${fmtSigned(attr.policy)}</b><span>Durch deinen Haushalt</span></div>
      <div class="why-metric"><b style="color:#315f9e">${fmtSigned(attr.prior)}</b><span>Alte Spätfolgen / Programme</span></div>
      <div class="why-metric"><b style="color:#8f6a1c">${fmtSigned(attr.system)}</b><span>Systemeigendynamik</span></div>
    </div>
    <p class="compact-note">Summe = Nettoveränderung <b>${fmtSigned(attr.total)}</b>. Synergien zwischen den Hebeln werden fair über Shapley-Werte aufgeteilt.</p>
    <h4 class="inspector-subhead" style="margin-top:10px">Beitrag der 4 Hebel zu diesem Bereich</h4>
    <div class="attribution-levers">${leverChips}</div>
    <h4 class="inspector-subhead" style="margin-top:10px">Wichtigste einzelne Verrechnungsschritte</h4>
    <div class="trace-list">${chains.length ? chains.map(t => `<div class="trace-item"><span><b>${t.type === 'invest' ? 'Direkter Haushalt' : t.type === 'delay' ? 'Spätfolge' : t.type === 'consensus' ? 'Konsens aus Vorjahr' : `Wirkweg ${t.order}`}</b> · ${t.label || VARIABLES[t.from].name}</span><b>${fmtSigned(t.delta)}</b></div>`).join('') : '<p class="body-copy">Keine Einzeländerung in dieser Runde.</p>'}</div>
    <div class="inline-actions" style="margin-top:10px"><button type="button" class="btn secondary tiny" id="why-network-highlight">${icon('network', 14)} Verbundene Wirkwege im Netz zeigen</button></div>
  </div>`;
}

function openDelayedModal() {
  const list = game.delayedEffects || [];
  const mods = game.modifiers || [];
  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">ZEITGEDÄCHTNIS DES SYSTEMS</span><h2>Verzögerung & Nachwirkung</h2>
    <p class="modal-lead">Vester-Logik heißt: Das Ergebnis einer guten oder schlechten Entscheidung trifft nicht immer dort ein, wo sie getroffen wurde – und nicht immer sofort.</p></div>
    <h4 class="inspector-subhead">Bereits im System gespeicherte Spätfolgen (${list.length})</h4>
    <div class="delayed-modal-list">${list.length ? list.map(d => `<div class="delayed-modal-item"><div><b>${d.label}</b><p>Zielbereich: ${VARIABLES[d.target].name}</p></div><span class="tone-badge tone-mid">fällig Runde ${d.dueRound} · ${d.amount > 0 ? '+' : ''}${fmt(d.amount)}</span></div>`).join('') : '<p class="body-copy">Derzeit warten keine zusätzlichen Spätfolgen in der Warteschlange.</p>'}</div>
    <h4 class="inspector-subhead">Laufende Programme und Ereigniseffekte (${mods.length})</h4>
    <div class="delayed-modal-list">${mods.length ? mods.map(m => `<div class="delayed-modal-item"><div><b>${m.label}</b><p>Wirkt noch ${m.remaining} Haushaltsjahre</p></div><span class="tone-badge tone-ok">aktiv</span></div>`).join('') : '<p class="body-copy">Keine laufenden Programme über die Runden hinweg.</p>'}</div>
  </div><div class="modal-footer"><button class="btn primary" data-close-modal type="button">Verstanden</button></div>`);
}

function openNetworkForLink(linkNr) {
  closeModal(false);
  setNetworkOpen(true);
  networkView.selectedLink = linkNr;
  networkView.selectedNode = null;
  networkView.render(game);
}

function setNetworkOpen(open) {
  networkOpen = Boolean(open);
  $('#network-view').hidden = !networkOpen;
  $('#toggle-network-btn').classList.toggle('active', networkOpen);
  world.pinsHidden = networkOpen || !world.labelsVisible;
  if (networkOpen) {
    closeModal(false);
    networkView.render(game);
  }
}

function getAdvisorWorkerInstance() {
  if (advisorWorkerFailed || typeof Worker === 'undefined') return null;
  if (!advisorWorker) {
    try {
      advisorWorker = new Worker(new URL('./advisor.worker.js', import.meta.url), { type: 'module' });
      advisorWorker.addEventListener('message', ev => {
        const { id, ok, analysis, error } = ev.data || {};
        const entry = advisorPending.get(id);
        if (!entry) return;
        advisorPending.delete(id);
        clearTimeout(entry.timer);
        if (ok) entry.resolve(analysis); else entry.reject(new Error(error || 'Beraterfehler'));
      });
      advisorWorker.addEventListener('error', () => {
        advisorWorkerFailed = true;
        for (const entry of advisorPending.values()) {
          clearTimeout(entry.timer);
          entry.reject(new Error('Berater-Worker nicht verfügbar'));
        }
        advisorPending.clear();
        try { advisorWorker?.terminate(); } catch { /* ignore */ }
        advisorWorker = null;
      });
    } catch {
      advisorWorkerFailed = true;
      return null;
    }
  }
  return advisorWorker;
}

function requestAdvisorAnalysis(state, draft) {
  const worker = getAdvisorWorkerInstance();
  if (!worker) return Promise.resolve().then(() => getAdvisorAnalysis(state, draft));
  const id = ++advisorReqSeq;
  const payload = compactForecastState(state);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      advisorPending.delete(id);
      reject(new Error('Berater-Zeitüberschreitung'));
    }, 2500);
    advisorPending.set(id, { resolve, reject, timer });
    try { worker.postMessage({ id, type: 'advise', state: payload, draft }); }
    catch (e) { clearTimeout(timer); advisorPending.delete(id); reject(e); }
  });
}

function openAdvisorModal() {
  if (simulating) return;
  if (!started) { toast('Starte zuerst eine Amtszeit, dann rechnet der KI-Berater für dein Land.', 'warn'); return; }
  const reqToken = ++advisorModalToken;
  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">KYBERNETISCHE SYSTEMBERATUNG · HINTERGRUND-WORKER</span><h2>Der KI-Berater denkt in Ketten</h2>
    <p class="modal-lead">Das Beratungsmodell rechnet im Hintergrund über hundert Strategien und Sonderaktionen über drei simulierte Jahre – die Landkarte bleibt dabei flüssig.</p></div>
    <div class="lb-loading" id="advisor-loading" style="padding:34px 10px"><span class="sim-spinner"></span><p>Systemketten und Sonderaktionen werden durchsimuliert …</p></div>
  </div>`, { className: 'advisor-modal', type: 'advisor' });

  const finish = (analysis) => {
    if (reqToken !== advisorModalToken || activeModal?.type !== 'advisor') return;
    renderAdvisorResultModal(analysis);
  };
  const fail = () => {
    try { finish(getAdvisorAnalysis(game, game.allocations)); } catch { if (activeModal?.type === 'advisor') closeModal(true); }
  };
  requestAdvisorAnalysis(game, game.allocations).then(finish).catch(fail);
}

function renderAdvisorResultModal(analysis) {
  const forecast = analysis.forecast || getThreeYearForecast(game, analysis.allocation);
  const baseline = analysis.baselineForecast || getThreeYearForecast(game, { 0: 0, 1: 0, 3: 0, 4: 0 });
  const planChips = LEVER_ORDER.map(idx => `<span class="advisor-plan-chip">${VARIABLES[idx].name} ${analysis.allocation[idx] > 0 ? '+' : ''}${analysis.allocation[idx]}</span>`).join('');
  const specialChip = analysis.special ? `<span class="advisor-plan-chip" style="background:#f3d28b;color:#4a3310">Sofort-Beschluss: ${analysis.special.label}</span>` : '';
  const systemNote = analysis.special
    ? `Diese Empfehlung enthält den Sonderbeschluss „${analysis.special.label}“${analysis.special.repay ? ' sowie Schuldentilgung' : ''}. Beim Übernehmen wird er sofort beschlossen und die restlichen AP im Haushaltsentwurf verplant.`
    : game.systemId === 'usa' ? 'Der Plan kommt ohne neue Kreditaufnahme aus und berücksichtigt Schuldenzinsen in der Mehrjahresbilanz.' : game.systemId === 'china' ? 'Die Prognose rechnet chinesische Planerträge und bei Bedarf einen passenden Fünfjahresplan ein.' : game.systemId === 'eu' ? 'Die Konsensverschiebung ist in der Prognose eingerechnet.' : '';
  const tableRows = [0, 1, 2, 3].map((step) => {
    const f = forecast[step], b = baseline[step];
    return `<tr><td>${step === 0 ? 'Heute' : `In ${step} ${step === 1 ? 'Jahr' : 'Jahren'}`}</td><td>${f.values[2]} <small>(${b.values[2]})</small></td><td>${f.values[4]} <small>(${b.values[4]})</small></td><td>${f.values[7]} <small>(${b.values[7]})</small></td><td>${f.values[1]} <small>(${b.values[1]})</small></td><td><b>${f.ap}</b></td></tr>`;
  }).join('');

  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">KYBERNETISCHE SYSTEMBERATUNG · SYSTEMBEWUSST</span><h2>Der KI-Berater denkt in Ketten</h2>
    <p class="modal-lead">Das Beratungsmodell testet Basisvarianten und passende Sonderaktionen deines politischen Systems über drei simulierte Jahre – im Web Worker ohne Blockieren der Oberfläche.</p></div>
    <div class="advisor-plan-card">
      <span class="eyebrow light">EMPFOHLENE STRATEGIE FÜR RUNDE ${game.round}</span>
      <h3>${analysis.title}</h3>
      <div class="advisor-plan-list">${specialChip}${planChips}</div>
      <p>${analysis.rationale}</p>
      ${systemNote ? `<p style="color:#f5d38e;margin-top:7px">${systemNote}</p>` : ''}
    </div>
    <div class="table-scroll"><table class="forecast-table"><thead><tr><th>Prognosezeitpunkt</th><th>Umweltlast</th><th>Lebensqualität</th><th>Politik</th><th>Produktion</th><th>Folge-AP</th></tr></thead><tbody>${tableRows}</tbody></table></div>
    <p class="compact-note">In Klammern: voraussichtlicher Wert ohne neue Investitionen. Ohne Zufallsereignisse berechnet; die Tabelle vergleicht den Empfehlungsplan mit Untätigkeit.</p>
    <div class="advisor-tips">${analysis.tips.map(t => `<div class="advisor-tip"><span>${icon('sparkle', 17)}</span><span>${t}</span></div>`).join('')}</div>
  </div><div class="modal-footer">
    <button type="button" class="btn ghost" data-close-modal>Später entscheiden</button>
    <span class="spacer"></span>
    <button type="button" class="btn primary" id="apply-advisor-btn">${icon('sparkle', 16)} ${analysis.special ? 'Sonderbeschluss + Entwurf übernehmen' : 'In den Haushaltsentwurf laden'}</button>
  </div>`, {
    className: 'advisor-modal', type: 'advisor',
    onMount(modal) {
      modal.querySelector('#apply-advisor-btn').addEventListener('click', () => {
        const specialUsed = Boolean(analysis.special);
        const next = applyAdvisorRecommendation(game, analysis);
        game = next;
        closeModal(false);
        world.setState(game, game.allocations);
        renderAll();
        saveGame();
        for (const key of DIRECT_VARS) {
          if (analysis.allocation[key] || (specialUsed && game.lastSystemAction?.applied?.some(a => a.target === key && a.delta))) {
            const card = document.querySelector(`[data-lever-card="${key}"]`);
            card?.classList.add('flash-highlight');
            setTimeout(() => card?.classList.remove('flash-highlight'), 1400);
          }
        }
        setMobileSheet(true);
        toast(specialUsed ? 'Sonderbeschluss ausgeführt und Restbudget im Entwurf verplant' : 'KI-Vorschlag geladen – Entwurf bleibt veränderbar', 'good');
      });
    }
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function openHistoryModal(returnCallback = null) {
  const balance = evaluateBalance(game);
  const historyValues = idx => game.history.map(h => h.values[idx]);
  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">SPIELVERLAUF, KENNZAHLEN & ARCHIV</span><h2>Die Regierungsbilanz</h2>
    <p class="modal-lead">${COUNTRIES[game.countryId].name} · ${game.completedRounds} von ${game.maxRounds} Runden abgeschlossen · aktueller Bilanzwert ${balance.score}/100 (${balance.rank}).</p></div>
    <div class="series-toggles">${VARIABLES.map((v, i) => `<button type="button" class="series-toggle ${visibleSeries.has(i) ? 'active' : ''}" data-series="${i}"><i style="background:${SERIES_COLORS[i]}"></i>${v.name}</button>`).join('')}</div>
    <div class="history-chart-wrap" id="history-chart-wrap">${historyChartSvg(game.history, [...visibleSeries])}</div>
    <p class="compact-note">Gemeinsame Rohwert-Skala wie im Original-Spielfeld (−10 bis 50). Aktionspunkte und Zwischenbudgets sind in der Rundenliste separat ausgewiesen.</p>
    <div class="history-bottom">
      <div class="subpanel" style="text-align:center"><h4>Strukturprofil heute</h4>${radarChartSvg(game.values, 240)}</div>
      <div>
        <div class="subpanel"><h4>Letzte Haushalte</h4><div class="table-scroll"><table class="forecast-table"><thead><tr><th>Runde</th><th>AP Folgejahr</th><th>Sanierung</th><th>Produktion</th><th>Lebensqualität</th><th>Politik</th></tr></thead><tbody>${game.history.slice(1).slice(-6).reverse().map(h => `<tr><td>${h.round}</td><td>${h.nextAP}</td><td>${fmt(h.values[0])}</td><td>${fmt(h.values[1])}</td><td>${fmt(h.values[4])}</td><td>${fmt(h.values[7])}</td></tr>`).join('') || '<tr><td colspan="6">Noch kein Haushalt verabschiedet.</td></tr>'}</tbody></table></div></div>
        <div class="subpanel" style="margin-top:10px"><h4>Ereignisprotokoll (${game.eventLog.length})</h4><div class="log-list">${game.eventLog.slice(0, 10).map(e => `<div class="log-entry"><b>R${e.round} · ${e.title}</b><br>${e.choice}</div>`).join('') || '<div class="log-entry">Bisher wurde keine dynamische Ereigniskarte entschieden.</div>'}</div></div>
      </div>
    </div>
    <div class="subpanel" style="margin-top:12px"><h4>Verlaufskurven der acht Bereiche</h4><div class="two-col">${VARIABLES.map((v, i) => `<div style="display:flex;align-items:center;justify-content:space-between;font-size:10.5px"><span>${v.name}</span>${sparklineSvg(historyValues(i), SERIES_COLORS[i], 95, 26)}</div>`).join('')}</div></div>
    <div class="subpanel" style="margin-top:12px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px"><h4 style="margin:0">Manuelle Speicherstände (3 Slots)</h4><button type="button" class="btn secondary tiny" id="replay-open-btn" ${game.history.length < 2 ? 'disabled' : ''}>${icon('play', 13)} Runden-Replay</button></div><div class="slot-grid" id="slot-grid"></div></div>
  </div><div class="modal-footer">
    <button type="button" class="btn ghost" id="export-game-btn">${icon('save', 15)} Spielstand JSON</button>
    <button type="button" class="btn ghost" id="export-png-btn">${icon('download', 15)} Landkarte PNG</button>
    <button type="button" class="btn secondary" id="import-game-btn">${icon('refresh', 15)} Laden</button>
    <span class="spacer"></span>
    <button type="button" class="btn primary" data-close-modal>Schließen</button>
  </div>`, {
    onMount(modal) {
      modal.querySelectorAll('[data-series]').forEach(btn => btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.series);
        if (visibleSeries.has(idx)) { if (visibleSeries.size > 1) visibleSeries.delete(idx); } else visibleSeries.add(idx);
        btn.classList.toggle('active', visibleSeries.has(idx));
        $('#history-chart-wrap').innerHTML = historyChartSvg(game.history, [...visibleSeries]);
      }));
      modal.querySelector('#export-game-btn').addEventListener('click', () => {
        downloadBlob(new Blob([JSON.stringify(game, null, 2)], { type: 'application/json' }), `worldeco-${game.countryId}-runde-${game.completedRounds}.json`);
        toast('Spielstand als JSON exportiert');
      });
      modal.querySelector('#export-png-btn').addEventListener('click', () => {
        worldCanvas.toBlob(blob => { if (blob) downloadBlob(blob, `worldeco-${game.countryId}-ansicht.png`); }, 'image/png');
        toast('Aktuelle Weltansicht als Bild gespeichert');
      });
      modal.querySelector('#import-game-btn').addEventListener('click', () => $('#import-input').click());
      renderSlots(modal);
      modal.querySelector('#replay-open-btn')?.addEventListener('click', () => { if (game.history.length >= 2) startReplay(); });
    },
    onClose: returnCallback
  });
}

function slotKey(slotIdx) {
  return `worleco.slot.v1.${game.saveScope || 'local'}.${slotIdx}`;
}

function readSlot(slotIdx) {
  try {
    const raw = localStorage.getItem(slotKey(slotIdx));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validSave(parsed) ? parsed : null;
  } catch { return null; }
}

function renderSlots(modal) {
  const grid = modal?.querySelector('#slot-grid');
  if (!grid) return;
  grid.innerHTML = [1, 2, 3].map(n => {
    const entry = readSlot(n);
    const label = entry ? `Runde ${entry.round} · ${entry.systemId && entry.systemId !== 'klassik' ? getPoliticalSystem(entry.systemId).name : COUNTRIES[entry.countryId].name}` : 'Leerer Speicherplatz';
    const dateStr = entry?.savedAt ? new Date(entry.savedAt).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    return `<div class="slot-card" data-slot-card="${n}">
      <h5>Slot ${n}</h5>
      <div><b>${label}</b>${dateStr ? `<br><span class="muted-copy">${dateStr}</span>` : '<br><span class="muted-copy">Noch nicht belegt</span>'}</div>
      <div class="slot-actions">
        <button type="button" class="btn primary tiny" data-slot-save="${n}">${entry ? 'Überschreiben' : 'Speichern'}</button>
        ${entry ? `<button type="button" class="btn secondary tiny" data-slot-load="${n}">Laden</button>` : ''}
      </div>
    </div>`;
  }).join('');
  grid.querySelectorAll('[data-slot-save]').forEach(btn => btn.addEventListener('click', () => {
    const n = Number(btn.dataset.slotSave);
    try {
      localStorage.setItem(slotKey(n), JSON.stringify({ ...game, savedAt: Date.now() }));
      renderSlots(modal);
      toast(`Slot ${n} gespeichert`, 'good');
    } catch { toast('Speichern fehlgeschlagen – Browser-Speicher voll?', 'warn'); }
  }));
  grid.querySelectorAll('[data-slot-load]').forEach(btn => btn.addEventListener('click', () => {
    const data = readSlot(Number(btn.dataset.slotLoad));
    if (!data) return;
    closeModal(false);
    resumeSavedGame({ ...data, saveScope: game.saveScope });
    toast(`Slot ${btn.dataset.slotLoad} geladen`, 'good');
  }));
}

function startReplay() {
  if (!game.history || game.history.length < 2) { toast('Es gibt noch keine abgeschlossenen Runden für ein Replay.', 'warn'); return; }
  closeModal(false);
  setNetworkOpen(false);
  hideBuildingCard(false);
  replayActive = true;
  replayIndex = game.history.length - 1;
  $('#replay-bar').hidden = false;
  replayPlaying = true;
  renderReplayBarShell();
  renderReplayStep();
  clearInterval(replayTimer);
  replayTimer = setInterval(() => {
    if (!replayActive) return;
    replayIndex = replayIndex + 1 >= game.history.length ? 0 : replayIndex + 1;
    renderReplayStep();
    updateReplayControlsUi();
  }, 1500);
  updateReplayControlsUi();
}

function renderReplayBarShell() {
  const bar = $('#replay-bar');
  bar.innerHTML = `<div class="replay-bar-head"><b>Runden-Replay · ${COUNTRIES[game.countryId].name}</b><span class="muted-copy" style="font-size:10.5px">Zeigt den Landkarten-Zustand jeder Runde (dein aktueller Spielstand bleibt unverändert)</span><button type="button" class="btn secondary tiny" id="replay-exit-btn">Beenden</button></div>
    <div class="replay-controls">
      <button type="button" class="btn secondary tiny" id="replay-prev-btn" aria-label="Vorherige Runde">‹</button>
      <button type="button" class="btn secondary tiny" id="replay-play-btn">Pause</button>
      <button type="button" class="btn secondary tiny" id="replay-next-btn" aria-label="Nächste Runde">›</button>
      <input type="range" id="replay-range" min="0" max="${game.history.length - 1}" value="${replayIndex}" aria-label="Runde im Replay wählen" />
    </div>
    <div id="replay-step-info"></div>`;
  bar.querySelector('#replay-exit-btn').addEventListener('click', stopReplay);
  bar.querySelector('#replay-prev-btn').addEventListener('click', () => { replayIndex = Math.max(0, replayIndex - 1); renderReplayStep(); updateReplayControlsUi(); });
  bar.querySelector('#replay-next-btn').addEventListener('click', () => { replayIndex = Math.min(game.history.length - 1, replayIndex + 1); renderReplayStep(); updateReplayControlsUi(); });
  bar.querySelector('#replay-play-btn').addEventListener('click', () => { toggleReplayPlay(); });
  bar.querySelector('#replay-range').addEventListener('input', ev => { replayIndex = Number(ev.target.value); renderReplayStep(); updateReplayControlsUi(); });
}

let replayPlaying = true;
function toggleReplayPlay() {
  replayPlaying = !replayPlaying;
  clearInterval(replayTimer);
  replayTimer = null;
  if (replayPlaying) {
    replayTimer = setInterval(() => {
      if (!replayActive) return;
      replayIndex = replayIndex + 1 >= game.history.length ? 0 : replayIndex + 1;
      renderReplayStep();
      updateReplayControlsUi();
    }, 1500);
  }
  updateReplayControlsUi();
}

function updateReplayControlsUi() {
  const range = $('#replay-range');
  if (range) { range.value = String(replayIndex); range.max = String(game.history.length - 1); }
  const playBtn = $('#replay-play-btn');
  if (playBtn) playBtn.textContent = replayPlaying && replayTimer ? 'Pause' : 'Abspielen';
}

function renderReplayStep() {
  const entry = game.history[replayIndex];
  if (!entry) return;
  replayIndex = Math.max(0, Math.min(game.history.length - 1, replayIndex));
  world.setState({ ...game, values: entry.values, allocations: entry.allocations || { 0: 0, 1: 0, 3: 0, 4: 0 } }, entry.allocations || {});
  const info = $('#replay-step-info');
  if (info) {
    info.innerHTML = `<div style="margin-top:8px;font-size:12px"><b>${entry.round === 0 ? 'Ausgangszustand' : `Nach Runde ${entry.round}`}</b> · Folgebudget <b>${entry.nextAP ?? entry.ap}</b> AP ${entry.deltas ? `· Politik ${entry.values[7]}` : ''}</div>
      <div class="replay-values">${VARIABLES.map((v, i) => `<span>${v.short}: <b>${fmt(entry.values[i])}</b>${entry.deltas ? ` (${entry.deltas[i] > 0 ? '+' : ''}${entry.deltas[i]})` : ''}</span>`).join('')}</div>`;
  }
}

function renderScenarioBar() {
  const bar = $('#scenario-bar');
  if (!bar) return;
  if (!started || !game.scenarioId || cinemaMode) { bar.hidden = true; return; }
  const ev = evaluateScenario(game);
  if (!ev) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.innerHTML = `<div class="scenario-bar-top"><b>Auftrag: ${ev.name}</b><button type="button" class="micro-btn" id="scenario-quit-btn" title="Szenario beenden und frei weiterspielen" aria-label="Szenario beenden">×</button></div>
    <div class="scenario-bar-progress">${ev.progressText} · ${ev.statusNote}</div>
    <div class="scenario-checks">${ev.checks.map(c => `<span class="scenario-check-pill ${c.met ? 'met' : ''}">${c.met ? '✓' : '○'} ${c.label}</span>`).join('')}</div>`;
  bar.querySelector('#scenario-quit-btn')?.addEventListener('click', () => {
    game.scenarioId = null;
    renderScenarioBar();
    saveGame();
    toast('Szenario beendet – du spielst jetzt im freien Modus weiter.');
  });
}

function setCinemaMode(on) {
  cinemaMode = Boolean(on);
  document.body.classList.toggle('cinema-mode', cinemaMode);
  const bar = $('#cinema-bar');
  if (bar) bar.hidden = !cinemaMode;
  $('#cinema-btn')?.classList.toggle('active', cinemaMode);
  world.pinsHidden = cinemaMode || networkOpen || !world.labelsVisible;
  if (cinemaMode && replayActive) stopReplay();
  refreshInsets(false);
  renderScenarioBar();
}

function focusNearestBuildingForCinema(types, fallbackVar, zoom = 2.4) {
  const pool = (world.data?.buildings || []).filter(b => types.includes(b.type) && b.w > 14 && b.d > 14);
  if (!pool.length) { world.focusVar(fallbackVar, zoom); return; }
  pool.sort((a, b) => (Math.abs(a.x - 760) + Math.abs(a.y - 600)) - (Math.abs(b.x - 760) + Math.abs(b.y - 600)));
  world.focusBuilding(pool[0], zoom);
}

function applyCinemaPreset(idx) {
  hideBuildingCard(false);
  if (idx === 0) { world.focusHall(2.25); world.selectedBuilding = world.hallBuilding; world.selectedVar = 1; }
  else if (idx === 1) focusNearestBuildingForCinema(['hospital', 'familycenter'], 4, 2.6);
  else if (idx === 2) focusNearestBuildingForCinema(['parliament', 'market', 'dome'], 7, 2.3);
  else if (idx === 3) focusNearestBuildingForCinema(['factory', 'powerplant', 'recycling'], 1, 2.4);
  else focusNearestBuildingForCinema(['school', 'library', 'university'], 3, 2.4);
  document.querySelectorAll('[data-cinema-preset]').forEach(b => b.classList.toggle('active', Number(b.dataset.cinemaPreset) === idx));
}

function openAccountSwitchDialog(state, proceed) {
  const activeLabel = state.authenticated && state.user ? `@${state.user.username || state.user.displayName}` : 'lokalen Spiel ohne Konto';
  const ownerLabel = game.playerName || (game.saveScope && game.saveScope.startsWith('user_') ? `Konto ${game.saveScope.slice(5, 11)}…` : 'lokalen Speicher');
  const accountSave = readSavedGameForScope(state.authenticated && state.user?.id ? `user_${state.user.id}` : 'local');
  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">KONTO GEWECHSELT · SPIELSTAND-SCHUTZ</span><h2>Wem gehört diese laufende Amtszeit?</h2>
    <p class="modal-lead">Diese Amtszeit wurde für <b>${ownerLabel}</b> begonnen. Jetzt ist <b>${activeLabel}</b> angemeldet. Dein Fortschritt und der Name auf der Urkunde bleiben geschützt.</p></div>
    <div class="special-list">
      <div class="subpanel"><h4>Laufende Amtszeit weiterspielen</h4><p class="body-copy">Autosave, Name und Bestenlisten-Zuordnung bleiben beim ursprünglichen Besitzer. Es wird nichts in das neue Konto überschrieben.</p></div>
      <div class="subpanel"><h4>Oder unter dem aktiven Konto neu beginnen</h4><p class="body-copy">Startet sofort eine frische Amtszeit in derselben Region und für das jetzt aktive Konto.</p></div>
    </div>
  </div><div class="modal-footer" style="flex-wrap:wrap;gap:8px">
    ${accountSave ? `<button type="button" class="btn ghost" id="as-resume-btn">Stand des aktiven Kontos laden (R${accountSave.round})</button>` : ''}
    <button type="button" class="btn secondary" id="as-new-btn">Neue Amtszeit für aktives Konto</button>
    <span class="spacer"></span>
    <button type="button" class="btn primary" id="as-keep-btn">Laufende Amtszeit weiterführen</button>
  </div>`, {
    className: 'account-switch-modal',
    onClose: () => { saveGame(); renderAll(); },
    onMount(modal) {
      const keep = () => { closeModal(true); toast(`Amtszeit bleibt für ${ownerLabel} gespeichert`); };
      modal.querySelector('#as-keep-btn').addEventListener('click', keep);
      modal.querySelector('#as-new-btn').addEventListener('click', () => {
        startNewGame(game.countryId, { ...game.options, scenarioId: null });
      });
      modal.querySelector('#as-resume-btn')?.addEventListener('click', () => {
        const raw = readSavedGameForScope(state.authenticated && state.user?.id ? `user_${state.user.id}` : 'local');
        if (raw) resumeSavedGame(raw);
      });
    }
  });
}

function stopReplay() {
  replayActive = false;
  clearInterval(replayTimer);
  replayTimer = null;
  const bar = $('#replay-bar');
  if (bar) bar.hidden = true;
  if (world) world.setState(game, game.allocations);
}

function openHelpModal(returnCallback = null) {
  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">ANLEITUNG & SYSTEMPRINZIP</span><h2>Denken in Rückkopplungen</h2>
    <p class="modal-lead">Ziel ist nicht, einen einzelnen Balken maximal groß zu machen. Sie suchen einen stabilen, lebenswerten Zustand, in dem sich die acht Bereiche über zwölf Haushaltsjahre gegenseitig tragen.</p></div>
    <div class="subpanel" style="margin-top:13px"><h4>Spielbare Machtformen im Überblick</h4><p class="body-copy"><b>USA:</b> Sehr hohes Budget und Kreditlinie bis +36 AP – Schulden kosten jährlich Zinsen und verschärfen Polarisierung. <b>China:</b> Ein-Parteien-Planung mit Planerträgen (3 Einsatz = 4 Wirkung), Fünfjahresplänen und sofortigem Haupteffekt, dafür schwächerer Selbstreinigung. <b>Europa:</b> Sozialstaat und Umweltnormen schützen das Gleichgewicht, aber rund 55 % jedes Beschlusses wirken erst im Folgejahr – Schnellverfahren kosten extra AP. Alles kombinierbar mit drei Start-Landschaften und auch im klassischen Originalmodus spielbar.</p><p class="body-copy" style="margin-top:7px"><b>Konto:</b> worldeco nutzt die Live-Auth von World Race. Benutzername und Passwort sind gemeinsam, Registrierungen gelten sofort in beiden Spielen. Passkeys sind technisch an die jeweilige Domain gebunden.</p></div>
    <div class="help-grid">
      <div class="help-card"><h4>Detail-Modell und Cutaway</h4><p>Ein Klick auf ein Gebäude öffnet seinen Schnitt und zeigt eine kleine Infokarte. Beim Hineinzoomen senken sich Fassaden und lösen sich die Dächer auf. Die Schichten-Taste rechts schaltet <b>Auto / Offen / Dach</b> um; die Ziel-Taste darüber fliegt direkt zur großen Terminalhalle.</p></div>
      <div class="help-card"><h4>1. Vier direkte Hebel</h4><p>Nur <b>Sanierung, Produktion, Lebensqualität und Aufklärung</b> steuern Sie direkt mit Aktionspunkten. Jeder Schritt kostet einen Punkt. Produktion darf auch abgebaut werden – der Umbau kostet ebenfalls AP.</p></div>
      <div class="help-card"><h4>2. Vier indirekte Bereiche</h4><p><b>Umweltbelastung, Politik, Bevölkerung und Vermehrungsrate</b> entwickeln sich als Folge des Systems. Die Richtung „mehr“ ist nicht überall besser: Umweltlast soll niedrig sein, Vermehrungsrate optimal bei etwa 13.</p></div>
      <div class="help-card"><h4>3. Haushalt und Restpunkte</h4><p>Pro Runde stehen begrenzte AP bereit. Unverplante Restpunkte und Beiträge aus Produktion, Vertrauen, Bevölkerung und Lebensqualität bilden das Budget des Folgejahres. Entwicklungshilfe unterstützt vor allem Kyborien anfangs.</p></div>
      <div class="help-card"><h4>4. Zeitverzögerung & Kipppunkte</h4><p>Manche Wirkungen treffen erst ein oder zwei Jahre später ein. Politik unter <b>−10</b> oder eine anhaltende Doppelkrise führt zum <b>Staatsstreich</b>. Alle acht Zielbereiche über zwei Runden bedeuten den <b>Paradieszustand</b>.</p></div>
      <div class="help-card"><h4>Kamera und Miniaturwelt</h4><p>Ziehen mit Maus oder Finger schwenkt die Kamera. Mausrad, Trackpad-Zwei-Finger-Geste, Pinch mit zwei Fingern, Doppelklick oder die Tasten <kbd>+</kbd> <kbd>−</kbd> <kbd>0</kbd> steuern den Zoom. Ein Klick auf Gebäude oder Pins öffnet den Bereich.</p></div>
      <div class="help-card"><h4>5. Fraktionen, Versprechen & Wahlen</h4><p>Fünf Interessengruppen (links „Interessengruppen“ oder Klick auf die Karte) reagieren unterschiedlich auf deinen Haushalt; ihr Mittelwert wirkt mit ±0 bis ±3 auf Politik. <b>Versprechen</b> geben dir Fristen mit Bonus oder Strafe. In <b>Jahr 6 und 12</b> stehen Wahlen an (China: Parteitag) – unter 45 % Zustimmung droht in Jahr 6 die Abwahl. Im Wahljahr kannst du gegen AP in den Wahlkampf gehen.</p></div>
      <div class="help-card"><h4>Daily, Duell, Weltreaktion & Ton</h4><p><b>Daily Challenge</b> und <b>Duell-Links</b> nutzen einen festen Seed für identische Ereignisfolgen – die Daily-Liste und Freunde-Tab stehen in der Bestenliste. Die Welt zeigt Sanierung über Dachgärten und Windtempo, Umwelt über Rauch & Dunst, Lebensqualität über Straßenleben. Die Lautstärketaste schaltet Effekte und leises Umgebungsgeräusch (Vögel, Stadt, Protest bei Unruhe) ein/aus.</p></div>
      <div class="help-card"><h4>Wirkungsnetz, KI & Tasten</h4><p><kbd>N</kbd> öffnet das Wirkungsnetz, <kbd>H</kbd> diese Hilfe, <kbd>Esc</kbd> schließt Dialoge. Der KI-Berater simuliert Strategien lokal über drei Jahre – ohne externe API. Spielstände werden automatisch lokal gespeichert.</p></div>
    </div>
    <p class="sources-note">Unabhängige Neuinszenierung mit eigenem Code, eigenen Grafiken und ergänztem Ereignis- und Prognosemodell. Fachlicher Bezug: <a href="https://www.frederic-vester.de/deu/ecopolicy/" target="_blank" rel="noopener">ecopolicy von Frederic Vester</a> und die offizielle <a href="https://www.system-logics.de/ecopolicy" target="_blank" rel="noopener">Browser-Version</a>. Ländernamen: Kybernetien, Kybinnien (Schwellenland), Kyborien.</p>
  </div><div class="modal-footer"><span class="spacer"></span><button type="button" class="btn primary" data-close-modal>Loslegen</button></div>`, { onClose: returnCallback });
}

function riskPreviewHtml(choice) {
  const rp = eventRiskPreview(choice, game.values);
  return `<div class="risk-preview-strip">
    <div class="risk-chips">${rp.chips.map(c => `<span class="risk-chip ${c.tone}" title="${c.title}">${c.label}</span>`).join('')}<span class="muted-copy" style="font-size:9.5px">Treffsicherheit: ${rp.certainty}</span></div>
    <div>${rp.notes.join(' · ')}</div>
  </div>`;
}

function openEventModal() {
  if (!game.pendingEvent) return;
  const event = EVENTS.find(e => e.id === game.pendingEvent);
  if (!event) { game.pendingEvent = null; return; }
  const riskOn = localStorage.getItem(RISK_PREVIEW_KEY) === '1';
  const choices = event.choices.map((choice, index) => {
    const affordable = choice.cost <= game.ap;
    return `<button type="button" class="event-choice" data-event-choice="${index}" ${affordable ? '' : 'disabled'}>
      <div><b>${choice.label}</b><p>${choice.note}</p><div class="risk-preview-mount" data-risk-choice="${index}" ${riskOn ? '' : 'hidden'}>${riskPreviewHtml(choice)}</div></div>
      <span class="choice-cost ${choice.cost === 0 ? 'free' : ''}">${choice.cost === 0 ? '0 AP' : `${choice.cost} AP`}</span>
    </button>`;
  }).join('');

  openModal(`<div class="event-art-banner">${eventArt(event)}<span class="event-tag-float">SONDERLAGE · ${event.tag} · RUNDE ${game.round}</span></div>
    <div class="event-content">
      <span class="eyebrow">DYNAMISCHES EREIGNIS · ${COUNTRIES[game.countryId].name}</span>
      <h2>${event.title}</h2>
      <p class="event-text">${event.text}</p>
      <div class="event-choices">${choices}</div>
      <label class="risk-toggle-row"><span>Risiko-Vorschau: Richtung und Unsicherheit anzeigen (ohne exakte Zahlen)</span><input type="checkbox" id="risk-preview-toggle" ${riskOn ? 'checked' : ''} /></label>
      <div class="event-budget-note"><span>Aktuell verfügbar: <b>${game.ap} Aktionspunkte</b> · Ihre Entscheidung verbraucht ggf. AP aus diesem Haushalt.</span></div>
    </div>`, {
    className: 'event-modal', locked: true, autoFocus: false,
    onMount(modal) {
      modal.querySelector('#risk-preview-toggle')?.addEventListener('click', ev => ev.stopPropagation());
      modal.querySelector('#risk-preview-toggle')?.addEventListener('change', ev => {
        const on = ev.target.checked;
        try { localStorage.setItem(RISK_PREVIEW_KEY, on ? '1' : '0'); } catch { /* ignore */ }
        modal.querySelectorAll('.risk-preview-mount').forEach(el => { el.hidden = !on; });
      });
      modal.querySelectorAll('[data-event-choice]').forEach(btn => btn.addEventListener('click', () => {
        const before = [...game.values];
        const next = applyEventChoice(game, Number(btn.dataset.eventChoice));
        if (next === game || next.pendingEvent === game.pendingEvent) {
          toast('Diese Option ist mit dem aktuellen Budget nicht bezahlbar.', 'warn');
          return;
        }
        game = next;
        const trace = before.map((b, i) => ({ to: i, delta: game.values[i] - b })).filter(t => t.delta !== 0);
        world.setState(game, game.allocations);
        world.flashImpact(trace, game.values);
        const entry = game.eventLog[0];
        setTicker(entry.title, `Ihre Entscheidung: ${entry.choice}. ${entry.note}`);
        closeModal(false);
        if (isCompactViewport()) setMobileSheet(false);
        renderAll();
        saveGame();
        sound.chime();
        toast('Ereignisentscheidung umgesetzt – jetzt den Haushalt verteilen');
      }));
    }
  });
}

let currentSimToken = null;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function zoneScreenPoint(index) {
  const zone = ZONE_SHAPES.find(z => z.varIndex === index) || ZONE_SHAPES[0];
  return world.worldToScreen(zone.pin.x, zone.pin.y, 62);
}

function drawFlowArc(step) {
  const a = zoneScreenPoint(step.from), b = zoneScreenPoint(step.to);
  const link = LINKS.find(l => l.nr === step.order);
  const color = step.type === 'invest' ? '#e8b04b' : step.type === 'delay' ? '#6e91c9' : link?.polarity === 'negative' ? '#e46750' : link?.polarity === 'mixed' || link?.polarity === 'nonlinear' ? '#e4aa3c' : '#52c797';
  let d;
  if (step.from === step.to) {
    d = `M ${a.x} ${a.y} C ${a.x - 85} ${a.y - 105}, ${a.x + 95} ${a.y - 115}, ${b.x + 12} ${b.y - 6}`;
  } else {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - Math.min(90, Math.hypot(b.x - a.x, b.y - a.y) * 0.2);
    d = `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
  }
  $('#flow-overlay').innerHTML = `<defs><marker id="flowArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10Z" fill="${color}"/></marker></defs>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" opacity=".92" marker-end="url(#flowArrow)"/>
    <circle r="6" fill="#fff6d6" stroke="${color}" stroke-width="3"><animateMotion dur="0.35s" repeatCount="indefinite" path="${d}"/></circle>`;
}

async function simulateCurrentRound() {
  if (simulating || !started) return;
  if (game.pendingEvent) { openEventModal(); toast('Bitte entscheiden Sie zuerst über das Ereignis.', 'warn'); return; }
  if (game.status !== 'running') {
    if (game.status === 'coup' || game.status === 'collapse') openEndModal(game.status);
    else if (game.status === 'paradise') openParadiseModal();
    else openCertificateModal();
    return;
  }

  simulating = true;
  closeModal(false);
  setNetworkOpen(false);
  $('#onboarding-tip').hidden = true;
  const allocations = { ...game.allocations };
  const inputBeforeRound = game;
  const result = simulateRound(inputBeforeRound, allocations);
  lastSimResult = result;
  const token = { skip: false };
  currentSimToken = token;

  $('#simulation-banner').hidden = false;
  $('#skip-sim-btn').disabled = false;
  $('#simulate-btn').disabled = true;
  renderDynamic();
  $('#simulation-banner').hidden = false;

  const steps = [...result.trace].sort((a, b) => {
    const rank = s => s.type === 'invest' ? -20 : s.type === 'delay' ? -15 : s.order;
    return rank(a) - rank(b);
  });
  const delayMs = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 28 : 105;

  for (let i = 0; i < steps.length; i++) {
    if (token.skip) break;
    const step = steps[i];
    drawFlowArc(step);
    world.hoveredVar = step.to;
    if (i % 2 === 0) {
      const zone = ZONE_SHAPES.find(z => z.varIndex === step.to);
      if (zone) world.impacts.push({ type: 'ring', x: zone.pin.x, y: zone.pin.y, color: VARIABLES[step.to].color, born: world.time, duration: 1.2, radius: 105 });
    }
    $('#sim-banner-title').textContent = step.type === 'invest' ? 'Ihr Haushaltsentwurf greift ein …' : step.type === 'delay' ? 'Eine Zeitverzögerung schlägt zu …' : `Wirkweg ${step.order} von 14 wird verrechnet …`;
    $('#sim-banner-text').textContent = step.label || `${VARIABLES[step.from].name} → ${VARIABLES[step.to].name}`;
    await wait(delayMs);
  }

  $('#simulation-banner').hidden = true;
  $('#flow-overlay').innerHTML = '';
  world.hoveredVar = null;
  currentSimToken = null;

  game = result.state;
  game.lastAttribution = explainRound(inputBeforeRound, allocations);
  game = recordScenarioRound(game);
  simulating = false;
  world.setState(game, game.allocations);
  world.flashImpact(result.trace, result.after);
  renderAll();
  saveGame();
  leaderboardUi?.autoSubmit();

  const lqDelta = game.lastDeltas[4];
  const reportTitle = game.status === 'running' ? `Jahresbilanz: Lebensqualität ${lqDelta > 0 ? 'stieg' : lqDelta < 0 ? 'sank' : 'blieb stabil'}.` : `Runde ${game.completedRounds}: ${game.status === 'running' ? 'Bilanz' : 'Systemgrenze erreicht'}`;
  setTicker(reportTitle, `Das neue Haushaltsbudget beträgt ${game.ap} AP. ${game.delayedEffects.length} Nachwirkungen sind im System gespeichert.`);

  if (game.status === 'coup' || game.status === 'collapse') {
    sound.alarm();
    setTimeout(() => openEndModal(game.status), 320);
  } else if (game.status === 'paradise') {
    sound.chime();
    celebrateWorld();
    setTimeout(openParadiseModal, 280);
  } else if (game.status === 'finished') {
    sound.chime();
    setTimeout(openCertificateModal, 280);
  } else {
    sound.chime();
    setTimeout(() => openRoundReportModal(result), 240);
  }
}

function celebrateWorld() {
  [0, 1, 2, 3, 4, 5, 6, 7].forEach((idx, i) => {
    const z = ZONE_SHAPES.find(zz => zz.varIndex === idx);
    setTimeout(() => world.impacts.push({ type: 'ring', x: z.pin.x, y: z.pin.y, color: '#e6b34d', born: world.time, duration: 3, radius: 190 }), i * 90);
  });
}

function openRoundReportModal(result) {
  const after = result.after, before = result.before;
  const nextRound = game.round;
  const tiles = VARIABLES.map((v, i) => {
    const delta = after[i] - before[i];
    const qDelta = qualityOf(i, after[i]) - qualityOf(i, before[i]);
    const cls = Math.abs(delta) < 0.5 ? 'neutral' : qDelta > 0 ? 'good' : 'bad';
    return `<div class="result-tile"><div class="result-tile-top"><span>${v.name}</span>${icon(VAR_ICONS[i], 14)}</div><div class="result-value-row"><strong>${fmt(after[i])}</strong><span class="delta-chip ${cls}">${delta > 0 ? '+' : ''}${fmt(delta)}</span></div></div>`;
  }).join('');

  const significant = result.trace.filter(t => t.delta !== 0 && t.order > 0).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 6);
  const comment = after[4] > before[4] ? 'Die Menschen spüren eine Verbesserung im Alltag. Prüfen Sie, ob diese Entwicklung ohne neue Umweltlasten getragen wird.' : after[4] < before[4] ? 'Der Alltag der Bevölkerung wurde schlechter. Das wirkt über Lebensqualität direkt auf Politikvertrauen und künftige Aktionspunkte zurück.' : 'Die Lebensqualität blieb stabil. Unter der Oberfläche laufen jedoch weitere verzögerte Prozesse weiter.';

  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">HAUSHALTSJAHR ${result.state.completedRounds} ABGESCHLOSSEN</span><h2>Und so wirkte Ihr Eingriff</h2></div>
    <div class="report-hero"><div class="report-ap-big"><strong>${game.ap}</strong><span>Aktionspunkte für Jahr ${nextRound}</span></div><div><h3>${game.ap > result.state.budgetBreakdown[0].value + 5 ? 'Ihr System erwirtschaftet Handlungsspielraum' : 'Knapp kalkulierter Spielraum'}</h3><p>${comment}</p></div></div>
    <div class="result-grid">${tiles}</div>
    <div class="subpanel" style="margin:12px 0;background:var(--paper-bright)">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><h4 style="margin-bottom:2px">Woher kommen die Veränderungen?</h4><span class="muted-copy" style="font-size:10px">Klick auf eine Zeile für Details · exakte Zerlegung, Summe = Netto</span></div>
      ${attributionListHtml(result)}
    </div>
    ${scenarioReportNoteHtml()}
    <div class="two-col">
      <div class="subpanel"><h4>Stärkste Einzelschritte im Netz</h4><div class="trace-list">${significant.map(t => `<div class="trace-item"><span>${VARIABLES[t.from].short} → ${VARIABLES[t.to].name}</span><b style="color:${t.delta > 0 ? 'var(--accent)' : 'var(--blue)'}">${t.delta > 0 ? '+' : ''}${t.delta} ${VARIABLES[t.to].short}</b></div>`).join('')}</div></div>
      <div class="subpanel"><h4>So setzt sich das Budget zusammen</h4><div class="trace-list">${game.budgetBreakdown.map(b => `<div class="trace-item"><span>${b.label}</span><b style="color:${b.value >= 0 ? 'var(--good)' : 'var(--bad)'}">${b.value >= 0 ? '+' : ''}${b.value}</b></div>`).join('')}</div></div>
    </div>
    ${game.pendingEvent ? `<div class="crisis-banner warn" style="margin-top:12px">Neue Entwicklung im Land: Eine Ereigniskarte liegt für Runde ${game.round} zur Entscheidung bereit.</div>` : ''}
  </div><div class="modal-footer">
    <button type="button" class="btn secondary" id="report-network-btn">${icon('network', 15)} Als Netz verfolgen</button>
    <button type="button" class="btn ghost" id="report-advisor-btn">${icon('sparkle', 15)} KI-Einschätzung</button>
    <span class="spacer"></span>
    <button type="button" class="btn primary" id="continue-round-btn">${game.pendingEvent ? 'Weiter zum Ereignis' : `Weiter in Runde ${nextRound}`} ${icon('arrow', 15)}</button>
  </div>`, {
    onClose: () => { if (started && game.pendingEvent && !activeModal) setTimeout(() => openEventModal(), 30); },
    onMount(modal) {
      modal.querySelectorAll('[data-attr-open-area]').forEach(btn => btn.addEventListener('click', () => openAreaModal(Number(btn.dataset.attrOpenArea), true)));
      modal.querySelector('#continue-round-btn').addEventListener('click', () => {
        closeModal(true);
        setMobileSheet(!isCompactViewport());
      });
      modal.querySelector('#report-network-btn').addEventListener('click', () => {
        closeModal(false); setNetworkOpen(true);
      });
      modal.querySelector('#report-advisor-btn').addEventListener('click', () => {
        closeModal(false); openAdvisorModal();
      });
    }
  });
}

function attributionListHtml(result) {
  const attr = game.lastAttribution;
  if (!attr) return '<p class="body-copy">Keine Zerlegung verfügbar.</p>';
  return `<div class="attribution-card">${attr.perArea.map(a => {
    const v = VARIABLES[a.index];
    const deltaCls = Math.abs(a.total) < 0.5 ? 'neutral' : (qualityOf(a.index, result.after[a.index]) - qualityOf(a.index, result.before[a.index])) > 0 ? 'good' : 'bad';
    const chains = topChainsForArea(result.trace, a.index, 2);
    const leverChips = a.levers.slice(0, 4).map(l => `<span class="lever-share-chip">${l.name} <b>${fmtSigned(l.delta)}</b></span>`).join('');
    return `<details class="attr-details" style="border-bottom:1px solid #edf0ea">
      <summary style="list-style:none;cursor:pointer;padding:10px 12px">
        <div class="attribution-row-head"><b>${v.name}</b><span class="delta-chip ${deltaCls}">Netto ${fmtSigned(a.total)}</span></div>
        <div class="attribution-split">
          <span class="attr-pill policy">Dein Haushalt ${fmtSigned(a.policy)}</span>
          <span class="attr-pill prior">Spätfolgen/Programme ${fmtSigned(a.prior)}</span>
          <span class="attr-pill system">Eigendynamik ${fmtSigned(a.system)}</span>
        </div>
      </summary>
      <div style="padding:0 12px 11px">
        <div class="attribution-levers">${leverChips || '<span class="muted-copy">Kein Anteil der 4 Hebel über 0,05.</span>'}</div>
        ${chains.length ? `<div class="trace-list" style="margin-top:6px">${chains.map(t => `<div class="trace-item"><span>${t.type === 'delay' ? 'Spätfolge' : t.type === 'consensus' ? 'Konsens' : t.type === 'invest' ? 'Haushalt' : 'Wirkweg'} · ${t.label || VARIABLES[t.from].name}</span><b>${fmtSigned(t.delta)}</b></div>`).join('')}</div>` : ''}
        <div class="inline-actions" style="margin-top:8px"><button type="button" class="btn ghost tiny" data-attr-open-area="${a.index}">Bereichsdetails & Netz hervorheben ${icon('arrow', 12)}</button></div>
      </div>
    </details>`;
  }).join('')}</div>`;
}

function scenarioReportNoteHtml() {
  if (!game.scenarioId) return '';
  const ev = evaluateScenario(game);
  if (!ev) return '';
  const color = ev.won ? 'good' : ev.finished ? 'bad' : 'mid';
  return `<div class="effect-pills" style="margin-bottom:10px"><span class="tone-badge tone-${color}">Szenario „${ev.name}“: ${ev.statusNote}</span><span class="muted-copy" style="font-size:11px">${ev.progressText}</span></div>`;
}

function renderFactionsCard() {
  const box = $('#factions-card');
  if (!box) return;
  const f = game.factions || {};
  const avg = Math.round(averageFactionApproval(f));
  const pressure = factionPoliticalPressure(f);
  const activeCount = (game.promises || []).length;
  box.innerHTML = `<div class="factions-mini-head"><span class="eyebrow">INTERESSENGRUPPEN</span><b>Ø ${avg} %${pressure ? ` <small>(${pressure > 0 ? '+' : ''}${pressure} Pol)</small>` : ''}</b></div>
    <div class="fac-mini-grid">${FACTION_DEFS.map(d => {
      const val = Math.round(f[d.key] ?? 52);
      return `<div class="fac-mini-cell"><span>${d.short}</span><b>${val}%</b><i><u style="width:${val}%;background:${d.color}"></u></i></div>`;
    }).join('')}</div>
    <div class="factions-mini-foot">${activeCount ? `<span class="fac-promise-dot">${activeCount} aktive(s) Versprechen</span>` : '<span>Versprechen & Details</span>'}${icon('chevron', 12)}</div>`;
}

function escHtml(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function openFactionsModal() {
  const f = game.factions || {};
  const avg = Math.round(averageFactionApproval(f));
  const pressure = factionPoliticalPressure(f);
  const offers = buildPromiseOffers(game);
  const active = game.promises || [];
  const isChina = game.systemId === 'china';

  const cardsHtml = FACTION_DEFS.map(d => {
    const val = Math.round(f[d.key] ?? 52);
    const delta = Math.round(game.factionDeltas?.[d.key] || 0);
    return `<div class="subpanel faction-detail-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h4 style="margin:0">${d.name}</h4><b style="font-family:'IBM Plex Mono',monospace;color:${d.color};font-size:16px">${val} %</b></div>
      <div class="area-mini-track" style="height:6px;margin:6px 0"><div class="area-mini-fill" style="width:${val}%;background:${d.color}"></div></div>
      <p class="body-copy" style="font-size:11px;margin:0">${d.description}</p>
      <p class="muted-copy" style="font-size:10px;margin-top:4px">Letzter Haushalts-Effekt: <b class="${delta > 0 ? 'pos' : delta < 0 ? 'neg' : ''}">${delta > 0 ? '+' : ''}${delta} %</b></p></div>`;
  }).join('');

  const activeHtml = active.length ? active.map(p => {
    const pr = promiseProgress(p, game.values);
    const fm = factionMeta(p.factionKey);
    return `<div class="subpanel" style="margin-top:6px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b style="font-size:12px">${escHtml(p.label)}</b><span class="tone-badge tone-${pr.met ? 'good' : 'warn'}">${pr.met ? 'aktuell erfüllt' : 'noch offen'}</span></div>
      <p class="body-copy" style="font-size:11px;margin-top:4px">Auftrag für <b>${fm.name}</b> · Frist: Runde ${p.dueRound} · aktuell ${pr.current} / Ziel ${pr.target}</p>
      <p class="muted-copy" style="font-size:10px">Eingelöst: +${p.rewardPol} Politik & +${p.factionReward}% Fraktionszustimmung · Gebrochen: ${p.penaltyPol} Politik & ${p.factionPenalty}% Fraktionszustimmung.</p></div>`;
  }).join('') : '<p class="body-copy" style="font-size:11.5px">Derzeit hast du keine aktiven Versprechen gegeben. Nur gegebene Versprechen können gebrochen werden – abgelehnte Anfragen kosten nichts.</p>';

  const offersHtml = offers.length ? offers.map((o, i) => {
    const fm = factionMeta(o.factionKey);
    return `<div class="subpanel promise-offer-card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${escHtml(o.label)}</b><span class="eyebrow" style="color:${fm.color}">${fm.short}</span></div>
      <p class="muted-copy" style="font-size:10.5px;margin:5px 0 8px">Bis Runde ${o.dueRound}. Bonus bei Erfolg: +${o.rewardPol} Politik · Strafe bei Bruch: ${o.penaltyPol} Politik und deutlich weniger Vertrauen dieser Fraktion.</p>
      <button type="button" class="btn secondary tiny" data-accept-promise="${i}">Dieses Versprechen geben</button></div>`;
  }).join('') : `<p class="body-copy" style="font-size:11.5px">Aktuell keine neuen Anfragen möglich (max. 3 gleichzeitig, und keine neuen Versprechen in der letzten Runde).</p>`;

  const historyNotes = [];
  for (const e of (game.electionHistory || []).slice(0, 3)) historyNotes.push(`${e.kind === 'plenum' ? 'Parteitag' : 'Wahl'} Jahr ${e.round}: ${e.won ? 'gewonnen' : 'verloren'} (${e.support} %)`);
  for (const p of (game.promiseHistory || []).slice(0, 3)) historyNotes.push(`${p.kept ? 'Eingelöst' : 'Gebrochen'}: ${p.label}`);

  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">INTERESSEN, VERSPRECHEN & MACHT</span><h2>Die fünf Kräfte im Land</h2>
    <p class="modal-lead">Jede Entscheidung bewegt Interessengruppen unterschiedlich. Ihr Durchschnitt wirkt jedes Jahr mit ±0 bis ±3 auf dein <b>Politik</b>-Vertrauen. Heute: <b>Ø ${avg} %</b> (${pressure >= 0 ? '+' : ''}${pressure} Politik-Druck).</p></div>
    <div class="faction-detail-grid">${cardsHtml}</div>
    <h4 class="inspector-subhead">Deine laufenden Versprechen (${active.length}/3)</h4>
    ${activeHtml}
    <h4 class="inspector-subhead">Anfragen aus den Fraktionen</h4>
    <p class="muted-copy" style="font-size:11px;margin:0 0 6px">Auf Wunsch übernimmst du ein konkretes Ziel mit Frist. Du musst keines annehmen – aber ein gebrochenes Versprechen ist teuer.</p>
    <div class="promise-offer-grid">${offersHtml}</div>
    ${historyNotes.length ? `<p class="compact-note" style="margin-top:10px"><b>Bilanz zuletzt:</b> ${historyNotes.map(escHtml).join(' · ')}</p>` : ''}
  </div><div class="modal-footer"><span class="muted-copy" style="font-size:11px">${isChina ? 'In China ersetzt der Parteitag die Wahl.' : `Nächster Wahltermin: Jahr ${nextElectionRound(game.round, game.maxRounds) || '–'}`}</span><span class="spacer"></span><button type="button" class="btn primary" data-close-modal>Schließen</button></div>`, {
    onMount(modal) {
      modal.querySelectorAll('[data-accept-promise]').forEach(btn => btn.addEventListener('click', () => {
        const offer = buildPromiseOffers(game)[Number(btn.dataset.acceptPromise)];
        if (!offer) return;
        const next = acceptPromiseOffer(game, offer);
        if (next !== game) {
          game = next;
          saveGame();
          renderAll();
          toast('Versprechen gegeben – auf deinen Balken achten', 'good');
        }
        openFactionsModal();
      }));
    }
  });
}

function renderElectionBox() {
  const box = $('#election-box');
  if (!box) return;
  if (!started || game.status !== 'running' || game.options?.elections === false) { box.hidden = true; return; }
  const maxR = game.maxRounds || 12;
  const nextEl = nextElectionRound(game.round, maxR);
  if (!nextEl) { box.hidden = true; return; }
  const poll = currentPollPreview(game);
  const isChina = game.systemId === 'china';
  const threshold = isChina ? 42 : ELECTION_THRESHOLD;
  const inElectionYear = isElectionYear(game.round, maxR);
  const canCampaign = inElectionYear && game.lastCampaignRound !== game.round;
  const free = freeAP(game);
  box.hidden = false;
  if (!inElectionYear) {
    box.innerHTML = `<div class="election-next-line" title="Umfrageprognose – Zielschwelle für Mandat/Parteitag">🗳 ${isChina ? 'Parteitag' : 'Wahl'} in Jahr ${nextEl} · Umfrage aktuell <b>${poll} %</b> (Ziel ≥ ${threshold} %)</div>`;
    return;
  }
  const campaignBtns = canCampaign ? `<div class="campaign-actions">${CAMPAIGN_ACTIONS.map(a => `<button type="button" class="btn ${a.kind === 'rally' ? 'primary' : a.kind === 'ads' ? 'secondary' : 'ghost'} tiny" data-campaign="${a.kind}" ${free < a.cost ? 'disabled' : ''} title="${a.summary}">${isChina ? a.nameChina : a.name} · ${a.cost} AP</button>`).join('')}</div>` : `<p class="election-used-note">Wahlkampfaktion für dieses Jahr bereits beschlossen · aktueller Umfrage-Bonus: <b>+${game.electionBonus || 0}</b></p>`;
  box.innerHTML = `<div class="election-live-card">
    <div class="election-live-head"><b>${isChina ? 'Parteitag / Plenum' : game.round >= maxR ? 'Abschlusswahl' : 'Zwischenwahl'} in diesem Jahr</b><strong>${poll} %</strong></div>
    <div class="election-poll-track"><i style="width:${poll}%"></i><span style="left:${threshold}%" title="Schwelle ${threshold} %"></span></div>
    <p class="election-target-note">${isChina ? `Stabilitätsquote ≥ ${threshold} % und Politik ≥ −2 nötig. Verlust kostet das Vertrauen der Führung.` : game.round < maxR ? `Abstimmung am Ende von Jahr ${game.round}: Unter ${threshold} % verlierst du das Mandat (Abwahl).` : `Amtswahl nach 12 Jahren: Mit ≥ ${threshold} % geht deine Amtszeit als Wahlsieg in die Bilanz ein.`}</p>
    ${campaignBtns}
  </div>`;
  box.querySelectorAll('[data-campaign]').forEach(btn => btn.addEventListener('click', () => {
    const next = applyCampaignAction(game, btn.dataset.campaign);
    if (next === game) { toast('Wahlkampfaktion nicht möglich – prüfe freie AP oder ob schon eine Aktion geplant ist.', 'warn'); return; }
    game = next;
    sound.chime();
    world.setState(game, game.allocations);
    renderAll();
    saveGame();
    toast(game.lastSystemAction.title, 'good');
  }));
}

function duelSummaryHtml(g) {
  if (g.challenge?.mode !== 'duel') return '';
  const mySummary = buildDuelSummary(g, g.playerName || 'Du');
  const opp = g.challenge.opponent;
  if (!opp) {
    const link = duelInviteUrl(mySummary);
    return `<div class="subpanel duel-result-panel" style="margin-top:12px;background:#eef6f1;border-color:#bdd8c8">
      <span class="eyebrow">DEIN DUELL-STARTLAUF IST FERTIG</span>
      <h4 style="margin:4px 0">Jetzt Freunde mit exakt denselben Ereignissen herausfordern</h4>
      <p class="body-copy" style="font-size:11.5px">Über deinen Link spielen deine Freunde mit demselben Seed (#${mySummary.s}) und starten direkt im Vergleich gegen dein Ergebnis.</p>
      <div class="duel-link-row"><input readonly value="${escHtml(link)}" aria-label="Duell-Link" /><button type="button" class="btn primary tiny" data-copy-duel-link>Kopieren</button></div>
    </div>`;
  }
  const cmp = computeDuelComparison(mySummary, opp);
  const { myScore, oppScore, diff } = cmp;
  const winnerText = diff > 0 ? `Du gewinnst das Duell! (+${diff} Punkte Vorsprung)` : diff < 0 ? `${escHtml(opp.n)} gewinnt (${diff} Punkte Differenz)` : 'Unentschieden – exakt gleiche Punktzahl!';
  const badgeTone = diff > 0 ? 'good' : diff < 0 ? 'bad' : 'mid';
  const link = duelInviteUrl(mySummary);
  const areaRows = VARIABLES.map((v, i) => {
    const mine = Math.round(g.values[i]), theirs = opp.v[i];
    return `<tr><td>${v.name}</td><td>${mine}</td><td>${theirs}</td><td style="color:${mine - theirs === 0 ? 'inherit' : qualityOf(i, mine) >= qualityOf(i, theirs) ? 'var(--good)' : 'var(--coral)'}">${mine - theirs > 0 ? '+' : ''}${mine - theirs}</td></tr>`;
  }).join('');
  return `<div class="subpanel duel-result-panel" style="margin-top:12px;background:#f3f7f4;border-color:#bfd6c8">
    <span class="eyebrow">DUELLBILANZ · DIREKTER VERGLEICH</span>
    <h3 style="margin:4px 0 8px">${winnerText}</h3>
    <div class="duel-score-row"><div><span>Du</span><strong>${myScore}</strong><small>${g.completedRounds} Runden</small></div><div class="duel-vs">VS</div><div><span>${escHtml(opp.n)}</span><strong>${oppScore}</strong><small>${opp.r} Runden</small></div></div>
    <div class="table-scroll"><table class="forecast-table"><thead><tr><th>Bereich</th><th>Du</th><th>${escHtml(opp.n)}</th><th>Δ</th></tr></thead><tbody>${areaRows}</tbody></table></div>
    <div class="effect-pills" style="margin-top:8px"><span class="tone-badge tone-${badgeTone}">Seed #${opp.s}</span><button type="button" class="btn secondary tiny" data-copy-duel-link>Revanche-Link kopieren</button></div>
    <div class="duel-link-row" style="margin-top:6px"><input readonly value="${escHtml(link)}" aria-label="Revanche-Link" /></div>
  </div>`;
}

function bindDuelButtonsInModal(modal) {
  modal.querySelectorAll('[data-copy-duel-link]').forEach(btn => btn.addEventListener('click', async () => {
    const input = modal.querySelector('.duel-link-row input');
    const text = input?.value || '';
    try { await navigator.clipboard.writeText(text); toast('Duell-Link kopiert – schick ihn an deine Freunde!', 'good'); }
    catch { if (input) { input.focus(); input.select(); } toast('Link ist markiert – bitte manuell kopieren.'); }
  }));
}

function openEndModal(kind) {
  const isCoup = kind === 'coup';
  const balance = evaluateBalance(game);
  const endVar = VARIABLES[game.endVariable ?? 7];
  world.focusVar(game.endVariable ?? 7, 0.9);
  openModal(`<div class="coup-art">${coupArt(!isCoup)}</div>
    <div class="modal-body">
      <span class="eyebrow">${isCoup ? 'REGIERUNGSENDE DURCH MACHTVERLUST' : 'ÖKOLOGISCH-SOZIALER KIPPPUNKT'}</span>
      <h2>${isCoup ? 'Staatsstreich. Sie verlieren die Kontrolle.' : 'Das System ist umgekippt.'}</h2>
      <p class="modal-lead">${game.endReason || ''}</p>
      <p class="body-copy">Der entscheidende Bereich ist <b style="color:#ffba8a">${endVar.name}</b> mit einem Endstand von <b style="color:#fff">${fmt(game.values[endVar.nr])}</b>. Im Regierungsatelier hätten Sie diesen Trend früh im Wirkungsnetz und in der Prognose erkennen können.</p>
      <div class="two-col">
        <div class="subpanel"><h4>Ihre Bilanz</h4><div style="font-family:Fraunces;font-size:36px;color:#f4c56d">${balance.score}<small style="font:12px IBM Plex Sans;color:#bbb"> / 100</small></div><p class="body-copy" style="margin-top:4px">${balance.rank} · ${game.completedRounds} von ${game.maxRounds} Runden erreicht.</p></div>
        <div class="subpanel"><h4>Lehre aus der Kettenwirkung</h4><p class="body-copy">${game.lastTrace.length ? game.lastTrace.filter(t => t.to === (game.endVariable ?? 7) && t.delta).slice(-2).map(t => `${VARIABLES[t.from].name} verursachte zuletzt ${t.delta > 0 ? '+' : ''}${t.delta} in ${VARIABLES[t.to].name}.`).join(' ') : 'Einzelne Zielwerte ohne Rücksicht auf Verzögerungen und Vertrauen zu steigern, destabilisiert das Ganze.'}</p></div>
      </div>
    </div>
    <div class="modal-body" style="padding-top:0">${duelSummaryHtml(game)}</div>
    <div class="modal-footer">
      <button type="button" class="btn secondary" id="end-history-btn">${icon('chart', 15)} Verlauf analysieren</button>
      <button type="button" class="btn secondary" id="end-countries-btn">Anderes Land</button>
      <span class="spacer"></span>
      <button type="button" class="btn accent" id="restart-same-btn">${icon('refresh', 16)} Erneut versuchen</button>
    </div>`, {
    className: 'coup-modal', locked: true,
    onMount(modal) {
      bindDuelButtonsInModal(modal);
      modal.querySelector('#restart-same-btn').addEventListener('click', () => startNewGame(game.countryId, game.options));
      modal.querySelector('#end-countries-btn').addEventListener('click', () => openIntro(true));
      modal.querySelector('#end-history-btn').addEventListener('click', () => openHistoryModal(() => openEndModal(kind)));
    }
  });
}

function openParadiseModal() {
  openModal(`${closeButton()}
    <div class="paradise-hero">${laurelSeal()}<div><span class="eyebrow light">SELBSTREGULATION ERREICHT</span><h2>Der Paradieszustand</h2><p>Alle acht Lebensbereiche stehen gleichzeitig im grünen Zielbereich und tragen sich über zwei Haushaltsjahre hinweg selbst.</p></div></div>
    <div class="modal-body"><p class="body-copy" style="font-size:14px">„${game.endReason}“ Ihre Regierung könnte das Land nun der Selbstregulation überlassen – oder bis zum Ende der zwölften Runde weiterspielen und dieses Gleichgewicht beweisen.</p>
    <div class="result-grid">${VARIABLES.map((v, i) => `<div class="result-tile"><div class="result-tile-top"><span>${v.name}</span>${icon(VAR_ICONS[i], 13)}</div><div class="result-value-row"><strong>${fmt(game.values[i])}</strong><span class="delta-chip good">Ziel</span></div></div>`).join('')}</div>
    </div>
    <div class="modal-footer"><button type="button" class="btn secondary" id="paradise-cert-btn">Urkunde jetzt ausstellen</button><span class="spacer"></span><button type="button" class="btn primary" id="paradise-continue-btn">Bis Runde 12 weiterspielen ${icon('arrow', 15)}</button></div>`, {
    className: 'paradise-modal', locked: true,
    onMount(modal) {
      modal.querySelector('#paradise-continue-btn').addEventListener('click', () => {
        game = continueAfterParadise(game);
        game.paradiseAcknowledged = true;
        closeModal(false); renderAll(); saveGame();
        setMobileSheet(!isCompactViewport());
        toast('Selbstregulation überlassen Sie nicht allein – die Amtszeit geht weiter.', 'good');
        if (game.pendingEvent) openEventModal();
      });
      modal.querySelector('#paradise-cert-btn').addEventListener('click', () => openCertificateModal());
    }
  });
}

function openCertificateModal() {
  const balance = evaluateBalance(game);
  const ideal = isIdealState(game.values);
  openModal(`<div class="certificate"><div class="certificate-inner">
    <span class="eyebrow">URKUNDE DER REGIERUNGSBILANZ · ${game.systemId && game.systemId !== 'klassik' ? `${getPoliticalSystem(game.systemId).name}-MODELL · ` : ''}${COUNTRIES[game.countryId].name.toUpperCase()}</span>
    <h2>${balance.rank}</h2>
    ${game.playerName ? `<div style="margin-top:10px;font-size:13px;color:var(--petrol)"><b>Regierungsurkunde für ${String(game.playerName).replace(/[&<>"']/g, '')}</b></div>` : ''}
    <div class="certificate-rank">${game.completedRounds} Haushaltsjahre im Amt · ${ideal ? 'Kybernetischer Zielzustand' : 'Amtszeit bilanziert'}</div>
    <div class="certificate-score-row"><div class="certificate-score">${balance.score}<small>/100</small></div><div style="text-align:left;font-size:11.5px;color:var(--ink-soft)"><b style="color:var(--ink);display:block">${game.totalScore} Regierungs-Bilanzpunkte</b>Paradieszustand: ${ideal ? 'erreicht' : game.paradiseAcknowledged ? 'früher erreicht, weitergespielt' : game.paradiseStreak > 0 ? `${game.paradiseStreak} Runde` : 'nicht gehalten'}<br>Offene Spätfolgen: ${game.delayedEffects.length}</div></div>
    <div style="max-width:270px;margin:0 auto">${radarChartSvg(game.values, 250)}</div>
    <p class="body-copy" style="max-width:56ch;margin:8px auto 0">${game.endReason || 'Das Ergebnis zeigt die Summe Ihrer kurzfristigen Impulse und langfristigen Rückkopplungen.'}</p>
  </div></div>
  <div class="modal-body" style="padding-top:0"><div class="result-grid">${VARIABLES.map((v, i) => `<div class="result-tile"><div class="result-tile-top"><span>${v.name}</span></div><div class="result-value-row"><strong>${fmt(game.values[i])}</strong><span class="delta-chip ${qualityOf(i, game.values[i]) >= 0.6 ? 'good' : 'neutral'}">${getZone(i, game.values[i]).score}/10</span></div></div>`).join('')}</div></div>
  ${game.challenge?.mode === 'duel' ? `<div class="modal-body" style="padding-top:0">${duelSummaryHtml(game)}</div>` : ''}
  <div class="modal-footer"><button type="button" class="btn secondary" id="cert-history-btn">${icon('chart', 15)} Verlauf & Export</button><span class="spacer"></span><button type="button" class="btn secondary" id="cert-other-btn">Anderes Land</button><button type="button" class="btn primary" id="cert-restart-btn">${icon('refresh', 15)} Neue Amtszeit</button></div>`, {
    onMount(modal) {
      bindDuelButtonsInModal(modal);
      modal.querySelector('#cert-history-btn').addEventListener('click', () => openHistoryModal(() => openCertificateModal()));
      modal.querySelector('#cert-other-btn').addEventListener('click', () => openIntro(true));
      modal.querySelector('#cert-restart-btn').addEventListener('click', () => startNewGame(game.countryId, game.options));
    }
  });
}

function openLastTraceModal() {
  const trace = (game.lastTrace || []).filter(t => t.delta !== 0);
  openModal(`${closeButton()}<div class="modal-body"><div class="modal-header"><span class="eyebrow">WIRKUNGSKETTE DER LETZTEN RUNDE</span><h2>Was auf wen gewirkt hat</h2><p class="modal-lead">Jede Zeile zeigt die tatsächliche Veränderung in einem Verrechnungsschritt. Positive Zahlen sind Änderungen des Rohwerts – bei Umweltbelastung ist negativ besser.</p></div>
  <div class="trace-list" style="margin-top:14px">${trace.length ? trace.map(t => `<div class="trace-item"><span><b>${t.type === 'invest' ? 'Investition' : t.type === 'delay' ? 'Nachwirkung' : `Schritt ${t.order}`}</b> · ${t.label || VARIABLES[t.to].name}</span><b style="color:${t.delta > 0 ? 'var(--good)' : 'var(--coral)'}">${t.delta > 0 ? '+' : ''}${t.delta} → ${fmt(t.after)}</b></div>`).join('') : '<p class="body-copy">Noch keine Wirkungskette simuliert.</p>'}</div>
  </div><div class="modal-footer"><button type="button" class="btn secondary" id="trace-net-btn">${icon('network', 15)} Im Wirkungsnetz öffnen</button><span class="spacer"></span><button type="button" class="btn primary" data-close-modal>Schließen</button></div>`, {
    onMount(modal) { modal.querySelector('#trace-net-btn').addEventListener('click', () => { closeModal(false); setNetworkOpen(true); }); }
  });
}

function renderAll() {
  updateCutawayButton();
  renderDynamic();
  hydrateIcons();
  world.setState(game, game.allocations);
}

function bindControls() {
  $('#open-countries-btn').addEventListener('click', () => openIntro(true));
  $('#toggle-network-btn').addEventListener('click', () => setNetworkOpen(!networkOpen));
  $('#close-network-btn').addEventListener('click', () => setNetworkOpen(false));
  $('#network-fit-btn').addEventListener('click', () => { networkView.selectedLink = null; networkView.selectedNode = null; networkView.highlightedLinks = null; networkView.filter = 'all'; networkView.render(game); });
  $('#left-network-link').addEventListener('click', () => setNetworkOpen(true));
  $('#open-history-btn').addEventListener('click', () => openHistoryModal());
  $('#factions-card')?.addEventListener('click', () => { if (!simulating) openFactionsModal(); });
  $('#leaderboard-btn').addEventListener('click', () => leaderboardUi?.openLeaderboard({ fromIntro: false }));
  $('#open-advisor-top-btn').addEventListener('click', openAdvisorModal);
  $('#advisor-btn').addEventListener('click', openAdvisorModal);
  $('#simulate-btn').addEventListener('click', simulateCurrentRound);
  $('#skip-sim-btn').addEventListener('click', () => { if (currentSimToken) currentSimToken.skip = true; });
  $('#last-trace-btn').addEventListener('click', openLastTraceModal);
  $('#help-btn').addEventListener('click', () => openHelpModal());
  $('#light-btn').addEventListener('click', () => {
    const next = world.lightMode === 'day' ? 'sunset' : world.lightMode === 'sunset' ? 'night' : 'day';
    world.setLightMode(next);
    toast(`Lichtstimmung: ${next === 'day' ? 'Tag' : next === 'sunset' ? 'Abendrot' : 'Nacht'}`);
  });
  const updateSoundIcon = () => { $('#sound-btn').innerHTML = icon(sound.enabled ? 'sound' : 'mute', 18); };
  $('#sound-btn').addEventListener('click', () => { sound.toggle(); updateSoundIcon(); });
  updateSoundIcon();

  $('#collapse-left-btn').addEventListener('click', () => {
    if (isCompactViewport()) $('#left-hud').classList.remove('mobile-open');
    else { leftCollapsed = true; $('#left-hud').classList.add('collapsed'); $('#restore-left-btn').hidden = false; }
    refreshInsets(false);
  });
  $('#restore-left-btn').addEventListener('click', () => {
    if (isCompactViewport()) $('#left-hud').classList.toggle('mobile-open');
    else { leftCollapsed = false; $('#left-hud').classList.remove('collapsed'); }
    refreshInsets(false);
  });

  $('#collapse-policy-btn').addEventListener('click', () => setMobileSheet(false));
  $('#mobile-policy-peek').addEventListener('click', () => setMobileSheet(true));

  $('#system-mechanics').addEventListener('click', ev => {
    if (simulating) return;
    if (ev.target.closest('[data-sys-borrow]')) {
      const next = borrowAP(game, 5);
      if (next !== game) { game = next; renderAll(); saveGame(); sound.click(); toast('+5 AP aus der USA-Kreditlinie verfügbar'); }
    } else if (ev.target.closest('[data-sys-repay]')) {
      const next = repayDebt(game, 5);
      if (next !== game) { game = next; renderAll(); saveGame(); sound.click(); toast('5 Aktionspunkte zur Schuldentilgung verwendet'); }
    } else if (ev.target.closest('[data-open-special]')) {
      openSpecialActionsModal();
    } else if (ev.target.closest('[data-sys-rules]')) {
      openSystemRulesModal();
    }
  });

  $('#reset-alloc-btn').addEventListener('click', () => {
    game = clearAllocations(game);
    world.setState(game, game.allocations);
    renderDynamic(); saveGame(); sound.click();
  });
  $('#toggle-budget-detail').addEventListener('click', () => {
    const b = $('#budget-breakdown');
    b.hidden = !b.hidden;
    $('#toggle-budget-detail').setAttribute('aria-expanded', String(!b.hidden));
  });

  $('#zoom-in-btn').addEventListener('click', () => world.zoomBy(1.28));
  $('#zoom-out-btn').addEventListener('click', () => world.zoomBy(1 / 1.28));
  $('#home-camera-btn').addEventListener('click', () => { world.resetCamera(); });
  $('#airport-detail-btn').addEventListener('click', () => {
    if (!started || simulating) return;
    closeModal(false);
    world.focusHall(1.85);
    showBuildingCard(world.hallBuilding);
  });
  let savedStyle = 'atmosphere';
  try { savedStyle = localStorage.getItem('worleco.visualStyle.v1') || 'atmosphere'; } catch { /* ignore */ }
  if (VISUAL_STYLES.includes(savedStyle)) world.setVisualStyle(savedStyle);
  updateStyleButton();
  $('#style-btn').addEventListener('click', () => {
    const next = nextVisualStyle(world.visualStyle);
    world.setVisualStyle(next);
    try { localStorage.setItem('worleco.visualStyle.v1', next); } catch { /* ignore */ }
    updateStyleButton();
    sound.click();
    toast(`${VISUAL_STYLE_LABELS[next].name}: ${VISUAL_STYLE_LABELS[next].desc}`, 'good');
  });
  $('#cutaway-btn').addEventListener('click', () => {
    const order = ['auto', 'open', 'closed'];
    const next = order[(order.indexOf(world.cutawayMode) + 1) % order.length];
    world.setCutawayMode(next);
    updateCutawayButton();
    const text = next === 'auto' ? 'Auto: Dächer öffnen sich beim Hineinzoomen.' : next === 'open' ? 'Alle Gebäude sind im Schnitt geöffnet.' : 'Alle Modellgebäude zeigen ihre Außenansicht.';
    toast(`Dachmodus: ${text}`);
  });
  $('#labels-btn').addEventListener('click', () => {
    world.setLabelsVisible(!world.labelsVisible);
    world.pinsHidden = networkOpen || !world.labelsVisible;
    $('#labels-btn').classList.toggle('active', world.labelsVisible);
  });
  $('#pause-world-btn').addEventListener('click', () => {
    world.setPaused(!world.paused);
    $('#pause-world-btn').innerHTML = icon(world.paused ? 'play' : 'pause', 17);
    $('#pause-world-btn').classList.toggle('active', world.paused);
  });
  $('#close-tip-btn').addEventListener('click', () => { $('#onboarding-tip').hidden = true; });
  $('#cinema-btn').addEventListener('click', () => setCinemaMode(!cinemaMode));
  $('#cinema-exit-btn').addEventListener('click', () => setCinemaMode(false));
  document.querySelectorAll('[data-cinema-preset]').forEach(btn => btn.addEventListener('click', () => applyCinemaPreset(Number(btn.dataset.cinemaPreset))));
  worldCanvas.addEventListener('contextmenu', ev => ev.preventDefault());

  $('#import-input').addEventListener('change', async ev => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!validSave(parsed)) throw new Error('invalid');
      resumeSavedGame(parsed);
    } catch { toast('Diese Datei enthält keinen gültigen worldeco-Spielstand.', 'warn'); }
  });

  document.addEventListener('keydown', ev => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (ev.key === 'Escape') {
      if (activeModal) { if (!activeModal.locked) closeModal(true); }
      else if (replayActive) stopReplay();
      else if (cinemaMode) setCinemaMode(false);
      else if (networkOpen) setNetworkOpen(false);
      else if ($('#left-hud').classList.contains('mobile-open')) $('#left-hud').classList.remove('mobile-open');
      return;
    }
    if (activeModal || simulating || !started) return;
    if (ev.key === 'n' || ev.key === 'N') setNetworkOpen(!networkOpen);
    else if (ev.key === 'h' || ev.key === 'H' || ev.key === '?') openHelpModal();
  });

  setInterval(() => {
    $('#zoom-readout').textContent = `${Math.round(world.cam.zoom / Math.max(0.1, world.homeCam.zoom) * 100)}%`;
  }, 180);
}

document.documentElement.dataset.version = appMeta.version;
document.querySelectorAll('[data-app-version]').forEach(el => { el.textContent = `v${appMeta.version}`; });
hydrateIcons();
buildStaticHud();
bindControls();
renderAll();
authUi = installAuthUi({
  openModal, closeModal, toast,
  onStateChange: () => { /* Spielstand-Besitzer und playerName bleiben fest an die Amtszeit gebunden */ },
  onAfterAuth: (proceed, state) => {
    const scopeNow = state.authenticated && state.user?.id ? `user_${state.user.id}` : 'local';
    if (started && game.status === 'running' && game.saveScope && scopeNow !== game.saveScope) {
      closeModal(false);
      openAccountSwitchDialog(state, proceed);
      return;
    }
    if (!proceed && started) {
      closeModal(false);
      renderAll();
      if (state.authenticated) toast(`Willkommen, ${state.user.displayName || state.user.username} – Konto mit World Race geteilt`, 'good');
      return;
    }
    if (!started) openIntro(false);
    else { closeModal(false); renderAll(); }
  }
});
leaderboardUi = installLeaderboardUi({
  openModal, closeModal, toast,
  getGame: () => game,
  getAuth: () => authUi?.auth || null,
  isStarted: () => started,
  openSystemIntro: () => openIntro(false),
  openAuthGate: (opts) => authUi?.openAuthGate(opts)
});
authUi.start();

const worlecoApi = {
  name: 'worldeco',
  version: appMeta.version,
  get game() { return game; },
  get started() { return started; },
  get auth() { return authUi?.auth || null; },
  openAuthGate: (opts) => authUi?.openAuthGate(opts),
  openAccountModal: () => authUi?.openAccountModal(),
  openLeaderboard: (opts) => leaderboardUi?.openLeaderboard(opts),
  world,
  startNewGame,
  resumeSavedGame,
  simulate: simulateCurrentRound,
  setNetworkOpen,
  openAdvisorModal,
  openFactionsModal,
  setVisualStyle: (style) => { if (VISUAL_STYLES.includes(style)) { world.setVisualStyle(style); updateStyleButton(); } },
  openAreaModal,
  startDaily: (systemId = 'usa') => startDailyChallenge(systemId),
  startDuelRun: (opponent = null) => startOwnDuelRun(opponent),
  setCinemaMode,
  setMobileSheet,
  startReplay,
  saveSlotsKeyPrefix: 'worleco.slot.v1'
};
window.__WORLECO__ = worlecoApi;
window.worldeco = worlecoApi;
window.__ECOPOLIS__ = worlecoApi;

function shortDeltaMap(mapObj) {
  const parts = DIRECT_VARS.filter(k => mapObj[k]).map(k => `${VARIABLES[k].short} ${mapObj[k] > 0 ? '+' : ''}${mapObj[k]}`);
  return parts.length ? parts.join(' · ') : '–';
}

function renderSystemMechanics() {
  const box = $('#system-mechanics');
  if (!box) return;
  const sys = getPoliticalSystem(game.systemId);
  if (sys.id === 'klassik') {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.hidden = false;
  const rulesButton = `<button type="button" class="text-link" data-sys-rules style="font-size:10px">Regeln</button>`;

  if (sys.id === 'usa') {
    const debt = game.debt || 0;
    const maxDebt = sys.maxDebt || 36;
    const interest = debt > 0 ? Math.ceil(debt / 5) : 0;
    box.innerHTML = `<div class="system-mech-head"><div class="system-mech-name"><span class="system-flag-chip">${systemFlagMini('usa')}</span>USA · Marktmodell</div>${rulesButton}</div>
      <p class="system-mech-tag">Hohes Basisbudget und starke Produktionssteuer. Geld gibt es auch auf Pump.</p>
      <div class="debt-meter-head"><span>Staatsschulden</span><b>${debt} / ${maxDebt} · Zinsen −${interest} AP/Jahr</b></div>
      <div class="debt-meter-track"><div class="debt-meter-fill" style="width:${clamp(debt / maxDebt * 100, 0, 100)}%"></div></div>
      <div class="sys-mini-actions">
        <button type="button" class="btn secondary" data-sys-borrow ${simulating || debt >= maxDebt ? 'disabled' : ''}>+5 AP Kredit</button>
        <button type="button" class="btn ghost" data-sys-repay ${simulating || debt <= 0 || freeAP(game) < 5 ? 'disabled' : ''} title="Tilgung aus freien, nicht im Entwurf verplanten AP">5 AP tilgen</button>
        <button type="button" class="btn accent" data-open-special ${simulating ? 'disabled' : ''}>System-Macht</button>
      </div>`;
    return;
  }

  if (sys.id === 'china') {
    const plans = game.modifiers.filter(m => m.label.includes('Fünfjahresplan')).map(m => `${m.label.replace('Fünfjahresplan: ', '')} (${m.remaining} J.)`);
    const cd = game.cooldowns?.cnPlan || 0;
    box.innerHTML = `<div class="system-mech-head"><div class="system-mech-name"><span class="system-flag-chip">${systemFlagMini('china')}</span>China · Parteistaat</div>${rulesButton}</div>
      <p class="system-mech-tag">Schnelle Zentralentscheidung ohne Koalitionswartezeit. Politikvertrauen ist unruhegedämpft.</p>
      <div class="sys-rule-pills"><span class="sys-rule-pill">3 Einsatz = 4 Wirkung</span><span class="sys-rule-pill">Hauptwirkung sofort</span><span class="sys-rule-pill">Schwache Selbstreinigung</span></div>
      ${plans.length ? `<div class="plan-chip-live">Aktiver Plan: ${plans.join(' · ')}</div>` : `<p class="system-mech-tag" style="margin-top:4px">${cd > 0 ? `Fünfjahresplan nach Absprache erst wieder in ${cd} Runde(n).` : 'Fünfjahresplan und Sofortbau sind einsatzbereit.'}</p>`}
      <div class="sys-mini-actions"><button type="button" class="btn accent" style="width:100%;flex:none" data-open-special ${simulating ? 'disabled' : ''}>${icon('layers', 14)} Fünfjahresplan & Sofortbau</button></div>`;
    return;
  }

  const split = getConsensusSplit(game, game.allocations);
  const queuedUnits = (game.consensusQueue || []).reduce((s, item) => s + Math.abs(item.amount), 0);
  box.innerHTML = `<div class="system-mech-head"><div class="system-mech-name"><span class="system-flag-chip">${systemFlagMini('eu')}</span>Europa · Konsens</div>${rulesButton}</div>
    <p class="system-mech-tag">Sozialschutz puffert Vertrauensstürze. Beschlüsse brauchen Abstimmung und wirken langsamer.</p>
    <div class="consensus-live">
      <div>Dieser Entwurf wirkt <b>sofort</b>: <b>${shortDeltaMap(split.now)}</b></div>
      <div>Wirkt <b>nächstes Jahr</b> per Konsens: <b>${shortDeltaMap(split.next)}</b>${queuedUnits ? ` · bereits ${queuedUnits} Stufen in der Abstimmung` : ''}</div>
    </div>
    <div class="sys-mini-actions"><button type="button" class="btn secondary" style="width:100%;flex:none" data-open-special ${simulating ? 'disabled' : ''}>${icon('scale', 14)} Pakte & Schnellverfahren</button></div>`;
}

function openSystemRulesModal() {
  const cards = ['usa', 'china', 'eu'].map(id => {
    const s = POLITICAL_SYSTEMS[id];
    const active = game.systemId === id;
    return `<div class="subpanel" style="${active ? 'border-color:#d1842f;box-shadow:0 0 0 2px rgba(209,132,47,.15)' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center"><h4 style="margin:0">${s.name} · ${s.badge}</h4><span class="system-flag-chip">${systemFlagMini(id)}</span></div>
      <p class="body-copy" style="font-size:11px;margin-top:6px"><b>${s.alignment}</b></p>
      <p class="body-copy" style="font-size:11px">Stärken: ${s.strengths.join(' · ')}</p>
      <p class="body-copy" style="font-size:11px">Preis dafür: ${s.tradeoffs.join(' · ')}</p>
    </div>`;
  }).join('');
  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">SPIELBARE POLITISCHE SYSTEME</span><h2>Drei Machtformen, drei Spielweisen</h2>
    <p class="modal-lead">Die Systemwahl bestimmt Regeln, Budget, Zeitverhalten und Spezialaktionen. Die ökologische Landschaft bestimmt die Startwerte – beides lässt sich frei kombinieren, etwa das US-Kreditmodell in einem Schwellenland oder Chinas Planung in einem Industrieland.</p></div>
    <div class="special-list">${cards}</div>
    <p class="muted-copy">Die Archetypen sind bewusst zugespitzt für das Spielerlebnis und kein vollständiges Abbild realer Staaten. Staatsstreich und Kollaps gelten in allen Modi, auch wenn China und Europa Schocks besser abfedern.</p>
  </div><div class="modal-footer"><button type="button" class="btn primary" data-close-modal>Schließen</button></div>`);
}

function openSpecialActionsModal() {
  const sys = getPoliticalSystem(game.systemId);
  if (sys.id === 'klassik') { openSystemRulesModal(); return; }
  const defs = SPECIAL_ACTIONS.filter(a => a.system === sys.id);
  const freeBudget = freeAP(game);
  const cardsHtml = defs.map(def => {
    const cooldown = game.cooldowns?.[def.id] || 0;
    const disabledBase = simulating || game.status !== 'running' || freeBudget < def.cost || cooldown > 0;
    const badge = cooldown > 0 ? `<span class="special-cd-badge">noch ${cooldown} R.</span>` : `<span class="special-cost-badge">${def.fastTrackCost ? `${def.cost}–${def.cost + def.fastTrackCost}` : def.cost} AP</span>`;
    let actionsHtml = '';
    if (def.needsFocus) {
      actionsHtml = `<div class="focus-grid">${Object.values(CHINA_PLAN_FOCUSES).map(f => `<button type="button" class="focus-btn" data-special-focus="${f.id}" ${disabledBase ? 'disabled' : ''}><b>${f.name}</b>${f.summary}</button>`).join('')}</div>`;
    } else if (def.needsLever) {
      actionsHtml = `<div class="special-card-actions">${DIRECT_VARS.map(key => `<button type="button" class="btn secondary tiny" data-special-lever="${key}" ${disabledBase ? 'disabled' : ''}>${VARIABLES[key].name} +6 (${def.cost} AP)</button>`).join('')}</div>`;
    } else if (def.fastTrackCost) {
      const fastCost = def.cost + def.fastTrackCost;
      const fastDisabled = simulating || game.status !== 'running' || freeBudget < fastCost || cooldown > 0;
      actionsHtml = `<div class="special-card-actions">
        <button type="button" class="btn secondary" data-special-run="${def.id}" ${disabledBase ? 'disabled' : ''}>Konsensweg · ${def.cost} AP</button>
        <button type="button" class="btn primary" data-special-run="${def.id}" data-fast-track="1" ${fastDisabled ? 'disabled' : ''}>Schnellbeschluss · ${fastCost} AP</button>
      </div>`;
    } else {
      actionsHtml = `<div class="special-card-actions"><button type="button" class="btn primary" data-special-run="${def.id}" ${disabledBase ? 'disabled' : ''}>Jetzt beschließen · ${def.cost} AP</button></div>`;
    }
    return `<article class="special-card"><div class="special-card-top"><div><span class="eyebrow">${def.tag}</span><h4>${def.name}</h4></div>${badge}</div><p>${def.description}</p><p class="muted-copy">${def.note}${def.cooldown ? ` Abklingzeit nach Beschluss: ${def.cooldown} ${def.cooldown === 1 ? 'Runde' : 'Runden'}.` : ''}</p>${actionsHtml}</article>`;
  }).join('');

  const debtModule = sys.id === 'usa' ? `<div class="subpanel" style="margin-top:12px;background:#eef4f5"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><b>USA-Kreditlinie: ${game.debt || 0} / ${sys.maxDebt} Staatsschulden</b><p class="muted-copy" style="margin-top:2px">Zinslast im Folgehaushalt: ${(game.debt || 0) ? Math.ceil(game.debt / 5) : 0} AP pro Jahr. Mehr Geld jetzt gegen weniger Budget später.</p></div><div class="inline-actions"><button type="button" class="btn secondary" id="modal-borrow-btn" ${game.debt >= sys.maxDebt ? 'disabled' : ''}>+5 AP Kredit</button><button type="button" class="btn ghost" id="modal-repay-btn" ${(game.debt || 0) <= 0 || freeBudget < 5 ? 'disabled' : ''}>5 AP tilgen</button></div></div></div>` : '';

  openModal(`${closeButton()}<div class="modal-body">
    <div class="modal-header"><span class="eyebrow">SYSTEM-MACHT · ${sys.name.toUpperCase()}</span><h2>${sys.name}: Besondere Staatsgewalt</h2>
    <p class="modal-lead">${sys.specialSummary}.<br>Für Sonderbeschlüsse frei: <b>${freeBudget} AP</b> von ${game.ap} AP Gesamtbudget (${spentAP(game.allocations)} AP bereits im Entwurf reserviert).</p></div>
    ${debtModule}
    <div class="special-list">${cardsHtml}</div>
  </div><div class="modal-footer"><button type="button" class="btn secondary" id="special-rules-link">Alle Systemregeln</button><span class="spacer"></span><button type="button" class="btn primary" data-close-modal>Fertig</button></div>`, {
    onMount(modal) {
      modal.querySelector('#modal-borrow-btn')?.addEventListener('click', () => {
        const next = borrowAP(game, 5);
        if (next !== game) { game = next; saveGame(); renderAll(); openSpecialActionsModal(); sound.click(); }
      });
      modal.querySelector('#modal-repay-btn')?.addEventListener('click', () => {
        const next = repayDebt(game, 5);
        if (next !== game) { game = next; saveGame(); renderAll(); openSpecialActionsModal(); sound.click(); }
      });
      modal.querySelector('#special-rules-link').addEventListener('click', () => openSystemRulesModal());
      modal.querySelectorAll('[data-special-run]').forEach(btn => btn.addEventListener('click', () => executeSpecialAction(btn.dataset.specialRun, { fastTrack: Boolean(btn.dataset.fastTrack) })));
      modal.querySelectorAll('[data-special-focus]').forEach(btn => btn.addEventListener('click', () => executeSpecialAction('cnPlan', { focus: btn.dataset.specialFocus })));
      modal.querySelectorAll('[data-special-lever]').forEach(btn => btn.addEventListener('click', () => executeSpecialAction('cnMega', { lever: Number(btn.dataset.specialLever) })));
    }
  });
}

function executeSpecialAction(actionId, payload = {}) {
  const before = [...game.values];
  const next = applySpecialAction(game, actionId, payload);
  if (next === game) {
    toast('Aktion nicht möglich: Prüfe Aktionspunkte oder Abklingzeit.', 'warn');
    return;
  }
  game = recordScenarioSpecial(next, payload);
  const trace = (game.lastSystemAction?.applied || []).map(a => ({ to: a.target, delta: a.delta }));
  world.setState(game, game.allocations);
  world.flashImpact(trace, game.values);
  setTicker(game.lastSystemAction.title, game.lastSystemAction.detail);
  closeModal(false);
  if (isCompactViewport()) setMobileSheet(false);
  renderAll();
  saveGame();
  sound.chime();
  toast(`${game.lastSystemAction.title} – sofort umgesetzt`, 'good');
}

const BUILDING_LABELS = {
  residential: 'Wohnhaus im Schnitt', townhouse: 'Stadt- und Reihenhaus', hospital: 'Klinikgebäude', familycenter: 'Familienzentrum',
  school: 'Schulgebäude', university: 'Hochschule', library: 'Bibliothek im Schnitt', factory: 'Produktionshalle', powerplant: 'Kraftwerksgebäude',
  recycling: 'Kreislauf- und Sortieranlage', warehouse: 'Logistik- und Lagerhalle', parliament: 'Parlament · Plenarsaal', dome: 'Senatssaal',
  ministry: 'Ministerialverwaltung', museum: 'Kultur- und Ausstellungshaus', market: 'Markthalle und Cafés', hangar: 'Flugzeug-Wartungshangar',
  monitor: 'Umweltmessstation', barn: 'Wirtschaftsgebäude', mediatower: 'Medienturm', silo: 'Getreidesilo', greenhouse: 'Treibhausanlage'
};

function buildingDetailText(b) {
  if (b.type === 'hall') return 'Fünf Check-in-Inseln A–E, Schlangen aus einzelnen Menschen zwischen Leitplanken, wanderndes Gepäck auf drei Karussells, Sitzreihen, Rolltreppen und vier Gates A1–A4 an der X-ausgesteiften Glasfassade.';
  const map = {
    residential: 'Vier freigeschnittene Wohnungen mit Betten, Kissen und Decken, Esstischen, Stühlen und Zimmerpflanzen. Bewohner bewegen sich zwischen den einzelnen Räumen.',
    townhouse: 'Kleine Stadtwohnungen mit eigenen Zimmern, Möbeln, Pflanzen und Menschen im Alltag – beim Hineinzoomen bis auf Bodenfliesen und Bodenbeschriftung.',
    hospital: 'Offene Stationen mit Krankenbetten, Kissen, Decken und Infusionsständern. Pflegepersonal in hellen Jacken geht zwischen den Betten und der Anmeldung umher.',
    familycenter: 'Kleine Gruppenräume mit Tischen, Spielplätzen, Betten und Familien im Schnittmodell.',
    school: 'Klassenzimmer mit einzelnen Tischen, Bildschirmen, Stühlen, Regalen und Schülern in den Gängen.',
    university: 'Seminarräume mit Reihen von Arbeitsplätzen, Geräten und laufenden Studierenden; Posterwände markieren die Institutsebene.',
    library: 'Buchhallen mit dichten Regalen voller farbiger Buchreihen, Leseplätze und Personen zwischen den Regalreihen.',
    factory: 'Laufende Fließbänder mit Kisten, Pressen mit bewegten Stempeln, schwingende Roboterarme, Lagerregale und Arbeiter mit gelben Warnwesten.',
    powerplant: 'Offene Maschinenhalle mit Produktionslinien, Prüfständen und Technikern in Sicherheitswesten.',
    recycling: 'Sortierbänder, Materialkisten, Regale und einzelne Arbeitsplätze der Kreislaufwirtschaft.',
    warehouse: 'Regalzeilen mit Kisten, Fördertechnik und laufender Kommissionierung im Schnitt.',
    parliament: 'Halbkreisförmige Sitzreihen um das Rednerpult, Abgeordnete und Besucher. Vor dem Gebäude zieht je nach Politik-Vertrauen eine Menschenmenge mit Plakaten auf.',
    dome: 'Offener Sitzungssaal mit Rednerpult und ringförmig angeordneten Sitzreihen.',
    ministry: 'Arbeitsplätze mit Monitoren, Reihenbüros, Besprechungstische und laufende Beschäftigte.',
    museum: 'Ausstellungs- und Arbeitsräume mit Tischen, Regalen, Infotafeln und Besuchern.',
    market: 'Regale mit einzelnen Warenpaketen, Marktstände und kleine Tische mit Stühlen; Käufer laufen zwischen den Verkaufsreihen.',
    hangar: 'Abgestelltes Flugzeug mit Tragflächen und Leitwerk in der Wartungsbox, dazu Werkzeugregale, Werkbänke und Techniker in Warnwesten.',
    monitor: 'Messraum mit Arbeitsplätzen und Kontrollbildschirmen am Fluss.',
    barn: 'Lager- und Arbeitsraum des landwirtschaftlichen Hofs.'
  };
  return map[b.type] || 'Freigeschnittene Arbeitsräume mit Schreibtischen, Bildschirmen, Stühlen und sich bewegenden Personen.';
}

function showBuildingCard(b) {
  buildingCardTarget = b;
  renderBuildingCard(b);
  $('#building-card').hidden = false;
  $('#map-hint').style.display = 'none';
}

function hideBuildingCard(clearSelection = false) {
  buildingCardTarget = null;
  $('#building-card').hidden = true;
  if (!isCompactViewport()) $('#map-hint').style.display = '';
  else $('#map-hint').style.display = '';
  if (clearSelection && typeof world !== 'undefined') world.selectedBuilding = null;
}

function renderBuildingCard(b) {
  const idx = VARIABLES[b.varIndex] ? b.varIndex : 1;
  const vDef = VARIABLES[idx];
  const tone = toneForValue(idx, game.values[idx]);
  const isHall = b.type === 'hall';
  const title = isHall ? b.label : (b.label && !['Wohnen', 'Produktion'].includes(b.label) ? b.label : (BUILDING_LABELS[b.type] || vDef.name));
  const direct = DIRECT_VARS.includes(idx);
  const alloc = game.allocations[idx] || 0;
  $('#building-card').innerHTML = `<div class="bc-head">
    <span class="bc-icon" style="background:${vDef.color}18;color:${vDef.color}">${icon(VAR_ICONS[idx], 17)}</span>
    <div class="bc-title-wrap"><h3>${title}</h3><span>${isHall ? 'ARCHITEKTUR-CUTAWAY · IMMER OFFEN' : 'KLICK-SCHNITT · ' + vDef.name.toUpperCase()}</span></div>
    <span class="tone-badge tone-${tone}">${fmt(game.values[idx])}</span>
    <button type="button" class="micro-btn" id="bc-close-btn" aria-label="Gebäudeansicht schließen">${icon('close', 16)}</button>
  </div>
  <p class="bc-desc">${buildingDetailText(b)}</p>
  <div class="bc-live-row">
    <span>${vDef.name}: <b>${getZone(idx, game.values[idx]).label}</b></span>
    ${direct && !isHall ? `<span class="bc-invest"><button type="button" data-bc-step="-1" ${adjustAllocation(game, idx, -1) === game ? 'disabled' : ''}>−</button><span>${alloc > 0 ? '+' + alloc : alloc}</span><button type="button" data-bc-step="1" ${adjustAllocation(game, idx, 1) === game ? 'disabled' : ''}>+</button></span>` : `<span class="eyebrow">Zoom: ${Math.round(world.cam.zoom * 100)} %</span>`}
  </div>
  <div class="bc-actions">
    <button type="button" class="btn accent" id="bc-zoom-deeper">${icon('target', 14)} ${isHall ? 'Weiter ins Terminal-Detail' : 'Tiefer in den Raum zoomen'}</button>
    <button type="button" class="btn secondary" id="bc-open-area">Bereich steuern</button>
  </div>`;

  $('#bc-close-btn').addEventListener('click', () => { hideBuildingCard(true); });
  $('#bc-open-area').addEventListener('click', () => {
    hideBuildingCard(false);
    openAreaModal(idx);
  });
  $('#bc-zoom-deeper').addEventListener('click', () => {
    if (isHall) {
      const presets = [
        { x: 1320, y: 642, z: 2.5 }, { x: 1385, y: 707, z: 3.05 }, { x: 1410, y: 786, z: 2.55 }, { x: 1390, y: 661, z: 1.85 }
      ];
      const p = presets[hallDetailStep % presets.length];
      hallDetailStep++;
      world.targetCam.x = (p.x - p.y) * (Math.sqrt(3) / 2);
      world.targetCam.y = (p.x + p.y) * 0.5 - 14;
      world.targetCam.zoom = p.z;
      world.selectedBuilding = b;
    } else {
      world.focusBuilding(b, Math.min(4.8, Math.max(2.4, world.targetCam.zoom * 1.45)));
    }
  });
  document.querySelectorAll('#building-card [data-bc-step]').forEach(btn => btn.addEventListener('click', () => {
    applyDraftStep(idx, Number(btn.dataset.bcStep));
    renderBuildingCard(b);
  }));
}

function updateStyleButton() {
  const label = $('#style-mode-label');
  if (label) label.textContent = (VISUAL_STYLE_LABELS[world.visualStyle] || VISUAL_STYLE_LABELS.atmosphere).short;
}

function updateCutawayButton() {
  const label = $('#cutaway-mode-label');
  if (!label || !world) return;
  const names = { auto: 'Auto', open: 'Offen', closed: 'Dach' };
  label.textContent = names[world.cutawayMode] || 'Auto';
  $('#cutaway-btn').classList.toggle('active', world.cutawayMode === 'open');
}
