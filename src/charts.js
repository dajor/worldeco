import { VARIABLES } from './simulation.js';

export const SERIES_COLORS = ['#2f8f68', '#d4832f', '#d65a45', '#3c78b4', '#b58a2e', '#8b6cb0', '#56747d', '#233f49'];

export function historyChartSvg(history, visible = [0, 1, 2, 3, 4, 5, 6, 7], width = 860, height = 360) {
  const padL = 44, padR = 20, padT = 22, padB = 36;
  const w = width - padL - padR, h = height - padT - padB;
  const maxRound = Math.max(12, ...history.map(h => h.round));
  const minV = -10, maxV = 50;
  const sx = r => padL + (r / maxRound) * w;
  const sy = v => padT + (1 - (Math.max(minV, Math.min(maxV, v)) - minV) / (maxV - minV)) * h;
  let grid = '';
  for (let v = -10; v <= 50; v += 10) {
    const y = sy(v);
    grid += `<line x1="${padL}" x2="${padL + w}" y1="${y}" y2="${y}" stroke="${v === 0 ? '#778784' : '#dce2df'}" stroke-width="${v === 0 ? 1.4 : 1}" ${v === 0 ? 'stroke-dasharray="5 4"' : ''}/><text x="${padL - 9}" y="${y + 4}" text-anchor="end" font-size="10.5" font-family="IBM Plex Mono, monospace" fill="#657571">${v}</text>`;
  }
  for (let r = 0; r <= maxRound; r++) {
    const x = sx(r);
    grid += `<line x1="${x}" x2="${x}" y1="${padT}" y2="${padT + h}" stroke="#edf0ed" stroke-width="1"/><text x="${x}" y="${height - 12}" text-anchor="middle" font-size="10.5" font-family="IBM Plex Mono, monospace" fill="${r <= history[history.length - 1].round ? '#2c4445' : '#a2adab'}">${r}</text>`;
  }
  const lines = VARIABLES.map((v, i) => {
    if (!visible.includes(i)) return '';
    const pts = history.map(h => `${sx(h.round).toFixed(1)},${sy(h.values[i]).toFixed(1)}`).join(' ');
    const last = history[history.length - 1];
    return `<polyline points="${pts}" fill="none" stroke="${SERIES_COLORS[i]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${sx(last.round)}" cy="${sy(last.values[i])}" r="4" fill="${SERIES_COLORS[i]}" stroke="#fff" stroke-width="1.5"/>`;
  }).join('');
  return `<svg class="history-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Entwicklung aller acht Lebensbereiche über die Runden">${grid}${lines}</svg>`;
}

export function sparklineSvg(values, color = '#2f8f68', width = 120, height = 36) {
  if (!values.length) return '';
  const min = Math.min(...values) - 1, max = Math.max(...values) + 1;
  const sx = i => values.length === 1 ? width / 2 : (i / (values.length - 1)) * (width - 8) + 4;
  const sy = v => 4 + (1 - (v - min) / (max - min || 1)) * (height - 8);
  const pts = values.map((v, i) => `${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');
  return `<svg class="sparkline" viewBox="0 0 ${width} ${height}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${sx(values.length - 1)}" cy="${sy(values[values.length - 1])}" r="3" fill="${color}"/></svg>`;
}

export function radarChartSvg(values, size = 250) {
  const cx = size / 2, cy = size / 2 + 4, r = size * 0.34;
  const order = [1, 2, 5, 7, 3, 0, 4, 6];
  const pt = (idx, ratio) => {
    const a = -Math.PI / 2 + (idx / 8) * Math.PI * 2;
    return { x: cx + Math.cos(a) * r * ratio, y: cy + Math.sin(a) * r * ratio };
  };
  let rings = '';
  for (const f of [0.25, 0.5, 0.75, 1]) {
    const pts = order.map((_, i) => { const p = pt(i, f); return `${p.x},${p.y}`; }).join(' ');
    rings += `<polygon points="${pts}" fill="none" stroke="#d8dfdb" stroke-width="1"/>`;
  }
  let spokes = '', labels = '';
  order.forEach((vIdx, i) => {
    const p = pt(i, 1), lp = pt(i, 1.24);
    spokes += `<line x1="${cx}" y1="${cy}" x2="${p.x}" y2="${p.y}" stroke="#dfe5e2"/>`;
    labels += `<text x="${lp.x}" y="${lp.y + 3}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#445957" font-family="IBM Plex Sans">${VARIABLES[vIdx].short}</text>`;
  });
  const shape = values.map((v, i) => {
    const idx = VARIABLES.findIndex(vr => vr.id === v);
    return idx;
  });
  const poly = order.map((vIdx, i) => {
    const varDef = VARIABLES[vIdx];
    const ratio = Math.max(0.06, Math.min(1, (values[vIdx] - varDef.min) / (varDef.max - varDef.min)));
    const p = pt(i, ratio);
    return `${p.x},${p.y}`;
  }).join(' ');
  return `<svg class="radar-chart" viewBox="0 0 ${size} ${size}" role="img" aria-label="Netzdiagramm der acht Bereiche">${rings}${spokes}<polygon points="${poly}" fill="rgba(47,143,104,.28)" stroke="#2f8f68" stroke-width="2.5"/>${labels}</svg>`;
}
