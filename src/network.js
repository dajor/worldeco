import { VARIABLES, LINKS, qualityOf, toneForValue, clamp } from './simulation.js';
import { icon, VAR_ICONS } from './icons.js';

const NODE_POS = {
  0: { x: 135, y: 140 },
  1: { x: 135, y: 335 },
  3: { x: 135, y: 525 },
  2: { x: 385, y: 125 },
  4: { x: 395, y: 355 },
  5: { x: 645, y: 410 },
  7: { x: 645, y: 200 },
  6: { x: 835, y: 500 },
  8: { x: 835, y: 120 }
};

const NODE_COLORS = {
  0: '#2f8f68', 1: '#d4832f', 2: '#d65a45', 3: '#3c78b4', 4: '#b58a2e', 5: '#8b6cb0', 6: '#56747d', 7: '#334e68', 8: '#9a6b2b'
};

const TONE_BG = {
  good: '#dff2e8', ok: '#e7f0db', mid: '#f8efd2', warn: '#fbe4d4', bad: '#f7d8d2'
};

function curvePath(link) {
  const a = NODE_POS[link.from], b = NODE_POS[link.to];
  if (link.from === link.to) {
    const side = link.from === 1 ? -1 : 1;
    return `M ${a.x + 58} ${a.y - 26} C ${a.x + 120 * side} ${a.y - 125}, ${a.x + 155 * side} ${a.y + 30}, ${a.x + 72} ${a.y - 5}`;
  }
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const startX = a.x + (dx / len) * 74, startY = a.y + (dy / len) * 34;
  const endX = b.x - (dx / len) * 76, endY = b.y - (dy / len) * 35;
  const bend = (link.nr % 2 === 0 ? 1 : -1) * Math.min(68, len * 0.14);
  const nx = -dy / len, ny = dx / len;
  const c1x = startX + dx * 0.32 + nx * bend, c1y = startY + dy * 0.32 + ny * bend;
  const c2x = startX + dx * 0.68 + nx * bend, c2y = startY + dy * 0.68 + ny * bend;
  return `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`;
}

export function curveChartSvg(link, values, width = 340, height = 168) {
  const v = VARIABLES[link.from];
  const padL = 38, padR = 14, padT = 16, padB = 28;
  const w = width - padL - padR, h = height - padT - padB;
  const pts = [];
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const x = v.min + (v.max - v.min) * (i / steps);
    const y = link.curve(x, values);
    pts.push({ x, y });
  }
  let minY = Math.min(0, ...pts.map(p => p.y)), maxY = Math.max(0.5, ...pts.map(p => p.y));
  if (maxY - minY < 4) maxY = minY + 4;
  const sx = x => padL + ((x - v.min) / (v.max - v.min || 1)) * w;
  const sy = y => padT + (1 - (y - minY) / (maxY - minY)) * h;
  const path = pts.map((p, i) => `${i ? 'L' : 'M'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(' ');
  const area = `${path} L ${sx(v.max).toFixed(1)} ${sy(0).toFixed(1)} L ${sx(v.min).toFixed(1)} ${sy(0).toFixed(1)} Z`;
  const curX = values[link.from];
  const curY = link.curve(curX, values);
  const zeroY = sy(0);
  return `<svg class="curve-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Wirkungskurve von ${v.name}">
    <rect x="${padL}" y="${padT}" width="${w}" height="${Math.max(0, zeroY - padT)}" fill="rgba(47,143,104,.07)"/>
    <rect x="${padL}" y="${zeroY}" width="${w}" height="${Math.max(0, padT + h - zeroY)}" fill="rgba(214,90,69,.07)"/>
    <line x1="${padL}" x2="${padL + w}" y1="${zeroY}" y2="${zeroY}" stroke="#8d9996" stroke-width="1.2"/>
    <line x1="${padL}" x2="${padL}" y1="${padT}" y2="${padT + h}" stroke="#a4afac" stroke-width="1"/>
    <line x1="${padL}" x2="${padL + w}" y1="${padT + h}" y2="${padT + h}" stroke="#a4afac" stroke-width="1"/>
    <path d="${area}" fill="rgba(58,126,132,.12)"/>
    <path d="${path}" fill="none" stroke="#236e75" stroke-width="2.8" stroke-linecap="round"/>
    <line x1="${sx(curX)}" x2="${sx(curX)}" y1="${padT}" y2="${padT + h}" stroke="#d4832f" stroke-width="1.3" stroke-dasharray="4 4"/>
    <circle cx="${sx(curX)}" cy="${sy(curY)}" r="5.5" fill="#d4832f" stroke="#fff" stroke-width="2"/>
    <text x="${padL}" y="${height - 8}" font-size="10" fill="#5f6f6d" text-anchor="middle">${v.min}</text>
    <text x="${sx(curX)}" y="${height - 8}" font-size="10" font-weight="700" fill="#b6691f" text-anchor="middle">${Math.round(curX)}</text>
    <text x="${padL + w}" y="${height - 8}" font-size="10" fill="#5f6f6d" text-anchor="middle">${v.max}</text>
    <text x="${padL - 7}" y="${sy(maxY) + 4}" font-size="10" fill="#5f6f6d" text-anchor="end">${maxY.toFixed(maxY % 1 ? 1 : 0)}</text>
    <text x="${padL - 7}" y="${sy(minY) + 4}" font-size="10" fill="#5f6f6d" text-anchor="end">${minY.toFixed(minY % 1 ? 1 : 0)}</text>
    <text x="${sx(curX) + 8}" y="${Math.max(padT + 10, sy(curY) - 9)}" font-size="11" font-weight="700" fill="#a75f16">akt. ${curY >= 0 ? '+' : ''}${curY.toFixed(1)}</text>
  </svg>`;
}

export class NetworkView {
  constructor(root, callbacks = {}) {
    this.root = root;
    this.onInspectVar = callbacks.onInspectVar || (() => {});
    this.onLocateVar = callbacks.onLocateVar || (() => {});
    this.selectedLink = null;
    this.selectedNode = null;
    this.highlightedLinks = null;
    this.filter = 'all';
    this.svg = root.querySelector('#network-svg');
    this.inspector = root.querySelector('#link-inspector');
    this.delayedList = root.querySelector('#network-delayed');
    this.filterBar = root.querySelector('#network-filters');
    this.filterBar.addEventListener('click', ev => {
      const btn = ev.target.closest('[data-filter]');
      if (!btn) return;
      this.filter = btn.dataset.filter;
      this.highlightedLinks = null;
      this.render(this.state);
    });
    this.svg.addEventListener('click', ev => {
      const edge = ev.target.closest('[data-link]');
      if (edge) {
        this.highlightedLinks = null;
        this.selectedLink = Number(edge.dataset.link);
        this.selectedNode = null;
        this.render(this.state);
        return;
      }
      const node = ev.target.closest('[data-node]');
      if (node) {
        this.highlightedLinks = null;
        this.selectedNode = Number(node.dataset.node);
        this.selectedLink = null;
        this.render(this.state);
      }
    });
    this.svg.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const node = ev.target.closest('[data-node]');
      const edge = ev.target.closest('[data-link]');
      if (node) { ev.preventDefault(); this.selectedNode = Number(node.dataset.node); this.selectedLink = null; this.render(this.state); }
      if (edge) { ev.preventDefault(); this.selectedLink = Number(edge.dataset.link); this.selectedNode = null; this.render(this.state); }
    });
    this.inspector.addEventListener('click', ev => {
      const locate = ev.target.closest('[data-locate]');
      if (locate) this.onLocateVar(Number(locate.dataset.locate));
      const openVar = ev.target.closest('[data-open-var]');
      if (openVar) this.onInspectVar(Number(openVar.dataset.openVar));
    });
  }

  matches(link) {
    if (this.filter === 'delays') return link.delay !== 'sofort' && !link.delay.startsWith('sofort');
    if (this.filter === 'budget') return link.to === 8;
    if (this.filter === 'direct') return link.from === 0 || link.from === 1 || link.from === 3 || link.from === 4;
    return true;
  }

  render(state) {
    this.state = state;
    if (!state) return;
    const values = [...state.values, state.ap];
    const traceByLink = new Map();
    for (const t of state.lastTrace || []) {
      if (!t.order || t.order < 1) continue;
      const prev = traceByLink.get(t.order) || 0;
      traceByLink.set(t.order, prev + t.delta);
    }
    const filterBtns = this.filterBar.querySelectorAll('[data-filter]');
    filterBtns.forEach(b => b.classList.toggle('active', b.dataset.filter === this.filter));

    const defs = `<defs>
      <marker id="arrow-pos" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="#2f8f68"/></marker>
      <marker id="arrow-neg" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="#d65a45"/></marker>
      <marker id="arrow-mix" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="#c98c2c"/></marker>
      <marker id="arrow-budget" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="#3c78b4"/></marker>
    </defs>`;

    const edges = LINKS.map(link => {
      const d = curvePath(link);
      const isBudget = link.to === 8;
      const isNeg = link.polarity === 'negative' || (link.polarity === 'positive' && false);
      const arrowClass = isBudget ? 'budget' : link.polarity === 'negative' ? 'neg' : link.polarity === 'mixed' || link.polarity === 'nonlinear' ? 'mix' : 'pos';
      const stroke = isBudget ? '#3c78b4' : link.polarity === 'negative' ? '#d65a45' : link.polarity === 'mixed' || link.polarity === 'nonlinear' ? '#c98c2c' : '#2f8f68';
      const impact = Math.abs(traceByLink.get(link.nr) || 0);
      const highlighted = this.highlightedLinks ? this.highlightedLinks.has(link.nr) : null;
      const selected = this.selectedLink === link.nr;
      const nodeConnected = this.selectedNode === null || link.from === this.selectedNode || link.to === this.selectedNode;
      const matched = this.matches(link);
      const opacity = highlighted !== null ? (highlighted ? 1 : 0.1) : selected ? 1 : (!matched || !nodeConnected ? 0.14 : 0.88);
      const delayed = !link.delay.startsWith('sofort');
      const width = highlighted ? 4.6 : selected ? 5 : clamp(1.8 + impact * 0.18, 1.8, 5);
      return `<g data-link="${link.nr}" class="net-edge" style="opacity:${opacity};cursor:pointer" role="button" tabindex="0" aria-label="${link.label}">
        <path d="${d}" fill="none" stroke="transparent" stroke-width="18"/>
        <path id="edge-${link.nr}" d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${delayed ? 'stroke-dasharray="8 5"' : ''} marker-end="url(#arrow-${arrowClass})" ${selected ? 'class="selected-stroke"' : ''}/>
        ${matched && (selected || link.nr % 2 === 1) ? `<circle r="${selected ? 4.5 : 3}" fill="${stroke}" opacity=".95"><animateMotion dur="${3.5 + (link.nr % 4)}s" repeatCount="indefinite" path="${d}"/></circle>` : ''}
      </g>`;
    }).join('');

    const nodes = Object.entries(NODE_POS).map(([key, pos]) => {
      const index = Number(key);
      const isAP = index === 8;
      const val = values[index];
      const tone = isAP ? 'mid' : toneForValue(index, val);
      const color = NODE_COLORS[index];
      const name = isAP ? 'Aktionspunkte' : VARIABLES[index].name;
      const shortLabel = isAP ? 'Haushaltsbudget' : VARIABLES[index].kind === 'direct' ? 'Direkt steuerbar' : 'Indirekt beeinflusst';
      const selected = this.selectedNode === index;
      const connected = this.selectedNode === null || selected || LINKS.some(l => this.matches(l) && ((l.from === this.selectedNode && l.to === index) || (l.to === this.selectedNode && l.from === index)));
      return `<g class="net-node" data-node="${index}" role="button" tabindex="0" style="cursor:pointer;opacity:${connected ? 1 : 0.32}" aria-label="${name}: ${Math.round(val)} Punkte">
        <rect x="${pos.x - 72}" y="${pos.y - 36}" width="144" height="72" rx="12" fill="${selected ? '#173f43' : '#fbf9f2'}" stroke="${selected ? color : color}" stroke-width="${selected ? 3.5 : 1.8}" filter="url(#none)"/>
        <rect x="${pos.x - 72}" y="${pos.y - 36}" width="7" height="72" rx="3" fill="${color}"/>
        <circle cx="${pos.x - 50}" cy="${pos.y - 15}" r="7" fill="${TONE_BG[tone]}" stroke="${color}" stroke-width="1.3"/>
        <text x="${pos.x - 38}" y="${pos.y - 11}" font-family="IBM Plex Sans, sans-serif" font-size="12.5" font-weight="700" fill="${selected ? '#fff' : '#1c3335'}">${name}</text>
        <text x="${pos.x - 56}" y="${pos.y + 14}" font-family="Fraunces, Georgia, serif" font-size="23" font-weight="600" fill="${selected ? '#f5c26b' : color}">${Math.round(val)}</text>
        <text x="${pos.x - 20}" y="${pos.y + 11}" font-family="IBM Plex Mono, monospace" font-size="8.5" fill="${selected ? '#c9dcda' : '#647573'}">${shortLabel}</text>
        <text x="${pos.x + 60}" y="${pos.y + 27}" text-anchor="end" font-family="IBM Plex Sans, sans-serif" font-size="9.5" fill="${selected ? '#d8e6e4' : '#536866'}">Klick für Details</text>
      </g>`;
    }).join('');

    this.svg.innerHTML = `${defs}<rect width="1000" height="650" fill="transparent"/>${edges}${nodes}`;
    this.renderInspector(values);
    this.renderDelayed(state);
  }

  renderInspector(values) {
    if (this.highlightedLinks && this.highlightedLinks.size) {
      const links = LINKS.filter(l => this.highlightedLinks.has(l.nr));
      this.inspector.innerHTML = `<div class="eyebrow">Hervorgehobene Wirkketten</div><h3>Verbindungen dieser Veränderung</h3>
        <p class="body-copy">Diese ${links.length} Wirkwege waren an der zuletzt analysierten Veränderung beteiligt.</p>
        <div class="link-chip-list all-links">${links.map(l => `<button class="link-chip" data-hl-link="${l.nr}"><span>${String(l.nr).padStart(2, '0')} · ${VARIABLES[l.from].short} → ${l.to === 8 ? 'AP' : VARIABLES[l.to].short}</span><b>${l.delay.startsWith('sofort') ? '' : '◷'}</b></button>`).join('')}</div>
        <div class="stacked-actions"><button class="btn secondary full" id="clear-hl-links" type="button">Hervorhebung lösen</button></div>`;
      this.inspector.querySelectorAll('[data-hl-link]').forEach(btn => btn.addEventListener('click', () => {
        this.selectedLink = Number(btn.dataset.hlLink);
        this.selectedNode = null;
        this.render(this.state);
      }));
      this.inspector.querySelector('#clear-hl-links')?.addEventListener('click', () => {
        this.highlightedLinks = null;
        this.render(this.state);
      });
      return;
    }
    if (this.selectedLink) {
      const link = LINKS.find(l => l.nr === this.selectedLink);
      const fromName = VARIABLES[link.from].name;
      const toName = link.to === 8 ? 'Aktionspunkte (Budget)' : VARIABLES[link.to].name;
      const cur = link.curve(values[link.from], values);
      this.inspector.innerHTML = `<div class="eyebrow">WIRKUNG ${String(link.nr).padStart(2, '0')} · ${link.polarity === 'budget' ? 'HAUSHALT' : 'RÜCKKOPPLUNG'}</div>
        <h3>${link.label}</h3>
        <div class="link-route"><span>${fromName}</span>${icon('arrow', 16)}<span>${toName}</span></div>
        <p class="body-copy">${link.short}</p>
        <div class="detail-callout">${icon('clock', 16)}<div><b>Zeitverhalten</b><span>${link.delay}</span></div></div>
        <div class="curve-box"><div class="curve-box-title">Wirkungsfunktion <span>Auslöser: aktueller Wert ${values[link.from]}</span></div>${curveChartSvg(link, values)}</div>
        <p class="muted-copy">Die Kurve zeigt die abhängige Änderung pro Einheit des Auslöser-Bereichs. In der Simulation verrechnen sich mehrere solcher Kurven nacheinander und mit einzelnen Zwischenspeichern.</p>
        <div class="stacked-actions">
          <button class="btn secondary full" data-locate="${link.from}">${icon('target', 16)} Im Land beim Auslöser hineinzoomen</button>
          ${link.from !== link.to && link.to < 8 ? `<button class="btn ghost full" data-open-var="${link.to}">Zielbereich „${toName}“ untersuchen</button>` : ''}
        </div>`;
      return;
    }
    if (this.selectedNode !== null) {
      const idx = this.selectedNode;
      const incoming = LINKS.filter(l => l.to === idx);
      const outgoing = LINKS.filter(l => l.from === idx && l.to !== idx);
      const isAP = idx === 8;
      const name = isAP ? 'Aktionspunkte' : VARIABLES[idx].name;
      this.inspector.innerHTML = `<div class="eyebrow">BEREICHS-PROFIL</div><h3>${name}</h3>
        <div class="inspector-value" style="color:${NODE_COLORS[idx]}">${Math.round(values[idx])}<small>aktueller Wert</small></div>
        <p class="body-copy">${isAP ? 'Die Aktionspunkte begrenzen, wie viele Veränderungen Sie pro Haushaltsjahr vornehmen können. Verbrauchte Punkte werden an die vier Hebel vergeben; nicht verbrauchte Restpunkte und Haushaltsbeiträge bestimmen das nächste Budget.' : VARIABLES[idx].description}</p>
        <h4 class="inspector-subhead">Eingehende Wirkungen (${incoming.length})</h4>
        <div class="link-chip-list">${incoming.map(l => `<button class="link-chip" data-pick-link="${l.nr}"><span>${l.from === idx ? 'Eigendynamik' : VARIABLES[l.from].name}</span><b>${l.polarity === 'negative' ? '−' : l.polarity === 'positive' ? '+' : '±'}</b></button>`).join('')}</div>
        ${outgoing.length ? `<h4 class="inspector-subhead">Ausgehende Wirkungen (${outgoing.length})</h4><div class="link-chip-list">${outgoing.map(l => `<button class="link-chip" data-pick-link="${l.nr}"><span>auf ${l.to === 8 ? 'Aktionspunkte' : VARIABLES[l.to].name}</span><b>${l.polarity === 'negative' ? '−' : l.polarity === 'positive' ? '+' : '±'}</b></button>`).join('')}</div>` : ''}
        ${!isAP ? `<div class="stacked-actions"><button class="btn secondary full" data-locate="${idx}">${icon('target', 16)} Im Land zeigen</button><button class="btn ghost full" data-open-var="${idx}">Bereichsdetails öffnen</button></div>` : ''}`;
      this.inspector.querySelectorAll('[data-pick-link]').forEach(btn => btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.selectedLink = Number(btn.dataset.pickLink);
        this.selectedNode = null;
        this.render(this.state);
      }));
      return;
    }
    this.inspector.innerHTML = `<div class="eyebrow">WIRKUNGSNETZ</div><h3>Keine Einzelentscheidung wirkt allein</h3>
      <p class="body-copy">Wählen Sie eine Kante für ihre Wirkungskurve oder einen Knoten für ein- und ausgehende Verbindungen. Gestrichelte Linien markieren Wirkungen mit Verzögerung über eine oder mehrere Runden.</p>
      <div class="network-legend-card">
        <div><i class="legend-line pos"></i><span>Fördernde / verstärkende Wirkung</span></div>
        <div><i class="legend-line neg"></i><span>Belastende / dämpfende Wirkung</span></div>
        <div><i class="legend-line mix"></i><span>Nichtlineare / wechselnde Wirkung</span></div>
        <div><i class="legend-line budget"></i><span>Beitrag zum nächsten AP-Haushalt</span></div>
      </div>
      <div class="detail-callout warm">${icon('info', 16)}<div><b>Warum trotz guter Einzelmaßnahmen Krisen entstehen</b><span>Mehr Produktion bringt kurzfristig Budget und Versorgung, erhöht aber überproportional Umweltbelastung. Die sinkt zeitverzögert in die Lebensqualität, die dann Politikvertrauen und Haushalt zurückreißt.</span></div></div>
      <h4 class="inspector-subhead">Alle Wirkbeziehungen</h4>
      <div class="link-chip-list all-links">${LINKS.map(l => `<button class="link-chip" data-all-link="${l.nr}"><span>${String(l.nr).padStart(2, '0')} · ${VARIABLES[l.from].short} → ${l.to === 8 ? 'AP' : VARIABLES[l.to].short}</span><b>${l.delay.startsWith('sofort') ? '' : '◷'}</b></button>`).join('')}</div>`;
    this.inspector.querySelectorAll('[data-all-link]').forEach(btn => btn.addEventListener('click', () => {
      this.selectedLink = Number(btn.dataset.allLink);
      this.render(this.state);
    }));
  }

  renderDelayed(state) {
    const delayed = state.delayedEffects || [];
    this.delayedList.innerHTML = delayed.length ? delayed.slice(0, 8).map(d => {
      const remaining = Math.max(1, d.dueRound - state.round + 1);
      return `<div class="delayed-pill"><span class="delay-clock">+${remaining} ${remaining === 1 ? 'Jahr' : 'Jahre'}</span><div><b>${d.label}</b><small>Ziel: ${VARIABLES[d.target].name} (${d.amount > 0 ? '+' : ''}${Math.round(d.amount)})</small></div></div>`;
    }).join('') : `<div class="delayed-empty">${icon('check', 15)} Keine ausstehenden Zeitverzögerungen – dennoch wirken die Strukturwerte weiter.</div>`;
  }
}
