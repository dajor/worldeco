import { VARIABLES, toneForValue, clamp } from './simulation.js';

const ARCH = {
  roof: '#f4f5f7', roofWarm: '#f3f0ea', wallL: '#b7bcc8', wallR: '#d3d7e0', edge: 'rgba(65,75,90,.24)',
  slab: '#e5e7ec', slabSide: '#b5bac6', ground: '#e6e8ed', plaza: '#ececf0',
  lavender: '#aab2d4', lavenderTop: '#c2c8e4', lavenderDark: '#7c88ba',
  belt: '#5e636c', beltTop: '#9da3ad', steel: '#68707b',
  wood: '#ccb38a', woodDark: '#a98d63', tile: '#e3e7ea', lab: '#d5e1e5', terracotta: '#d9c0ab',
  navy: '#313a49', navy2: '#475165', yellow: '#f0c84a', glow: '#ffe783'
};

const POSTERS = ['#b84f43', '#3f7f69', '#3d6d93', '#d5a94f', '#765e93', '#e9e5da'];

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function rgbParts(col) {
  if (typeof col !== 'string') return [220, 220, 220];
  if (col.startsWith('rgb')) {
    const m = col.match(/-?\d+(\.\d+)?/g) || ['220', '220', '220'];
    return [Number(m[0]), Number(m[1]), Number(m[2])];
  }
  const h = col.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a, b, t) {
  const ca = rgbParts(a), cb = rgbParts(b), k = clamp(t, 0, 1);
  return `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * k)},${Math.round(ca[1] + (cb[1] - ca[1]) * k)},${Math.round(ca[2] + (cb[2] - ca[2]) * k)})`;
}

function shade(col, f) {
  const [r, g, b] = rgbParts(col);
  return `rgb(${clamp(Math.round(r * f), 0, 255)},${clamp(Math.round(g * f), 0, 255)},${clamp(Math.round(b * f), 0, 255)})`;
}

function pathPoints(points) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, len, start: total });
    total += len;
  }
  return { points, segs, total };
}

function samplePath(path, distance) {
  const d = Math.max(0, Math.min(path.total, distance));
  let seg = path.segs[path.segs.length - 1];
  for (const s of path.segs) if (d <= s.start + s.len) { seg = s; break; }
  const t = seg.len ? (d - seg.start) / seg.len : 0;
  return {
    x: seg.a[0] + (seg.b[0] - seg.a[0]) * t,
    y: seg.a[1] + (seg.b[1] - seg.a[1]) * t,
    dx: (seg.b[0] - seg.a[0]) / (seg.len || 1),
    dy: (seg.b[1] - seg.a[1]) / (seg.len || 1)
  };
}

function drawPawn(ctx, w, x, y, options = {}) {
  const z = options.z ?? 6.2;
  const s = options.scale ?? 1;
  const phase = options.phase || 0;
  const moving = options.moving !== false;
  const bob = moving ? Math.abs(Math.sin(w.time * 7.5 + phase)) * 0.45 * s : 0;
  const base = w.p(x, y, z);
  const night = w.lightMode === 'night';
  const darkPalette = [ARCH.navy, ARCH.navy2, '#29313f', '#596376', '#3f4c5c'];
  let bodyColor = options.color || darkPalette[Math.floor(hash(phase * 13.7 + x * 0.3) * darkPalette.length)];
  if (options.vest) bodyColor = '#d8b044';
  if (night) bodyColor = shade(bodyColor, 0.68);

  ctx.fillStyle = 'rgba(35,42,55,.16)';
  ctx.beginPath(); ctx.ellipse(base.x, base.y + 0.4, 2.1 * s, 1.05 * s, 0, 0, 6.28); ctx.fill();
  if (w.cam.zoom < 0.36) {
    ctx.fillStyle = bodyColor;
    ctx.beginPath(); ctx.arc(base.x, base.y - 3.2 * s, 1.65 * s, 0, 6.28); ctx.fill();
    return;
  }
  const p0 = w.p(x, y, z + bob);
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(p0.x - 1.75 * s, p0.y);
  ctx.quadraticCurveTo(p0.x - 1.2 * s, p0.y - 3.5 * s, p0.x - 0.85 * s, p0.y - 4.7 * s);
  ctx.lineTo(p0.x + 0.85 * s, p0.y - 4.7 * s);
  ctx.quadraticCurveTo(p0.x + 1.2 * s, p0.y - 3.5 * s, p0.x + 1.75 * s, p0.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(bodyColor, 1.18);
  ctx.beginPath(); ctx.arc(p0.x, p0.y - 6.1 * s, 1.32 * s, 0, 6.28); ctx.fill();
  if (options.vest && w.cam.zoom > 1.4) {
    ctx.fillStyle = '#f4e59a';
    ctx.fillRect(p0.x - 1.1 * s, p0.y - 3.6 * s, 2.2 * s, 0.7 * s);
  }
}

function drawSerpentine(ctx, w, x, y, laneW, rows, rowGap, options = {}) {
  const points = [];
  for (let r = 0; r < rows; r++) {
    const yy = y + r * rowGap;
    if (r % 2 === 0) { points.push([x, yy], [x + laneW, yy]); }
    else { points.push([x + laneW, yy], [x, yy]); }
    if (r < rows - 1) points.push(r % 2 === 0 ? [x + laneW, yy + rowGap] : [x, yy + rowGap]);
  }
  const path = pathPoints(points);

  for (let r = 0; r < rows; r++) {
    const yy = y + r * rowGap;
    const a = w.p(x, yy, 9.5), b = w.p(x + laneW, yy, 9.5);
    w.line(ctx, [a, b], '#5f6773', 0.75);
    if (w.cam.zoom > 0.65) {
      for (let px = x; px <= x + laneW + 0.1; px += 8) {
        w.line(ctx, [w.p(px, yy, 6.1), w.p(px, yy, 9.8)], '#4d5561', 0.7);
        const cap = w.p(px, yy, 9.9);
        ctx.fillStyle = '#cfd4dc'; ctx.beginPath(); ctx.arc(cap.x, cap.y, 0.85, 0, 6.28); ctx.fill();
      }
    }
  }

  const density = clamp(options.density ?? 0.75, 0, 1);
  const spacing = (options.spacing || 4.2) * 1.12;
  const pawnScale = (options.scale || 0.9) * 0.72;
  const maxPeople = Math.floor(path.total / spacing * density);
  const step = w.cam.zoom < 0.42 ? 2 : 1;
  const advance = options.staticQueue ? Math.sin(w.time * 0.4 + x) * 0.5 : (w.time * (options.speed || 0.9)) % spacing;
  for (let i = 0; i < maxPeople; i += step) {
    const d = ((i * spacing + advance) % path.total + path.total) % path.total;
    const p = samplePath(path, d);
    drawPawn(ctx, w, p.x + Math.sin(i * 7.3) * 0.4, p.y + Math.cos(i * 5.1) * 0.3, {
      z: options.z || 6.2, scale: pawnScale, phase: i * 1.7 + x, moving: w.cam.zoom > 0.5
    });
  }
  return path;
}

function drawSeatingGrid(ctx, w, x, y, cols, rows, options = {}) {
  const sx = options.sx || 5.2, sy = options.sy || 5.2, z = options.z || 6.2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const xx = x + c * sx + (Math.floor(c / 5) * 4);
      const yy = y + r * sy;
      const occupied = hash(xx * 3.1 + yy * 7.7) < (options.occupancy ?? 0.28);
      w.box(ctx, xx, yy, z, 3.2, 3.2, 1.8, occupied ? '#8d97a8' : '#c5cbd5', '#7b8493', '#a5adba', null);
      w.box(ctx, xx, yy, z + 1.8, 0.9, 3.2, 2.6, '#b8c0cc', '#87909e', '#a0a8b5', null);
      if (occupied && w.cam.zoom > 0.55) {
        drawPawn(ctx, w, xx + 1.7, yy + 2, { z: z + 1.4, scale: 0.78, moving: false });
      }
    }
  }
}

function chair(ctx, w, x, y, z, color = '#b6bdc9') {
  w.box(ctx, x, y, z, 2.6, 2.6, 1.8, color, shade(color, 0.72), shade(color, 0.88), null);
  w.box(ctx, x, y, z + 1.8, 0.7, 2.6, 2.5, shade(color, 1.05), shade(color, 0.75), shade(color, 0.92), null);
}

function table(ctx, w, x, y, z, width = 7, depth = 4.5, top = '#f2efe8') {
  w.box(ctx, x + width * 0.3, y + depth * 0.3, z, width * 0.4, depth * 0.4, 3, '#9ca4b0', '#7e8794', '#8d96a3', null);
  w.box(ctx, x, y, z + 3, width, depth, 0.9, top, shade(top, 0.78), shade(top, 0.9), 'rgba(50,60,70,.2)');
}

function bed(ctx, w, x, y, z, blanket = '#8fa9c8') {
  w.box(ctx, x, y, z, 8.5, 4.2, 2.1, '#f6f6f7', '#bfc5ce', '#dde1e7', null);
  w.box(ctx, x + 0.6, y + 0.5, z + 2.1, 2.1, 3.2, 0.8, '#ffffff', '#d6dbe2', '#eef0f3', null);
  w.box(ctx, x + 3, y + 0.25, z + 2.1, 5.2, 3.7, 0.65, blanket, shade(blanket, 0.82), shade(blanket, 0.92), null);
}

function shelf(ctx, w, x, y, z, width = 2.6, depth = 11, height = 6.5, seed = 1) {
  w.box(ctx, x, y, z, width, depth, height, '#d9dde3', '#a7aeba', '#c6ccd5', null);
  for (let level = 1; level <= 3; level++) {
    const zz = z + level * (height / 4);
    for (let k = 0; k < 3; k++) {
      const yy = y + 1 + k * ((depth - 2) / 3);
      const col = ['#c76750', '#5b89a5', '#d3ab4f', '#6c9b7e', '#8e79a8'][Math.floor(hash(seed + level * 7 + k) * 5)];
      w.box(ctx, x - 0.25, yy, zz, width + 0.5, (depth - 3) / 3.2, 0.85, col, shade(col, 0.8), shade(col, 0.9), null);
    }
  }
}

function conveyor(ctx, w, x, y, z, length, alongX = true, speed = 6, accent = '#c9844a') {
  if (alongX) {
    w.box(ctx, x, y, z, length, 4.2, 2.2, ARCH.belt, '#474d56', '#676e79', null);
    w.box(ctx, x, y + 0.8, z + 2.2, length, 2.6, 0.4, ARCH.beltTop, '#8b919b', '#aeb4bd', null);
    for (let i = 0; i < Math.floor(length / 9); i++) {
      const d = ((i * 9 + w.time * speed) % length);
      w.box(ctx, x + d, y + 0.9, z + 2.6, 3.2, 2.4, 2.4, i % 2 ? accent : '#e4d4b5', '#8f6f4e', '#b2956e', null);
    }
  } else {
    w.box(ctx, x, y, z, 4.2, length, 2.2, ARCH.belt, '#474d56', '#676e79', null);
    w.box(ctx, x + 0.8, y, z + 2.2, 2.6, length, 0.4, ARCH.beltTop, '#8b919b', '#aeb4bd', null);
    for (let i = 0; i < Math.floor(length / 9); i++) {
      const d = ((i * 9 + w.time * speed) % length);
      w.box(ctx, x + 0.9, y + d, z + 2.6, 2.4, 3.2, 2.4, i % 2 ? accent : '#d8e0e8', '#8f7a58', '#b5a27c', null);
    }
  }
}

function machinePress(ctx, w, x, y, z, seed = 0) {
  w.box(ctx, x, y, z, 9, 8, 6.5, '#b9c2cd', '#7e8997', '#9ea8b5', 'rgba(40,50,60,.25)');
  w.box(ctx, x + 2, y + 1.5, z + 6.5, 5, 5, 2.2, '#e0b64b', '#b58d30', '#cfa640');
  const lift = 1.5 + (Math.sin(w.time * 4.5 + seed) * 0.5 + 0.5) * 4;
  w.cylinder(ctx, x + 4.5, y + 4, z + 2, 1.5, lift + 3, '#eef1f4');
  w.box(ctx, x + 2.5, y + 1.2, z + 4.4, 4, 0.5, 1.2, '#3e4b56', '#3e4b56', '#3e4b56', null);
}

function robotArm(ctx, w, x, y, z, seed = 0) {
  w.cylinder(ctx, x, y, z, 2.4, 2.5, '#d4a23c');
  const a = Math.sin(w.time * 1.7 + seed) * 0.8;
  const base = w.p(x, y, z + 2.5);
  const elbow = w.p(x + Math.cos(a) * 4, y + Math.sin(a) * 4, z + 9);
  const tip = w.p(x + Math.cos(a + 0.7) * 8, y + Math.sin(a + 0.7) * 8, z + 5);
  w.line(ctx, [base, elbow], '#e0aa37', 2.6);
  w.line(ctx, [elbow, tip], '#d19128', 2.2);
  ctx.fillStyle = '#5d6672'; ctx.beginPath(); ctx.arc(elbow.x, elbow.y, 1.6, 0, 6.28); ctx.fill();
}

function deskWithMonitor(ctx, w, x, y, z) {
  table(ctx, w, x, y, z, 6.5, 3.8, '#f4f3ef');
  w.box(ctx, x + 2.4, y + 1.4, z + 3.9, 2.2, 0.5, 1.8, '#425768', '#2d3d49', '#384c59', null);
  chair(ctx, w, x + 2.2, y + 4.4, z, '#9ba6b4');
}

function plantPot(ctx, w, x, y, z) {
  w.cylinder(ctx, x, y, z, 1.5, 2.2, '#b8a38a');
  ctx.fillStyle = '#6e987a';
  const top = w.p(x, y, z + 4);
  ctx.beginPath(); ctx.arc(top.x, top.y, 2.4, 0, 6.28); ctx.fill();
  ctx.fillStyle = '#92b69b';
  ctx.beginPath(); ctx.arc(top.x - 0.6, top.y - 0.8, 1.4, 0, 6.28); ctx.fill();
}

function posterRow(ctx, w, x, y, z, width, count = 3, seed = 1) {
  const step = width / count;
  for (let i = 0; i < count; i++) {
    const px = x + 3 + i * step, pw = Math.min(18, step - 5);
    if (pw < 4) continue;
    const col = POSTERS[(i + seed) % POSTERS.length];
    const a = w.p(px, y, z), b = w.p(px + pw, y, z), c = w.p(px + pw, y, z + 7.5), d = w.p(px, y, z + 7.5);
    w.poly(ctx, [a, b, c, d], col, 'rgba(40,48,58,.35)', 0.5);
    w.poly(ctx, [w.p(px + 1.5, y - 0.05, z + 1.5), w.p(px + pw * 0.55, y - 0.05, z + 1.5), w.p(px + pw * 0.55, y - 0.05, z + 5.5), w.p(px + 1.5, y - 0.05, z + 5.5)], 'rgba(250,249,244,.8)');
    w.line(ctx, [w.p(px + pw * 0.62, y - 0.05, z + 2.5), w.p(px + pw - 1.2, y - 0.05, z + 2.5)], '#f7f5ee', 0.8);
    w.line(ctx, [w.p(px + pw * 0.62, y - 0.05, z + 4.5), w.p(px + pw - 1.2, y - 0.05, z + 4.5)], '#f7f5ee', 0.8);
  }
}

function floorColorFor(b) {
  if (['factory', 'warehouse', 'powerplant', 'recycling', 'containerstack'].includes(b.type)) return ARCH.tile;
  if (['hospital', 'familycenter'].includes(b.type)) return '#e8edef';
  if (['school', 'university', 'library'].includes(b.type)) return ARCH.wood;
  if (['market', 'museum', 'harboroffice', 'terminal'].includes(b.type)) return '#d8c29d';
  if (['parliament', 'ministry', 'dome'].includes(b.type)) return '#e6e1d6';
  return b.seed % 2 ? '#d9c8ae' : '#e5ddd1';
}

function buildInteriorItems(ctx, w, b, roomH) {
  const z = 6.3;
  const items = [];
  const add = (x, y, fn, bias = 0) => items.push({ depth: x + y + bias, fn });
  const areaW = b.w - 12, areaD = b.d - 12;
  const t = b.type;
  const seed = b.seed || 1;

  if (['residential', 'townhouse', 'familycenter'].includes(t)) {
    const mx = b.x + b.w * 0.5, my = b.y + b.d * 0.5;
    w.box(ctx, mx - 0.7, b.y + 3, z, 1.4, Math.max(4, areaD * 0.45), roomH * 0.42, '#f1f1f3', '#c6cad2', '#dfe2e7', null);
    w.box(ctx, b.x + 3, my - 0.7, z, Math.max(4, areaW * 0.44), 1.4, roomH * 0.38, '#f1f1f3', '#c6cad2', '#dfe2e7', null);
    const rooms = [[b.x + 6, b.y + 6], [mx + 4, b.y + 6], [b.x + 6, my + 4], [mx + 4, my + 4]];
    rooms.forEach(([rx, ry], i) => {
      add(rx + 1, ry + 1, () => bed(ctx, w, rx, ry, z, ['#8eaac7', '#c78c7a', '#88a88f', '#b0a2c4'][i]));
      add(rx + 12, ry + 3, () => table(ctx, w, rx + 11, ry + 4, z, 5, 4, '#f5f2eb'));
      add(rx + 11, ry + 9, () => chair(ctx, w, rx + 11, ry + 9, z));
      add(rx + 16, ry + 9, () => chair(ctx, w, rx + 17, ry + 9, z));
      add(rx + 2, ry + 13, () => plantPot(ctx, w, rx + 3, ry + 13, z));
    });
    for (let i = 0; i < 8; i++) {
      const px = b.x + 9 + ((i * 13 + w.time * (i % 2 ? 1.4 : -1.1)) % Math.max(12, areaW - 6) + Math.max(12, areaW - 6)) % Math.max(12, areaW - 6);
      const py = b.y + 9 + (i % 4) * (areaD / 4);
      add(px, py, () => drawPawn(ctx, w, px, py, { z, scale: 0.9, phase: seed + i }), 3);
    }
    return items;
  }

  if (t === 'hospital') {
    const cols = Math.max(2, Math.min(5, Math.floor(areaW / 13)));
    const rows = Math.max(2, Math.min(4, Math.floor(areaD / 12)));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = b.x + 7 + c * ((areaW - 4) / cols), by = b.y + 7 + r * ((areaD - 4) / rows);
        add(bx, by, () => {
          bed(ctx, w, bx, by, z, r % 2 ? '#83aeb2' : '#8fa7c8');
          w.line(ctx, [w.p(bx + 10, by, z), w.p(bx + 10, by, z + 7)], '#8a96a2', 0.7);
          ctx.fillStyle = '#d6e8ee'; ctx.fillRect(w.p(bx + 10, by, z + 6).x - 1, w.p(bx + 10, by, z + 6).y - 1, 2, 2.5);
        });
      }
    }
    add(b.x + b.w * 0.55, b.y + b.d * 0.5, () => {
      w.box(ctx, b.x + b.w * 0.5 - 7, b.y + b.d * 0.5 - 2, z, 14, 4, 4, '#ffffff', '#b7c4cc', '#d5e0e5');
    });
    for (let i = 0; i < 12; i++) {
      const px = b.x + 8 + hash(seed + i * 3) * Math.max(8, areaW - 6), py = b.y + 8 + ((hash(seed + i * 9) + w.time * 0.03 * (i % 2 ? 1 : -1)) % 1 + 1) % 1 * Math.max(8, areaD - 8);
      add(px, py, () => drawPawn(ctx, w, px, py, { z, scale: 0.88, phase: seed + i, vest: i % 3 === 0 }), 4);
    }
    return items;
  }

  if (['school', 'university', 'library'].includes(t)) {
    const isLibrary = t === 'library';
    for (let i = 0; i < 4; i++) {
      const sy = b.y + 7 + i * Math.max(5, (areaD - 10) / 4);
      add(b.x + 4, sy, () => shelf(ctx, w, b.x + 4, sy, z, 2.8, Math.min(10, areaD / 4), isLibrary ? 7.5 : 5.5, seed + i), -2);
    }
    if (isLibrary) {
      for (let i = 1; i < 5; i++) {
        const sx = b.x + 14 + i * Math.max(7, (areaW - 28) / 5);
        add(sx, b.y + 9, () => shelf(ctx, w, sx, b.y + 8, z, 2.5, Math.max(8, areaD * 0.65), 7.5, seed + i * 5));
      }
    } else {
      const cols = Math.max(2, Math.min(6, Math.floor((areaW - 10) / 11)));
      const rows = Math.max(2, Math.min(4, Math.floor(areaD / 10)));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const dx = b.x + 11 + c * ((areaW - 14) / cols), dy = b.y + 8 + r * ((areaD - 8) / rows);
          add(dx, dy, () => deskWithMonitor(ctx, w, dx, dy, z));
        }
      }
    }
    for (let i = 0; i < 16; i++) {
      const px = b.x + 8 + hash(seed * 2 + i) * Math.max(8, areaW - 4), py = b.y + 8 + hash(seed * 5 + i * 7) * Math.max(8, areaD - 4);
      add(px, py, () => drawPawn(ctx, w, px, py, { z, scale: 0.88, phase: i * 2.1 }), 5);
    }
    return items;
  }

  if (['factory', 'powerplant', 'recycling', 'warehouse'].includes(t)) {
    const lanes = Math.max(2, Math.min(4, Math.floor(areaD / 13)));
    for (let l = 0; l < lanes; l++) {
      const yy = b.y + 8 + l * ((areaD - 6) / lanes);
      add(b.x + 6, yy, () => conveyor(ctx, w, b.x + 7, yy, z, Math.max(14, areaW - 18), true, 5 + l, l % 2 ? '#c87c4c' : '#79a28f'), -1);
      const mx = b.x + areaW * 0.45, my = yy + 6.5;
      if (my < b.y + b.d - 8) add(mx, my, () => l % 2 ? robotArm(ctx, w, mx, my, z, seed + l) : machinePress(ctx, w, mx - 4, my - 3, z, seed + l), 2);
    }
    for (let i = 0; i < 3; i++) {
      const sy = b.y + 6 + i * Math.max(7, (areaD - 10) / 3);
      add(b.x + b.w - 8, sy, () => shelf(ctx, w, b.x + b.w - 8, sy, z, 3, Math.min(9, areaD / 4), 7, seed + i), 2);
    }
    w.line(ctx, [w.p(b.x + 4, b.y + b.d - 7, z + 0.1), w.p(b.x + b.w - 5, b.y + b.d - 7, z + 0.1)], '#e5be43', 1);
    for (let i = 0; i < 12; i++) {
      const px = b.x + 8 + ((hash(seed + i * 4) * areaW + w.time * (i % 2 ? 2.2 : -1.7)) % areaW + areaW) % areaW;
      const py = b.y + 8 + (i % lanes) * ((areaD - 6) / lanes) + 4;
      add(px, py, () => drawPawn(ctx, w, px, py, { z, scale: 0.9, phase: i * 3.3, vest: true }), 5);
    }
    return items;
  }

  if (['market', 'harboroffice', 'barn'].includes(t)) {
    for (let i = 0; i < Math.max(3, Math.floor(areaW / 14)); i++) {
      const sx = b.x + 6 + i * 13;
      add(sx, b.y + 6, () => shelf(ctx, w, sx, b.y + 6, z, 3, Math.max(8, areaD * 0.45), 6, seed + i), -1);
      add(sx + 4, b.y + areaD * 0.6, () => {
        table(ctx, w, sx + 3, b.y + areaD * 0.58, z, 6, 5, i % 2 ? '#f4efe4' : '#d4a265');
        chair(ctx, w, sx + 3, b.y + areaD * 0.58 + 6, z);
        chair(ctx, w, sx + 9, b.y + areaD * 0.58 + 2, z);
      });
    }
    for (let i = 0; i < 14; i++) {
      const px = b.x + 7 + ((hash(seed + i * 8) * areaW + Math.sin(w.time * 0.6 + i) * 4) % areaW + areaW) % areaW, py = b.y + 7 + hash(seed + i * 11) * Math.max(6, areaD - 8);
      add(px, py, () => drawPawn(ctx, w, px, py, { z, scale: 0.9, phase: i }), 4);
    }
    return items;
  }

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < Math.max(2, Math.min(5, Math.floor(areaW / 13))); c++) {
      const dx = b.x + 7 + c * ((areaW - 8) / Math.max(2, Math.min(5, Math.floor(areaW / 13)))), dy = b.y + 7 + r * (areaD / 3);
      add(dx, dy, () => deskWithMonitor(ctx, w, dx, dy, z));
    }
  }
  add(b.x + b.w * 0.5, b.y + b.d - 7, () => {
    plantPot(ctx, w, b.x + 7, b.y + b.d - 7, z);
    plantPot(ctx, w, b.x + b.w - 8, b.y + b.d - 7, z);
  });
  for (let i = 0; i < 10; i++) {
    const px = b.x + 8 + ((hash(seed + i) * areaW + w.time * (i % 2 ? 1.5 : -1.2)) % areaW + areaW) % areaW, py = b.y + 8 + hash(seed + i * 6) * Math.max(6, areaD - 8);
    add(px, py, () => drawPawn(ctx, w, px, py, { z, scale: 0.88, phase: i }), 3);
  }
  return items;
}

function smooth01(t) {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
}

function buildParliamentItems(ctx, w, b, roomH) {
  const z = 6.3, items = [];
  const cx = b.x + b.w * 0.52, cy = b.y + b.d * 0.6;
  w.cylinder(ctx, cx, cy, z, 6, 3.2, '#c8b28a');
  w.box(ctx, cx - 2, cy - 1.5, z + 3.2, 4, 3, 3.5, '#8c6d48', '#6d5338', '#795e40');
  for (let row = 0; row < 4; row++) {
    const radius = 17 + row * 8;
    for (let k = -5; k <= 5; k++) {
      if (Math.abs(k) < 1 && row < 2) continue;
      const ang = Math.PI * (0.14 + (k + 5) / 10 * 0.72);
      const x = cx + Math.cos(ang) * radius * 1.25;
      const y = cy - Math.sin(ang) * radius * 0.62;
      if (x < b.x + 6 || x > b.x + b.w - 8 || y < b.y + 6 || y > b.y + b.d - 8) continue;
      items.push({ depth: x + y, fn: () => {
        w.box(ctx, x - 2.2, y - 1.5, z, 4.4, 2.6, 2.4, '#b9935b', '#8d6d43', '#a47f50', null);
        drawPawn(ctx, w, x, y + 2.5, { z: z + 1, scale: 0.78, moving: false, color: k % 3 === 0 ? '#8e4f4b' : '#3d4d66' });
      } });
    }
  }
  for (let i = 0; i < 14; i++) {
    const px = b.x + 12 + hash(b.seed + i) * (b.w - 24), py = b.y + 10 + hash(b.seed + i * 4) * (b.d - 20);
    items.push({ depth: px + py + 5, fn: () => drawPawn(ctx, w, px, py, { z, scale: 0.9, phase: i, moving: true }) });
  }
  return items;
}

function buildHangarItems(ctx, w, b, roomH) {
  const z = 6.3, items = [];
  const cx = b.x + b.w * 0.48, cy = b.y + b.d * 0.46;
  items.push({ depth: cx + cy, fn: () => {
    const pts = [w.p(cx - 26, cy - 3, z + 3), w.p(cx + 22, cy - 2.5, z + 3), w.p(cx + 26, cy, z + 3), w.p(cx + 22, cy + 2.5, z + 3), w.p(cx - 26, cy + 3, z + 3)];
    w.poly(ctx, pts, '#f4f5f7', '#8c96a2', 0.8);
    w.poly(ctx, [w.p(cx - 3, cy - 1, z + 4), w.p(cx - 16, cy - 24, z + 4), w.p(cx - 22, cy - 23, z + 4), w.p(cx - 12, cy, z + 4), w.p(cx - 22, cy + 23, z + 4), w.p(cx - 16, cy + 24, z + 4), w.p(cx - 3, cy + 1, z + 4)], '#e4e8ee', '#8c96a2', 0.8);
    w.poly(ctx, [w.p(cx - 19, cy, z + 3), w.p(cx - 25, cy - 10, z + 12), w.p(cx - 22, cy, z + 4)], '#c85243');
  } });
  for (let i = 0; i < 4; i++) {
    const sx = b.x + 7 + i * 17, sy = b.y + b.d - 12;
    items.push({ depth: sx + sy + 4, fn: () => { shelf(ctx, w, sx, sy, z, 3, 10, 6, i + 9); table(ctx, w, sx + 5, sy + 2, z, 7, 4, '#e8e6df'); } });
  }
  for (let i = 0; i < 10; i++) {
    const px = cx - 22 + hash(i * 5.1) * 48, py = cy - 20 + hash(i * 9.3) * 40;
    items.push({ depth: px + py + 6, fn: () => drawPawn(ctx, w, px, py, { z, scale: 0.9, phase: i, vest: true }) });
  }
  return items;
}

function buildInteriorFor(ctx, w, b, roomH) {
  if (b.type === 'parliament' || b.type === 'dome') return buildParliamentItems(ctx, w, b, roomH);
  if (b.type === 'hangar') return buildHangarItems(ctx, w, b, roomH);
  return buildInteriorItems(ctx, w, b, roomH);
}

function drawExteriorRibbons(ctx, w, b, height, alpha) {
  if (alpha <= 0.04 || w.cam.zoom < 0.4 || height < 14) return;
  const rows = clamp(Math.floor(height / 11), 2, 7);
  const yFace = b.y + b.d + 0.08, xFace = b.x + b.w + 0.08;
  ctx.save();
  ctx.globalAlpha = alpha * 0.92;
  for (let r = 0; r < rows; r++) {
    const z0 = 9 + r * ((height - 10) / rows), z1 = z0 + Math.min(3.6, (height / rows) * 0.38);
    w.poly(ctx, [w.p(b.x + 4, yFace, z0), w.p(b.x + b.w - 3, yFace, z0), w.p(b.x + b.w - 3, yFace, z1), w.p(b.x + 4, yFace, z1)], '#9aaabb');
    w.poly(ctx, [w.p(xFace, b.y + 4, z0), w.p(xFace, b.y + b.d - 3, z0), w.p(xFace, b.y + b.d - 3, z1), w.p(xFace, b.y + 4, z1)], '#8496a8');
    if (w.cam.zoom > 0.72) {
      for (let k = 1; k < 7; k++) {
        const u = k / 7;
        const xx = b.x + 4 + u * (b.w - 7), yy = b.y + 4 + u * (b.d - 7);
        w.line(ctx, [w.p(xx, yFace + 0.02, z0), w.p(xx, yFace + 0.02, z1)], '#e9edf2', 0.75);
        w.line(ctx, [w.p(xFace + 0.02, yy, z0), w.p(xFace + 0.02, yy, z1)], '#e9edf2', 0.75);
      }
    }
  }
  ctx.restore();
}

function drawSimpleSpecial(ctx, w, b) {
  const t = b.type, time = w.time;
  const base = b.z || 4;
  if (t === 'silo') {
    w.cylinder(ctx, b.x + b.w / 2, b.y + b.d / 2, base, b.w * 0.48, b.h, '#e6e8ec', '#f7f8fa');
    w.cylinder(ctx, b.x + b.w / 2, b.y + b.d / 2, base + b.h * 0.7, b.w * 0.49, 2.5, '#b6bec9');
    return;
  }
  if (t === 'greenhouse') {
    ctx.save(); ctx.globalAlpha = 0.78;
    w.box(ctx, b.x, b.y, base, b.w, b.d, b.h, 'rgba(225,241,241,.85)', 'rgba(165,195,196,.65)', 'rgba(192,218,218,.72)', '#8fa9ab');
    ctx.restore();
    for (let i = 0; i < 4; i++) w.line(ctx, [w.p(b.x + 4, b.y + 5 + i * 7, base + 1), w.p(b.x + b.w - 4, b.y + 5 + i * 7, base + 1)], '#7b9d7d', 1.8);
    return;
  }
  if (t === 'treatment') {
    for (let i = 0; i < 3; i++) {
      const tx = b.x + 11 + i * 16, ty = b.y + b.d * 0.5;
      w.cylinder(ctx, tx, ty, base, 9, 5, '#eef0f3', '#8db8c4');
      const c = w.p(tx, ty, base + 5.5), arm = time * 0.5 + i;
      w.line(ctx, [c, { x: c.x + Math.cos(arm) * 9, y: c.y + Math.sin(arm) * 4.5 }], '#f8fafc', 1.5);
    }
    return;
  }
  if (t === 'tower' || t === 'mediatower') {
    if (t === 'mediatower') {
      w.cylinder(ctx, b.x + b.w / 2, b.y + b.d / 2, base, 7.5, b.h, '#e4e6ec');
      for (let z = 20; z < b.h; z += 18) w.cylinder(ctx, b.x + b.w / 2, b.y + b.d / 2, z, 8.2, 2, '#9ca8c4');
      const topP = w.p(b.x + b.w / 2, b.y + b.d / 2, b.h + 20);
      w.line(ctx, [w.p(b.x + b.w / 2, b.y + b.d / 2, b.h), topP], '#5d6672', 1.8);
      ctx.fillStyle = Math.floor(time * 2) % 2 ? '#d9483b' : '#7a3833';
      ctx.beginPath(); ctx.arc(topP.x, topP.y, 2.6, 0, 6.28); ctx.fill();
      return;
    }
    w.box(ctx, b.x + 5, b.y + 5, base, b.w - 10, b.d - 10, b.h - 10, '#f1f2f5', '#b2b8c3', '#d3d7df');
    w.cylinder(ctx, b.x + b.w / 2, b.y + b.d / 2, b.h - 8, 21, 19, '#a9bad2', '#e8eef4');
    w.cylinder(ctx, b.x + b.w / 2, b.y + b.d / 2, b.h + 11, 23, 4, '#f8f9fb');
    const radar = w.p(b.x + b.w / 2, b.y + b.d / 2, b.h + 23);
    w.line(ctx, [w.p(b.x + b.w / 2, b.y + b.d / 2, b.h + 15), radar], '#5e6872', 1.8);
    const dx = Math.cos(time * 2.4) * 23;
    w.line(ctx, [{ x: radar.x - dx, y: radar.y - dx * 0.4 }, { x: radar.x + dx, y: radar.y + dx * 0.4 }], '#d7892e', 2.8);
    return;
  }
  if (t === 'windmill') {
    w.cylinder(ctx, b.x + b.w / 2, b.y + b.d / 2, base, 12, b.h, '#ece9e1');
    const hub = w.p(b.x + b.w / 2, b.y + b.d / 2 + 12, b.h - 4);
    for (let k = 0; k < 4; k++) {
      const ang = time * 0.8 + k * Math.PI / 2;
      w.line(ctx, [hub, { x: hub.x + Math.cos(ang) * 30, y: hub.y + Math.sin(ang) * 30 }], '#8c7658', 2.8);
    }
    return;
  }
  if (t === 'containerstack') {
    const colors = ['#c46a56', '#6d8ea4', '#d4ad62', '#7d9a88', '#a79cc2'];
    for (let s = 0; s < 4; s++) {
      for (let l = 0; l < 1 + ((s + b.variant) % 2); l++) {
        const col = colors[(s + l + b.variant) % colors.length];
        w.box(ctx, b.x + s * 9, b.y + (s % 2) * 10, base + l * 9, 23, 9, 8, mix(col, '#ffffff', 0.18), shade(col, 0.75), col, 'rgba(40,48,60,.2)');
      }
    }
  }
}

function drawRoofDetails(ctx, w, b, lidZ, alpha) {
  if (alpha <= 0.05) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const inset = 2.5;
  w.poly(ctx, [w.p(b.x + inset, b.y + inset, lidZ + 0.3), w.p(b.x + b.w - inset, b.y + inset, lidZ + 0.3), w.p(b.x + b.w - inset, b.y + b.d - inset, lidZ + 0.3), w.p(b.x + inset, b.y + b.d - inset, lidZ + 0.3)], null, 'rgba(110,120,135,.38)', 0.8);
  if (b.type === 'hospital') {
    const c = w.p(b.x + b.w / 2, b.y + b.d / 2, lidZ + 0.6);
    w.poly(ctx, [w.p(b.x + b.w / 2 - 9, b.y + b.d / 2 - 4, lidZ + 0.6), w.p(b.x + b.w / 2 + 9, b.y + b.d / 2 - 4, lidZ + 0.6), w.p(b.x + b.w / 2 + 9, b.y + b.d / 2 + 4, lidZ + 0.6), w.p(b.x + b.w / 2 - 9, b.y + b.d / 2 + 4, lidZ + 0.6)], '#d85c4c');
  } else if (['factory', 'warehouse', 'school'].includes(b.type)) {
    for (let i = 0; i < 3; i++) {
      const rx = b.x + 10 + i * ((b.w - 22) / 3);
      w.box(ctx, rx, b.y + b.d * 0.25, lidZ + 0.4, Math.max(7, (b.w - 30) / 4), b.d * 0.45, 3.2, '#aebfd0', '#8996a6', '#9eadbe');
    }
  } else {
    w.box(ctx, b.x + b.w * 0.3, b.y + b.d * 0.3, lidZ + 0.3, Math.min(16, b.w * 0.25), Math.min(12, b.d * 0.25), 3, '#e3e6eb', '#b2b8c3', '#cdd2da');
  }
  ctx.restore();
}

export function drawArchitecturalBuilding(ctx, w, b) {
  if (b.type === 'terminal') return;
  if (['silo', 'greenhouse', 'treatment', 'tower', 'mediatower', 'windmill', 'containerstack'].includes(b.type)) {
    drawSimpleSpecial(ctx, w, b);
    return;
  }

  const v = w.values();
  const open = typeof w.getCutawayOpen === 'function' ? w.getCutawayOpen(b) : smooth01((w.cam.zoom - 0.48) / 0.68);
  const baseZ = 4;
  const roomH = clamp(Math.min(26, Math.max(17, Math.min(b.w, b.d) * 0.38)), 17, 26);
  const backH = b.h * (1 - open) + roomH * open;
  const frontH = b.h * (1 - open) + 4.2 * open;
  const topCol = b.type === 'parliament' || b.type === 'university' ? ARCH.roofWarm : ARCH.roof;
  const fColor = floorColorFor(b);

  ctx.fillStyle = 'rgba(38,46,62,.14)';
  const sc = w.p(b.x + b.w * 0.5, b.y + b.d * 0.5, 0);
  ctx.beginPath(); ctx.ellipse(sc.x + b.w * 0.18, sc.y + b.d * 0.22, b.w * 0.68, b.d * 0.42, 0, 0, 6.28); ctx.fill();

  w.box(ctx, b.x - 1.5, b.y - 1.5, baseZ - 1, b.w + 3, b.d + 3, 3.2, '#f7f8fa', ARCH.slabSide, '#cdd2dc', 'rgba(60,70,85,.25)');
  w.box(ctx, b.x, b.y, 5.6, b.w, b.d, 0.8, fColor, shade(fColor, 0.85), shade(fColor, 0.92), 'rgba(60,60,70,.18)');
  if (open > 0.45 && w.cam.zoom > 1.25) {
    ctx.save(); ctx.globalAlpha = (open - 0.45) * 0.4;
    for (let gx = b.x + 8; gx < b.x + b.w - 4; gx += 8) w.line(ctx, [w.p(gx, b.y + 3, 6.45), w.p(gx, b.y + b.d - 3, 6.45)], '#7d8490', 0.45);
    for (let gy = b.y + 8; gy < b.y + b.d - 4; gy += 8) w.line(ctx, [w.p(b.x + 3, gy, 6.45), w.p(b.x + b.w - 3, gy, 6.45)], '#7d8490', 0.45);
    ctx.restore();
  }

  const wallAlpha = open > 0.75 ? 1 : 1;
  ctx.save();
  ctx.globalAlpha = wallAlpha;
  w.box(ctx, b.x, b.y, 6.2, b.w, 2.1, Math.max(2, backH), '#f8f9fb', '#c8cdd6', '#dfe3e9', ARCH.edge);
  w.box(ctx, b.x, b.y, 6.2, 2.1, b.d, Math.max(2, backH), '#f8f9fb', '#bfc5d0', '#d6dbe4', ARCH.edge);
  if (open > 0.35) {
    ctx.globalAlpha = clamp((open - 0.35) / 0.4, 0, 1);
    posterRow(ctx, w, b.x + 4, b.y + 2.22, 6.2 + roomH * 0.48, b.w - 10, b.w > 75 ? 4 : 3, b.seed % 6);
  }
  ctx.restore();

  if (open > 0.3 && ['residential', 'townhouse', 'market', 'familycenter', 'school', 'university'].includes(b.type)) {
    ctx.save();
    for (let lamp = 0; lamp < 3; lamp++) {
      const lp = w.p(b.x + b.w * (0.25 + lamp * 0.25), b.y + b.d * 0.48, 6.5);
      const lg = ctx.createRadialGradient(lp.x, lp.y, 2, lp.x, lp.y, 18);
      lg.addColorStop(0, `rgba(255,220,140,${open * 0.26})`); lg.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lp.x, lp.y, 18, 0, 6.28); ctx.fill();
    }
    ctx.restore();
  }

  if (open > 0.04) {
    ctx.save();
    ctx.globalAlpha = clamp(open * 1.5, 0, 1);
    const items = buildInteriorFor(ctx, w, b, roomH);
    items.sort((a, c) => a.depth - c.depth);
    for (const item of items) item.fn();
    ctx.restore();
    if (w.cam.zoom > 2.15 && open > 0.72) {
      const labels = { factory: 'FERTIGUNGSLINIE', powerplant: 'ENERGIEEINHEIT', warehouse: 'LOGISTIK / LAGER', hospital: 'PFLEGE & STATION', school: 'KLASSENRAUM', university: 'SEMINARRÄUME', library: 'BUCHHALLE', residential: 'WOHNRÄUME', townhouse: 'WOHNUNG', parliament: 'PLENARSAAL', market: 'MARKT & GASTRO', hangar: 'WARTUNGSBOX' };
      const text = labels[b.type];
      if (text) {
        ctx.save();
        ctx.font = `600 ${clamp(w.cam.zoom * 4.4, 8, 15)}px "IBM Plex Mono", monospace`;
        ctx.fillStyle = 'rgba(75,85,100,.62)';
        const tp = w.p(b.x + 8, b.y + 6, 6.55);
        ctx.translate(tp.x, tp.y); ctx.rotate(Math.atan2(0.5, Math.sqrt(3) / 2)); ctx.scale(1, 0.78);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    }
  }

  w.box(ctx, b.x, b.y + b.d - 2.1, 6.2, b.w, 2.1, Math.max(2.2, frontH), topCol, '#b6bdc9', ARCH.wallR, ARCH.edge);
  w.box(ctx, b.x + b.w - 2.1, b.y, 6.2, 2.1, b.d, Math.max(2.2, frontH), topCol, '#a8b0bd', '#cbd1dc', ARCH.edge);
  drawExteriorRibbons(ctx, w, b, frontH, 1 - open);

  const lidZ = 6.2 + backH;
  if (open < 0.995) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - open, 0, 1);
    w.poly(ctx, [w.p(b.x, b.y, lidZ), w.p(b.x + b.w, b.y, lidZ), w.p(b.x + b.w, b.y + b.d, lidZ), w.p(b.x, b.y + b.d, lidZ)], topCol, ARCH.edge, 0.8);
    ctx.restore();
    drawRoofDetails(ctx, w, b, lidZ, 1 - open);
  }

  if (b.type === 'factory' || b.type === 'powerplant') {
    const stacks = Math.max(1, Math.min(3, b.smokestacks || 2));
    ctx.save(); ctx.globalAlpha = clamp(1 - open * 0.35, 0.5, 1);
    for (let i = 0; i < stacks; i++) {
      const sx = b.x + 12 + i * 15, sy = b.y + 7;
      const height = b.h * 0.55 + 24;
      w.cylinder(ctx, sx, sy, 6, 2.7, height, '#d9dde4');
      w.cylinder(ctx, sx, sy, height - 3, 2.85, 6, '#c95b49');
    }
    ctx.restore();
  }

  if (b.type === 'parliament' && open < 0.95) {
    ctx.save(); ctx.globalAlpha = 1 - open;
    const py = b.y + b.d + 3;
    for (let i = 0; i < 7; i++) w.cylinder(ctx, b.x + 9 + i * ((b.w - 18) / 6), py, 6, 2, Math.max(4, frontH - 4), '#f1efe8');
    ctx.restore();
    if (open < 0.5) w.drawFlag(ctx, b.x + b.w * 0.5, b.y + b.d * 0.45, b.h + 8, 42, '#c95c43');
  } else if (b.type === 'university' && open < 0.9) {
    if (open < 0.4) w.drawFlag(ctx, b.x + b.w * 0.5, b.y + b.d * 0.5, b.h + 6, 26, '#3c78b4');
  } else if (b.type === 'barn') {
    ctx.save(); ctx.globalAlpha = 1 - open;
    w.wedgeRoof(ctx, b.x - 1, b.y - 1, lidZ - 2, b.w + 2, b.d + 2, 10, '#d8d5cd', '#b8b5ac');
    ctx.restore();
  }
}

export const HALL = { x: 1235, y: 586, w: 310, d: 150, frontY: 736, roomH: 27 };

export const AIRPORT_STANDS = [
  { x: 1275, y: 800, label: 'A1', tail: '#7356c8' },
  { x: 1355, y: 800, label: 'A2', tail: '#4f86c6' },
  { x: 1435, y: 800, label: 'A3', tail: '#e19a35' },
  { x: 1515, y: 800, label: 'A4', tail: '#56ad6c' }
];

function ellipsePoly(w, cx, cy, rx, ry, z, steps = 48) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = i / steps * Math.PI * 2;
    pts.push(w.p(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z));
  }
  return pts;
}

function drawJetBridge(ctx, w, gateX, planeX) {
  const pts = [[gateX, HALL.frontY + 1], [gateX, 768], [planeX - 6, 790]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const a = w.p(x0, y0, 14), b = w.p(x1, y1, 14);
    w.line(ctx, [a, b], '#87919f', 12);
    w.line(ctx, [a, b], '#e8ebf0', 9.5);
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    for (let d = 3; d < len; d += 4.5) {
      const t = d / len, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
      const dx = -(y1 - y0) / len * 4.5, dy = (x1 - x0) / len * 4.5;
      w.line(ctx, [w.p(px - dx, py - dy, 14), w.p(px + dx, py + dy, 14)], '#c3c9d3', 0.8);
    }
  }
  const rotunda = w.p(planeX - 6, 790, 14);
  ctx.fillStyle = '#dce1e8'; ctx.beginPath(); ctx.arc(rotunda.x, rotunda.y, 6.5, 0, 6.28); ctx.fill();
  ctx.strokeStyle = '#9aa4b2'; ctx.lineWidth = 1; ctx.stroke();
  w.line(ctx, [w.p(gateX + 4, 762, 5), w.p(gateX + 4, 762, 11)], '#8e97a4', 1.4);
}

function drawEscalator(ctx, w, x, y, length = 24) {
  const a = w.p(x, y, 6.5), b = w.p(x + length * 0.5, y + length * 0.5, 17), c = w.p(x + length, y + length * 0.5, 6.5);
  w.line(ctx, [a, b], '#d8dde5', 8);
  w.line(ctx, [b, c], '#c8cfd9', 7);
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const p1 = t < 0.5 ? w.p(x + length * t, y + length * t, 6.5 + t * 21) : w.p(x + length * t, y + length * (0.5 + (t - 0.5)), 17 - (t - 0.5) * 21);
    w.line(ctx, [{ x: p1.x - 3.5, y: p1.y }, { x: p1.x + 3.5, y: p1.y }], '#8d96a3', 0.8);
  }
  const off = 4.5;
  w.line(ctx, [w.p(x, y - off, 10), w.p(x + length * 0.5, y + length * 0.5 - off, 21), w.p(x + length, y + length * 0.5 - off, 10)], '#5d6672', 1.1);
  w.line(ctx, [w.p(x, y + off, 10), w.p(x + length * 0.5, y + length * 0.5 + off, 21), w.p(x + length, y + length * 0.5 + off, 10)], '#5d6672', 1.1);
}

function drawQuestionAtrium(ctx, w, x, y) {
  const center = w.p(x, y, 6.5);
  ctx.save();
  const glow = ctx.createRadialGradient(center.x, center.y, 4, center.x, center.y, 38);
  glow.addColorStop(0, 'rgba(255,247,208,.55)'); glow.addColorStop(1, 'rgba(255,247,208,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(center.x, center.y, 38, 0, 6.28); ctx.fill();
  ctx.restore();
  w.cylinder(ctx, x, y, 6.3, 14, 3.5, '#f8f9fb', '#ffffff');
  w.cylinder(ctx, x, y, 9.8, 10, 2, '#e4e8ef', '#f4f6f9');
  const base = w.p(x, y, 12);
  ctx.save();
  ctx.font = `700 23px "Fraunces", Georgia, serif`;
  ctx.fillStyle = '#f5d568';
  ctx.shadowColor = 'rgba(255,220,90,.9)'; ctx.shadowBlur = 9;
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  ctx.fillText('?', base.x + Math.sin(w.time * 1.5) * 1.2, base.y - 3);
  ctx.restore();
  const ring = w.p(x + 26, y + 8, 6.5);
  ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(ring.x, ring.y, 16, 7.5, 0, 0, 6.28); ctx.stroke();
}

function drawBaggageCarousel(ctx, w, x, y, index) {
  const cx = x + 34, cy = y + 12, z = 6.6;
  const crowd = [];
  const crowdCount = w.cam.zoom < 0.45 ? 12 : 24;
  for (let i = 0; i < crowdCount; i++) {
    const a = (i / crowdCount) * Math.PI * 2 + index * 0.3;
    const px = cx + Math.cos(a) * 40.5 + Math.sin(i * 7) * 1.1, py = cy + Math.sin(a) * 16.5 + Math.cos(i * 5) * 0.7;
    crowd.push({ px, py });
  }
  for (const person of crowd.filter(c => c.py < cy)) drawPawn(ctx, w, person.px, person.py, { z: 6.2, scale: 0.8, moving: false, phase: person.px });
  w.poly(ctx, ellipsePoly(w, cx, cy, 35, 11.5, z, 52), '#f8f9fb', '#b7bec8', 0.8);
  w.poly(ctx, ellipsePoly(w, cx, cy, 31.8, 8.8, z + 0.2, 52), '#59606b');
  w.poly(ctx, ellipsePoly(w, cx, cy, 23, 4.4, z + 0.3, 52), '#e8ebef');
  for (let k = 0; k < 16; k++) {
    const a = w.time * 0.62 + k * (Math.PI * 2 / 16) + index;
    const lx = cx + Math.cos(a) * 27.6, ly = cy + Math.sin(a) * 6.7;
    const col = ['#3f4d61', '#b85949', '#4b7c9b', '#8b7d6d', '#d0a447', '#78649b'][k % 6];
    w.box(ctx, lx - 2, ly - 1.3, z + 0.4, 4, 2.7, 2.3, col, shade(col, 0.74), shade(col, 0.9), null);
  }
  for (const person of crowd.filter(c => c.py >= cy)) drawPawn(ctx, w, person.px, person.py, { z: 6.2, scale: 0.82, moving: false, phase: person.px });
  const postX = x + 70, postY = y + 20;
  w.box(ctx, postX, postY, 6.3, 1.4, 1.4, 13, '#48505b', '#343b44', '#5d6672', null);
  w.box(ctx, postX - 5, postY - 1, 19, 11, 2, 8, '#353d48', '#252b33', '#2e3640');
  const scr = w.p(postX + 0.5, postY + 1.1, 22);
  ctx.fillStyle = '#d8e8f5'; ctx.fillRect(scr.x - 4, scr.y - 3, 8, 4);
}

function drawCheckinIsland(ctx, w, x, y, index) {
  const w0 = 29, d0 = 20;
  conveyor(ctx, w, x - 23, y + d0 + 2, 6.3, w0 + 46, true, 5.5, '#b8c0cd');
  w.box(ctx, x, y, 6.3, w0, d0, 19, ARCH.lavenderTop, '#8793c0', '#a4afd5', 'rgba(55,65,95,.25)');
  w.box(ctx, x - 1, y + 1, 25.3, w0 + 2, d0 - 2, 3, '#bac2e4', '#7c88b9', '#a3acd3');
  w.poly(ctx, [w.p(x + w0, y + 4, 25), w.p(x + w0 + 7, y + 8, 31), w.p(x + w0 + 7, y + d0 - 4, 31), w.p(x + w0, y + d0 - 2, 25)], '#7f8cc1');

  for (let k = 0; k < 5; k++) {
    const cx = x - 14 + k * 9, cy = y + d0 + 10;
    w.box(ctx, cx, cy, 6.3, 5.5, 3.2, 3.4, '#f2f3f6', '#b4bbc6', '#d4d9e2');
    w.box(ctx, cx + 1.8, cy + 1, 9.7, 2.2, 0.5, 2, '#3c4a58', '#3c4a58', '#3c4a58', null);
  }

  drawSerpentine(ctx, w, x - 17, y + 33, 54, 4, 6.3, { spacing: 3.7, density: 0.82, speed: 0.75, scale: 1 });

  if (w.cam.zoom > 0.62) {
    ctx.save();
    ctx.font = `700 ${clamp(w.cam.zoom * 9.5, 7, 21)}px "Fraunces", Georgia, serif`;
    ctx.fillStyle = '#f8e6a9';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const p = w.p(x + w0 * 0.5, y + d0 * 0.5, 29);
    ctx.fillText(String.fromCharCode(65 + index), p.x, p.y);
    ctx.restore();
  }
}

function drawShopCubicles(ctx, w) {
  const y = HALL.y + 3, h = 16, count = 7;
  const step = (HALL.w - 12) / count;
  for (let i = 0; i < count; i++) {
    const sx = HALL.x + 6 + i * step, sw = step - 2;
    w.box(ctx, sx, y, 6.2, sw, 17, 0.8, i % 2 ? '#d4b88c' : '#ccb082', '#a88d61', '#bea176');
    if (i > 0) w.box(ctx, sx - 2, y, 6.3, 2, 18, h * 0.75, '#f5f6f8', '#c4c9d2', '#e1e5eb');
    shelf(ctx, w, sx + 3, y + 3, 7, 3, 10, 5.5, i + 40);
    w.box(ctx, sx + sw - 12, y + 6, 7, 8, 3.5, 3.4, '#f4f1ea', '#b9b2a4', '#d8d1c3');
    posterRow(ctx, w, sx + 2, y + 0.5, 16, sw - 4, 1, i);
    for (let p = 0; p < 4; p++) {
      const px = sx + 9 + p * 6 + Math.sin(w.time * 0.8 + i + p) * 1.2, py = y + 10 + (p % 2) * 4;
      drawPawn(ctx, w, px, py, { z: 7, scale: 0.85, phase: i * 9 + p });
    }
  }
}

export function drawGrandTerminal(ctx, w) {
  const t = w.time, zoom = w.cam.zoom;
  const o = w.origin(), minX = w.cam.x - o.x / zoom - 250, maxX = w.cam.x + (w.width - o.x) / zoom + 250;
  const c = isoCenter();
  function isoCenter() { const p = w.p(HALL.x + HALL.w * 0.5, HALL.y + HALL.d * 0.5, 0); return p; }
  if (c.x < minX || c.x > maxX) return;

  w.box(ctx, HALL.x - 3, HALL.y - 3, 3, HALL.w + 6, HALL.d + 6, 3.5, '#f7f8fa', '#b9bfcb', '#d8dde6', 'rgba(50,60,75,.25)');
  w.box(ctx, HALL.x, HALL.y, 6.1, HALL.w, HALL.d, 0.7, '#eceef2', '#cdd2dc', '#e2e6ec');
  if (zoom > 0.85) {
    ctx.save(); ctx.globalAlpha = 0.24;
    for (let gx = HALL.x + 8; gx < HALL.x + HALL.w; gx += 10) w.line(ctx, [w.p(gx, HALL.y + 4, 6.85), w.p(gx, HALL.frontY - 4, 6.85)], '#798392', 0.45);
    for (let gy = HALL.y + 8; gy < HALL.frontY; gy += 10) w.line(ctx, [w.p(HALL.x + 4, gy, 6.85), w.p(HALL.x + HALL.w - 4, gy, 6.85)], '#798392', 0.45);
    ctx.restore();
  }

  drawShopCubicles(ctx, w);

  for (let i = 0; i < 5; i++) drawCheckinIsland(ctx, w, 1258 + i * 56.5, 611, i);

  drawSeatingGrid(ctx, w, 1247, 672, 7, 2, { sx: 5, sy: 5, occupancy: 0.32 });
  drawSeatingGrid(ctx, w, 1462, 672, 7, 2, { sx: 5, sy: 5, occupancy: 0.32 });
  drawQuestionAtrium(ctx, w, 1382, 680);
  drawEscalator(ctx, w, 1320, 671, 22);
  drawEscalator(ctx, w, 1428, 671, 22);

  drawBaggageCarousel(ctx, w, 1246, 697, 0);
  drawBaggageCarousel(ctx, w, 1346, 697, 1);
  drawBaggageCarousel(ctx, w, 1446, 697, 2);

  drawSerpentine(ctx, w, 1246, 719, 86, 2, 4, { spacing: 4.2, density: 0.5, speed: 0.45, scale: 0.88 });
  drawSerpentine(ctx, w, 1446, 719, 86, 2, 4, { spacing: 4.2, density: 0.5, speed: 0.45, scale: 0.88 });

  for (let i = 0; i < 32; i++) {
    const px = HALL.x + 8 + i * 9.3, py = HALL.frontY - 7 + Math.sin(t * 0.7 + i) * 1.6;
    drawPawn(ctx, w, px, py, { z: 6.3, scale: 0.92, phase: i * 2.2 });
  }

  const leftWallH = 25;
  w.box(ctx, HALL.x, HALL.y, 6.2, HALL.w, 2.2, leftWallH, '#f8f9fb', '#c3c9d3', '#e2e6ed', ARCH.edge);
  w.box(ctx, HALL.x, HALL.y, 6.2, 2.2, HALL.d, leftWallH, '#f8f9fb', '#bac1cd', '#dde2e9', ARCH.edge);
  w.box(ctx, HALL.x + HALL.w - 2.2, HALL.y, 6.2, 2.2, HALL.d, leftWallH, '#f8f9fb', '#b2bac7', '#d6dce5', ARCH.edge);
  w.box(ctx, HALL.x, HALL.frontY - 2.2, 6.2, HALL.w, 2.2, 2.4, '#f7f8fa', '#b7bec9', '#d7dce5', ARCH.edge);

  for (const stand of AIRPORT_STANDS) drawJetBridge(ctx, w, stand.x, stand.x);

  const bays = 16, bayW = (HALL.w - 8) / bays;
  for (let i = 0; i < bays; i++) {
    if (i === 2 || i === 6 || i === 11) continue;
    const gx = HALL.x + 4 + i * bayW;
    const a = w.p(gx, HALL.frontY + 0.4, 10), b = w.p(gx + bayW, HALL.frontY + 0.4, 10), c1 = w.p(gx + bayW, HALL.frontY + 0.4, 32), d = w.p(gx, HALL.frontY + 0.4, 32);
    w.poly(ctx, [a, b, c1, d], 'rgba(157,174,213,.24)', 'rgba(245,247,252,.95)', 1.1);
    w.line(ctx, [a, c1], 'rgba(250,251,255,.85)', 0.85);
    w.line(ctx, [d, b], 'rgba(250,251,255,.85)', 0.85);
  }
  w.box(ctx, HALL.x - 1, HALL.frontY - 1.5, 32, HALL.w + 2, 3, 3.2, '#f7f8fa', '#b8c0cc', '#dbe1e9', ARCH.edge);
  for (let i = 0; i < 7; i++) {
    const bx = HALL.x + 12 + i * 43;
    w.box(ctx, bx, HALL.frontY + 1.2, 29.5, 27, 0.7, 4.5, i % 2 ? '#9ed8c4' : '#98bce8', '#6f8ca8', '#87a5c4', null);
  }

  for (const stand of AIRPORT_STANDS) {
    const sx = stand.x, sy = stand.y + 22;
    w.poly(ctx, [w.p(sx - 22, sy - 14, 5.2), w.p(sx + 22, sy - 14, 5.2), w.p(sx + 22, sy + 16, 5.2), w.p(sx - 22, sy + 16, 5.2)], null, 'rgba(204,92,74,.72)', 1.2);
    for (let k = -3; k <= 3; k++) w.line(ctx, [w.p(sx - 20, sy + k * 4, 5.2), w.p(sx - 14, sy + k * 4 + 6, 5.2)], 'rgba(214,94,76,.55)', 0.9);
    const gp = w.p(sx - 18, HALL.frontY + 12, 6);
    ctx.fillStyle = '#f0cd43'; ctx.fillRect(gp.x - 5, gp.y - 3.5, 10, 7);
    if (zoom > 0.6) {
      ctx.fillStyle = '#2d3540'; ctx.font = `700 ${clamp(zoom * 7, 6, 12)}px "IBM Plex Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(stand.label, gp.x, gp.y + 0.4);
    }
  }
}

function drawTinyStaticCar(ctx, w, x, y, color, alongX = true) {
  const cw = alongX ? 7.5 : 4, cd = alongX ? 4 : 7.5;
  w.box(ctx, x, y, 6.2, cw, cd, 2.6, color, shade(color, 0.76), shade(color, 0.9), 'rgba(30,40,50,.18)');
  w.box(ctx, x + cw * 0.25, y + cd * 0.2, 8.8, cw * 0.48, cd * 0.6, 1.3, '#7c8f9f', '#667986', '#8799a6', null);
}

export function drawArchitecturalGroundDetails(ctx, w) {
  drawSerpentine(ctx, w, 446, 590, 54, 6, 6.2, { spacing: 4, density: clamp(0.45 + (10 - w.values()[7]) * 0.04, 0.3, 0.95), speed: 0.65, scale: 1 });
  drawSerpentine(ctx, w, 446, 632, 54, 5, 6.2, { spacing: 4, density: 0.62, speed: 0.55, scale: 1 });

  const px0 = 1245, py0 = 1036;
  for (let i = 0; i <= 20; i++) {
    const x = px0 + i * 12.5;
    w.line(ctx, [w.p(x, py0, 5.2), w.p(x, py0 + 24, 5.2)], 'rgba(255,255,255,.78)', 1.1);
  }
  w.line(ctx, [w.p(px0, py0 + 12, 5.2), w.p(px0 + 250, py0 + 12, 5.2)], 'rgba(255,255,255,.65)', 0.9);
  const carColors = ['#f4f4f2', '#d5d9df', '#b8c4d0', '#e9e5da', '#9aa7b5', '#c96a55'];
  for (let i = 0; i < 20; i++) {
    if (hash(i * 13.7) < 0.2) continue;
    drawTinyStaticCar(ctx, w, px0 + 2 + i * 12.5, py0 + (i % 2 ? 14 : 2), carColors[i % carColors.length], true);
  }

  const taxiPaths = [
    [[1238, 862], [1275, 862], [1275, 822], [1275, 792]],
    [[1355, 862], [1355, 795]],
    [[1435, 862], [1435, 795]],
    [[1515, 862], [1515, 822], [1515, 795]],
    [[1260, 852], [1390, 852], [1460, 855], [1545, 855]]
  ];
  for (const path of taxiPaths) {
    w.line(ctx, path.map(([x, y]) => w.p(x, y, 5.8)), '#ead044', 2.1);
  }
}

const GLOW_POINTS = [
  { x: 1382, y: 680, z: 62, kind: 'info' },
  { x: 1265, y: 598, z: 45, kind: 'food' },
  { x: 1330, y: 598, z: 45, kind: 'bag' },
  { x: 1480, y: 598, z: 45, kind: 'food' },
  { x: 1390, y: 790, z: 44, kind: 'bag' },
  { x: 585, y: 642, z: 58, kind: 'info' },
  { x: 1080, y: 705, z: 46, kind: 'cross' },
  { x: 760, y: 180, z: 62, kind: 'book' },
  { x: 350, y: 265, z: 46, kind: 'leaf' },
  { x: 1210, y: 515, z: 48, kind: 'gear' }
];

function drawGlyph(ctx, kind, x, y, r) {
  ctx.strokeStyle = '#fffbe6'; ctx.fillStyle = '#fffbe6';
  ctx.lineWidth = Math.max(1.3, r * 0.18); ctx.lineCap = 'round';
  if (kind === 'bag') {
    ctx.strokeRect(x - r * 0.42, y - r * 0.25, r * 0.84, r * 0.62);
    ctx.beginPath(); ctx.arc(x, y - r * 0.28, r * 0.24, Math.PI, 0); ctx.stroke();
  } else if (kind === 'cross') {
    ctx.beginPath(); ctx.moveTo(x - r * 0.48, y); ctx.lineTo(x + r * 0.48, y); ctx.moveTo(x, y - r * 0.48); ctx.lineTo(x, y + r * 0.48); ctx.stroke();
  } else if (kind === 'info') {
    ctx.font = `700 ${r * 1.35}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', x, y + r * 0.05);
  } else if (kind === 'food') {
    ctx.beginPath(); ctx.moveTo(x - r * 0.2, y - r * 0.45); ctx.lineTo(x - r * 0.2, y + r * 0.45); ctx.moveTo(x + r * 0.22, y - r * 0.45); ctx.lineTo(x + r * 0.22, y + r * 0.45); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(x, y, r * 0.38, 0, 6.28); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.12, 0, 6.28); ctx.fill();
  }
}

export function drawExhibitionAccents(ctx, w) {
  if (w.lightMode === 'night' || w.cam.zoom < 0.34) {
    if (w.cam.zoom < 0.34) return;
  }
  w.applyScreen(ctx);
  const icons = w.cam.zoom < 0.75 ? [GLOW_POINTS[0], GLOW_POINTS[5], GLOW_POINTS[7], GLOW_POINTS[9]] : w.cam.zoom > 1.7 ? GLOW_POINTS.slice(0, 5) : GLOW_POINTS;
  for (let i = 0; i < icons.length; i++) {
    const g = icons[i];
    const base = w.worldToScreen(g.x, g.y, 6), top = w.worldToScreen(g.x, g.y, g.z + Math.sin(w.time * 2 + i) * 3);
    if (top.x < 0 || top.x > w.width || top.y < 0 || top.y > w.height) continue;
    const r = clamp(7 + w.cam.zoom * 5, 7, 17);
    ctx.save();
    if (w.cam.zoom > 0.7) {
      ctx.strokeStyle = 'rgba(246,247,250,.92)'; ctx.lineWidth = clamp(w.cam.zoom * 1.2, 1, 2.6);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y + r * 0.5); ctx.stroke();
    }
    const grad = ctx.createRadialGradient(top.x, top.y, r * 0.2, top.x, top.y, r * 2.3);
    grad.addColorStop(0, 'rgba(255,226,92,.58)'); grad.addColorStop(1, 'rgba(255,226,92,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(top.x, top.y, r * 2.3, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#f3cd45';
    ctx.strokeStyle = 'rgba(255,248,205,.95)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(top.x, top.y, r, 0, 6.28); ctx.fill(); ctx.stroke();
    drawGlyph(ctx, g.kind, top.x, top.y, r * 0.78);
    ctx.restore();
  }

  if (w.selectedBuilding && w.cam.zoom > 1.1) {
    const b = w.selectedBuilding;
    const pts = [w.worldToScreen(b.x - 3, b.y - 3, 5), w.worldToScreen(b.x + b.w + 3, b.y - 3, 5), w.worldToScreen(b.x + b.w + 3, b.y + b.d + 3, 5), w.worldToScreen(b.x - 3, b.y + b.d + 3, 5)];
    ctx.save();
    ctx.strokeStyle = `rgba(224,154,52,${0.55 + Math.sin(w.time * 4) * 0.25})`;
    ctx.lineWidth = 2.4; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -w.time * 22;
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
}
