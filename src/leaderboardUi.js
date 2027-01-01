import { icon } from './icons.js';
import { LEADERBOARD_BOARDS, BOARD_LABELS } from './leaderboardScore.js';
import { DEFAULT_LB_API, resolveLeaderboardBase, fetchLeaderboard, postLeaderboardScore } from './leaderboardApi.js';
import { filterFriendsBoard, dailyKeyForDate } from './dailyDuel.js';

const FRIENDS_KEY = 'worleco.friends.v1';

export function readSavedFriends() {
  try { const arr = JSON.parse(globalThis.localStorage?.getItem(FRIENDS_KEY) || '[]'); return Array.isArray(arr) ? arr.filter(x => typeof x === 'string').slice(0, 30) : []; } catch { return []; }
}

function writeSavedFriends(list) {
  try { globalThis.localStorage?.setItem(FRIENDS_KEY, JSON.stringify(list.slice(0, 30))); } catch { /* ignore */ }
}

const SYSTEM_BADGES = {
  usa: { label: 'USA', color: '#2f5f91' },
  china: { label: 'China', color: '#c9382f' },
  eu: { label: 'Europa', color: '#2b539e' },
  klassik: { label: 'Klassik', color: '#2f6f73' }
};

function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.completedRounds !== a.completedRounds) return b.completedRounds - a.completedRounds;
    if ((a.achievedAt || 0) !== (b.achievedAt || 0)) return (a.achievedAt || 0) - (b.achievedAt || 0);
    return String(a.name).localeCompare(String(b.name), 'de');
  });
}

function systemBadge(systemId) {
  const s = SYSTEM_BADGES[systemId] || SYSTEM_BADGES.klassik;
  return `<span class="lb-system-badge" style="color:${s.color};background:${s.color}16;border-color:${s.color}35">${s.label}</span>`;
}

export function mergeBoardEntries(prev, b, now = Date.now()) {
  const prevEntries = Array.isArray(prev?.entries) ? prev.entries : [];
  const incoming = b?.entry && typeof b.entry === 'object' ? b.entry : null;
  const base = prev || { board: b.board, label: BOARD_LABELS[b.board] || b.board, entries: [], uniquePlayers: 0, updatedAt: 0 };
  const byId = new Map();
  for (const e of prevEntries) if (e && e.userId) byId.set(e.userId, e);
  if (incoming && incoming.userId) {
    const existing = byId.get(incoming.userId);
    byId.set(incoming.userId, { ...(existing || {}), ...incoming });
  }
  const entries = sortEntries([...byId.values()]).map((e, i) => ({ ...e, rank: i + 1 })).slice(0, 100);
  const prevUnique = Number(base.uniquePlayers) || 0;
  const uniquePlayers = typeof b.uniquePlayers === 'number'
    ? b.uniquePlayers
    : Math.max(prevUnique, byId.size, prevUnique + (b.newPlayer ? 1 : 0));
  const myEntry = incoming || base.myEntry || null;
  return { ...base, entries, myEntry, uniquePlayers, updatedAt: now };
}

export function gameOwnedByAuthUser(game, authState) {
  if (!game || !authState?.authenticated || !authState.user?.id) return false;
  if (game.saveScope) return game.saveScope === `user_${authState.user.id}`;
  if (game.ownerId != null) return String(game.ownerId) === String(authState.user.id);
  return false;
}

export function installLeaderboardUi({ openModal, closeModal, toast, getGame, getAuth, isStarted, openSystemIntro, openAuthGate }) {
  const lbBase = resolveLeaderboardBase({ hostname: globalThis.location.hostname, search: globalThis.location.search, sessionStorage: globalThis.sessionStorage });
  let activeBoard = 'all';
  const cache = new Map();
  const errors = new Map();
  const loading = new Set();
  let requestSeq = 0;
  let openToken = 0;
  let lastAutoSignature = '';
  let autoInFlight = false;
  let statusNote = '';

  function currentAuthUser() {
    const s = getAuth()?.snapshot?.();
    return s?.authenticated ? s.user : null;
  }

  async function loadBoard(board, force = false) {
    if (board === 'friends') {
      activeBoard = 'friends';
      const seq = ++requestSeq;
      loading.add('all');
      errors.delete('friends');
      renderShellState();
      try {
        if (!cache.has('all') || force) cache.set('all', await fetchLeaderboard('all', { base: lbBase }));
      } catch (e) {
        errors.set('friends', e.message || 'Bestenliste nicht erreichbar.');
      } finally {
        loading.delete('all');
        if (seq === requestSeq || cache.has('all')) renderShellState();
      }
      return;
    }
    activeBoard = LEADERBOARD_BOARDS.includes(board) ? board : 'all';
    const seq = ++requestSeq;
    if (!cache.has(activeBoard) || force) loading.add(activeBoard);
    errors.delete(activeBoard);
    renderShellState();
    try {
      const opts = activeBoard === 'daily' ? { base: lbBase, date: dailyKeyForDate() } : { base: lbBase };
      const data = await fetchLeaderboard(activeBoard, opts);
      cache.set(activeBoard, data);
    } catch (e) {
      errors.set(activeBoard, e.message || 'Bestenliste nicht erreichbar.');
    } finally {
      loading.delete(activeBoard);
      if (seq === requestSeq || cache.has(activeBoard)) renderShellState();
    }
  }

  function getViewData() {
    if (activeBoard !== 'friends') return cache.get(activeBoard);
    const me = currentAuthUser();
    return filterFriendsBoard(cache.get('all'), readSavedFriends(), me?.id || null);
  }

  function mergeSubmitResult(res) {
    for (const b of res.boards || []) {
      cache.set(b.board, mergeBoardEntries(cache.get(b.board), b));
    }
  }

  function renderBoardBody() {
    const body = document.querySelector('#lb-body');
    if (!body) return;
    const data = getViewData();
    const error = errors.get(activeBoard);
    const isLoading = loading.has(activeBoard);
    const me = currentAuthUser();

    if (!data && isLoading) {
      body.innerHTML = `<div class="lb-loading"><span class="sim-spinner"></span><p>Bestenliste wird geladen …</p></div>`;
      return;
    }
    if (error && !data) {
      body.innerHTML = `<div class="lb-error-state"><p><b>Bestenliste gerade nicht erreichbar.</b><br>${esc(error)}</p><button type="button" class="btn secondary" id="lb-retry-inline">Erneut versuchen</button></div>`;
      body.querySelector('#lb-retry-inline')?.addEventListener('click', () => loadBoard(activeBoard, true));
      return;
    }
    const allEntries = Array.isArray(data?.entries) ? data.entries : [];
    const podium = allEntries.slice(0, 3);
    const medals = ['#d8a637', '#8d9aa7', '#b57b53'];

    const podiumHtml = podium.length ? `<div class="lb-podium">${podium.map((e, idx) => {
      const isMe = me && e.userId === me.id;
      return `<article class="lb-podium-card p${idx + 1} ${isMe ? 'is-me' : ''}">
        <div class="lb-medal" style="background:${medals[idx]}">${idx + 1}</div>
        <div class="lb-avatar">${esc((e.name || 'S').slice(0, 1).toUpperCase())}</div>
        <h4>${esc(e.name)}${e.guest ? '<small>Gast</small>' : ''}</h4>
        <div class="lb-podium-score">${e.score}<small>Punkte</small></div>
        <div class="lb-podium-tags">${systemBadge(e.systemId)}<span>${esc(e.statusLabel)}</span></div>
      </article>`;
    }).join('')}</div>` : '';

    const rows = allEntries.map(e => {
      const isMe = me && e.userId === me.id;
      return `<tr class="${isMe ? 'lb-row-me' : ''}">
        <td class="lb-rank">${e.rank}</td>
        <td class="lb-player"><b>${esc(e.name)}</b>${isMe ? '<span class="lb-you-pill">DU</span>' : ''}${e.guest ? '<em class="lb-guest-pill">Gast</em>' : ''}<small>@${esc(e.username || '')}</small></td>
        <td>${systemBadge(e.systemId)}</td>
        <td class="lb-points"><strong>${e.score}</strong><small>/100</small></td>
        <td class="lb-num">${e.completedRounds}</td>
        <td class="lb-status-cell">${esc(e.statusLabel)}</td>
        <td class="lb-bars-cell">
          <div class="lb-mini-meter" title="Lebensqualität ${e.lq}"><span>LQ</span><i><b style="width:${Math.min(100, e.lq / 29 * 100)}%;background:#2f8f68"></b></i></div>
          <div class="lb-mini-meter" title="Politik ${e.pol}"><span>POL</span><i><b style="width:${Math.max(2, (e.pol + 11) / 48 * 100)}%;background:#3c78b4"></b></i></div>
          <div class="lb-mini-meter" title="Umweltbelastung ${e.env}"><span>UMW</span><i><b style="width:${Math.min(100, e.env / 29 * 100)}%;background:#d65a45"></b></i></div>
        </td>
      </tr>`;
    }).join('');

    body.innerHTML = `${error ? `<div class="lb-inline-warning">Aktualisierung fehlgeschlagen – zeige den letzten geladenen Stand.</div>` : ''}
      ${podiumHtml}
      ${rows ? `<div class="lb-table-wrap"><table class="lb-table"><thead><tr><th>#</th><th>Regent:in</th><th>Modus</th><th>Punkte</th><th>Runden</th><th>Ergebnis</th><th class="lb-bars-head">Zustand im Bestwert</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="lb-empty-state">
        ${icon('trophy', 34)}
        <h3>Noch kein Eintrag in „${activeBoard === 'friends' ? 'deiner Freundesliste' : esc(BOARD_LABELS[activeBoard] || 'dieser Liste')}“</h3>
        <p>Die Bestenliste wartet auf die erste Regierung. Melde dich mit deinem World-Race-Konto an – nach der ersten gespielten Runde kannst du deinen Punktestand melden, und am Ende jeder Runde trägt sich der Bestwert automatisch ein.</p>
      </div>`}
      ${me && data?.myEntry && data.myEntry.userId === me.id && !allEntries.some(e => e.userId === me.id) ? `<div class="lb-inline-warning" style="margin-top:10px">Dein persönlicher Bestwert: <b>${data.myEntry.score}</b> Punkte (${esc(data.myEntry.statusLabel || '')}) – außerhalb der Top 100.</div>` : ''}
      <div class="lb-meta-row"><span><b>${data?.uniquePlayers ?? allEntries.length}</b> Spieler in dieser Liste · Top ${allEntries.length} angezeigt</span><span>Bestwert pro Spieler und Liste</span></div>`;
  }

  function syncFriendsBar() {
    const bar = document.querySelector('#lb-friends-bar');
    if (!bar) return;
    bar.hidden = activeBoard !== 'friends';
    if (bar.hidden) return;
    const friends = readSavedFriends();
    bar.innerHTML = `<div class="lb-friends-add"><input id="lb-friend-input" type="text" placeholder="World-Race-Benutzername" maxlength="24" /><button type="button" class="btn secondary tiny" id="lb-friend-add">Hinzufügen</button></div>
      <div class="lb-friend-chips">${friends.length ? friends.map(u => `<span class="lb-friend-chip">${esc(u)}<button type="button" data-friend-remove="${esc(u)}" aria-label="${esc(u)} entfernen">×</button></span>`).join('') : '<span class="muted-copy">Noch keine Freunde eingetragen. Du siehst hier deine eigenen Bestwerte und die deiner eingetragenen Benutzernamen.</span>'}</div>`;
    const add = () => {
      const inp = bar.querySelector('#lb-friend-input');
      const u = String(inp?.value || '').trim().replace(/[^a-z0-9_äöüß.\-]/gi, '').slice(0, 24).toLowerCase();
      if (!u) return;
      const next = [...new Set([...readSavedFriends(), u])];
      writeSavedFriends(next);
      loadBoard('friends', false);
    };
    bar.querySelector('#lb-friend-add')?.addEventListener('click', add);
    bar.querySelector('#lb-friend-input')?.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); add(); } });
    bar.querySelectorAll('[data-friend-remove]').forEach(btn => btn.addEventListener('click', () => {
      const target = btn.dataset.friendRemove;
      writeSavedFriends(readSavedFriends().filter(u => u !== target));
      loadBoard('friends', false);
    }));
  }

  function renderShellState() {
    const modal = document.querySelector('.leaderboard-modal');
    if (!modal) return;
    modal.querySelectorAll('[data-lb-board]').forEach(btn => {
      const active = btn.dataset.lbBoard === activeBoard;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    renderBoardBody();
    syncFriendsBar();
    const note = modal.querySelector('#lb-note');
    if (note) note.textContent = statusNote;
    const submitBtn = modal.querySelector('#lb-submit-score');
    const authState = getAuth()?.snapshot?.();
    const game = getGame();
    if (submitBtn) {
      const owns = gameOwnedByAuthUser(game, authState);
      const canSubmit = Boolean(isStarted() && owns && game.completedRounds >= 1);
      submitBtn.disabled = !canSubmit;
      submitBtn.title = !authState?.authenticated
        ? 'Zum Melden deines Punktestands bitte anmelden'
        : !owns
          ? 'Diese Amtszeit gehört zu einem anderen Konto oder dem lokalen Spiel'
          : game.completedRounds < 1 ? 'Nach der ersten abgeschlossenen Runde verfügbar' : 'Aktuellen Punktestand an die Cloud-Bestenliste melden';
    }
  }

  async function submitScore(manual = true) {
    const game = getGame();
    const authState = getAuth()?.snapshot?.();
    if (!authState?.authenticated || !authState.token) {
      statusNote = 'Melde dich an, um deinen Punktestand in die gemeinsame Bestenliste einzutragen.';
      renderShellState();
      if (manual) toast('Für die Bestenliste bitte mit World-Race-Konto anmelden.', 'warn');
      return null;
    }
    if (!game || game.completedRounds < 1) {
      if (manual) statusNote = 'Schließe zuerst mindestens eine Runde ab, damit ein Punktestand entsteht.';
      renderShellState();
      return null;
    }
    if (!gameOwnedByAuthUser(game, authState)) {
      statusNote = 'Diese Amtszeit wurde unter einem anderen Konto oder lokal begonnen und wird nicht in das aktive Konto eingetragen.';
      renderShellState();
      if (manual) toast(statusNote, 'warn');
      return null;
    }
    const modal = document.querySelector('.leaderboard-modal');
    const submitBtn = modal?.querySelector('#lb-submit-score');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await postLeaderboardScore(game, authState.token, { base: lbBase });
      mergeSubmitResult(res);
      const bestAll = (res.boards || []).find(b => b.board === 'all');
      statusNote = bestAll?.improved
        ? `Eingetragen! Dein Bestwert in „Gesamt“: ${res.entry.score} Punkte (Platz ${bestAll.rank ?? '–'}).`
        : `Bestenliste aktuell: Dein bisheriger Bestwert in „Gesamt“ bleibt ${bestAll?.entry?.score ?? res.entry.score} Punkte.`;
      renderShellState();
      if (manual) toast(statusNote, 'good');
      return res;
    } catch (e) {
      if (manual) { statusNote = e.message; renderShellState(); toast(e.message, 'warn'); }
      throw e;
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      renderShellState();
    }
  }

  function openLeaderboard({ fromIntro = false, board = 'all' } = {}) {
    activeBoard = LEADERBOARD_BOARDS.includes(board) ? board : 'all';
    statusNote = '';
    openToken++;
    const token = openToken;

    openModal(`<div class="lb-header">
      <div class="lb-title-row"><span class="lb-trophy-badge">${icon('trophy', 24)}</span><div><span class="eyebrow light">CLOUD-BESTENLISTE · WORLD-RACE-KONTEN</span><h2>Wer regiert am besten?</h2></div></div>
      <button type="button" class="modal-close lb-close-dark" data-close-modal aria-label="Bestenliste schließen">${icon('close', 18)}</button>
      <p>Der persönliche Bestwert jeder Spielerin und jedes Spielers – weltweit und nach politischem Modell. Punkte werden serverseitig berechnet und dein Name kommt direkt aus deinem World-Race-Konto.</p>
    </div>
    <div class="lb-filters" role="tablist" aria-label="Bestenliste filtern">
      ${LEADERBOARD_BOARDS.map(b => `<button type="button" role="tab" data-lb-board="${b}" class="${b === activeBoard ? 'active' : ''}">${BOARD_LABELS[b]}</button>`).join('')}
      <button type="button" role="tab" data-lb-board="friends" class="${activeBoard === 'friends' ? 'active' : ''}">Freunde</button>
    </div>
    <div class="lb-friends-bar" id="lb-friends-bar" ${activeBoard === 'friends' ? '' : 'hidden'}></div>
    <div class="lb-body" id="lb-body"></div>
    <div class="lb-footer">
      <div class="lb-note" id="lb-note"></div>
      <div class="lb-footer-actions">
        <button type="button" class="btn secondary" id="lb-refresh">Aktualisieren</button>
        <button type="button" class="btn primary" id="lb-submit-score">Punktestand melden</button>
      </div>
    </div>
    <details class="lb-rules"><summary>Wie wird der Punktestand berechnet?</summary><p>Zustandsgüte der acht Bereiche (bis 58 Punkte) + Regierungszeit bis 12 Runden (bis 24) + politisches Vertrauen ±6. <b>Paradies-Bonus +18</b>, Abschluss der Amtszeit +6. Nach einem <b>Staatsstreich oder Kollaps maximal 25 Punkte</b>. Gesamtliste = dein bester Lauf in einem beliebigen Modus; jede Modus-Liste = dein bester Lauf in genau diesem Modus.</p></details>`, {
      className: 'leaderboard-modal',
      onClose: () => {
        if (fromIntro && !isStarted()) setTimeout(() => { if (!isStarted() && !document.querySelector('.modal-backdrop')) openSystemIntro(); }, 20);
      },
      onMount(modal) {
        modal.querySelectorAll('[data-lb-board]').forEach(btn => btn.addEventListener('click', () => { syncFriendsBar(); loadBoard(btn.dataset.lbBoard, false); }));
        syncFriendsBar();
        modal.querySelector('#lb-refresh').addEventListener('click', () => loadBoard(activeBoard, true));
        modal.querySelector('#lb-submit-score').addEventListener('click', () => submitScore(true));
      }
    });
    loadBoard(activeBoard, false);
  }

  async function autoSubmit() {
    const authState = getAuth()?.snapshot?.();
    const game = getGame();
    if (!isStarted() || !authState?.authenticated || !authState.token || !game || game.completedRounds < 1) return;
    if (!gameOwnedByAuthUser(game, authState)) return;
    const sig = `${game.runId || game.saveScope || ''}|${game.completedRounds}|${JSON.stringify(game.values)}|${game.status}`;
    if (sig === lastAutoSignature || autoInFlight) return;
    autoInFlight = true;
    try {
      await postLeaderboardScore(game, authState.token, { base: lbBase });
      lastAutoSignature = sig;
    } catch { /* non-blocking for gameplay; manual retry available in modal */ } finally {
      autoInFlight = false;
    }
  }

  return { openLeaderboard, autoSubmit, submitScore, apiBase: lbBase || DEFAULT_LB_API };
}
