export const VISUAL_STYLES = ['modell', 'atmosphere', 'winter'];

export const VISUAL_STYLE_LABELS = {
  modell: { short: 'Modell', name: 'Klares Modell', desc: 'Klare Architektur mit Bodenstruktur, Kontakt-AO und weichen Schatten' },
  atmosphere: { short: 'Atmos', name: 'Atmosphäre', desc: 'Weiches Sonnenlicht, Wasser-Spiegelung, Asphaltglanz, Lichtstrahlen & Filmlook' },
  winter: { short: 'Winter', name: 'Winter', desc: 'Schnee mit blauen Schatten & Sonnenrandlicht, Reifenspuren, Rad-Schnee und Schneefall' }
};

export function nextVisualStyle(current) {
  const idx = VISUAL_STYLES.indexOf(current);
  return VISUAL_STYLES[(idx + 1 + VISUAL_STYLES.length) % VISUAL_STYLES.length];
}

export function getSunSettings(lightMode) {
  if (lightMode === 'sunset') {
    return { azimuth: -0.62, shadowLength: 1.55, shadowAlpha: 0.16, rimColor: 'rgba(255,210,135,0.42)', tint: 'warm' };
  }
  if (lightMode === 'night') {
    return { azimuth: 2.2, shadowLength: 0.32, shadowAlpha: 0.09, rimColor: 'rgba(150,195,240,0.14)', tint: 'cool' };
  }
  return { azimuth: -0.78, shadowLength: 0.78, shadowAlpha: 0.13, rimColor: 'rgba(255,244,210,0.24)', tint: 'day' };
}

export function convexHull(points) {
  const pts = [...points].sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  if (pts.length <= 2) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

export function computeBuildingShadowPoly(b, groundZ, sun) {
  const dx = Math.cos(sun.azimuth) * b.h * sun.shadowLength;
  const dy = Math.sin(sun.azimuth) * b.h * sun.shadowLength;
  const base = [
    [b.x - 2, b.y - 2], [b.x + b.w + 2, b.y - 2], [b.x + b.w + 2, b.y + b.d + 2], [b.x - 2, b.y + b.d + 2]
  ].map(([x, y]) => [x, y]);
  const shifted = base.map(([x, y]) => [x + dx, y + dy]);
  return { base: base.map(([x, y]) => ({ x, y, z: groundZ })), hull: convexHull([...base, ...shifted]).map(([x, y]) => ({ x, y, z: groundZ })) };
}

export function snowFlakeAt(index, time, width, height) {
  const seedA = ((index * 2654435761) >>> 0) % 10000 / 10000;
  const seedB = ((index * 40503 + 7919) % 9973) / 9973;
  const speed = 26 + seedB * 34;
  const drift = 10 + seedA * 18;
  const x = ((seedA * width + time * drift + Math.sin(time * 0.7 + index) * 14) % (width + 24)) - 12;
  const y = ((seedB * height + time * speed) % (height + 24)) - 12;
  return { x, y, r: 1.1 + seedA * 1.6, alpha: 0.42 + seedB * 0.45 };
}
