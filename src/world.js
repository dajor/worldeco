import {
  ISO_X, iso, buildWorldData, samplePolyline, ISLAND_POLY, ZONE_SHAPES
} from './worldData.js';
import { VARIABLES, qualityOf, toneForValue, clamp } from './simulation.js';
import { icon, VAR_ICONS } from './icons.js';
import { drawArchitecturalBuilding, drawGrandTerminal, drawArchitecturalGroundDetails, drawExhibitionAccents, AIRPORT_STANDS } from './archModel.js';
import { getSunSettings, computeBuildingShadowPoly, snowFlakeAt } from './visualStyleMath.js';

function worldPointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

const TONE_COLORS = {
  good: '#2e9468', ok: '#6fa45b', mid: '#d0a03b', warn: '#d9783b', bad: '#c94b3c'
};

const VAR_ZONE_FOCUS = {
  0: { x: 295, y: 275 }, 1: { x: 1255, y: 300 }, 2: { x: 495, y: 790 }, 3: { x: 745, y: 215 },
  4: { x: 1030, y: 825 }, 5: { x: 835, y: 935 }, 6: { x: 1110, y: 945 }, 7: { x: 615, y: 545 }
};

const colorCache = new Map();

function hexToRgb(hex) {
  if (typeof hex !== 'string') return [200, 200, 200];
  if (hex.startsWith('rgb')) {
    const nums = hex.match(/-?\d+(\.\d+)?/g) || ['200', '200', '200'];
    return [Number(nums[0]), Number(nums[1]), Number(nums[2])];
  }
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const key = `${a}|${b}|${Math.round(t * 40)}`;
  if (colorCache.has(key)) return colorCache.get(key);
  const ca = hexToRgb(a); const cb = hexToRgb(b);
  const k = clamp(t, 0, 1);
  const out = `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * k)},${Math.round(ca[1] + (cb[1] - ca[1]) * k)},${Math.round(ca[2] + (cb[2] - ca[2]) * k)})`;
  colorCache.set(key, out);
  return out;
}

function shade(hex, factor) {
  const [r, g, b] = hexToRgb(hex);
  return `rgb(${clamp(Math.round(r * factor), 0, 255)},${clamp(Math.round(g * factor), 0, 255)},${clamp(Math.round(b * factor), 0, 255)})`;
}

function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
    if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi || 0.0001) + xi)) inside = !inside;
  }
  return inside;
}

function prepPoints(points) {
  const pts = points.map(([x, y]) => ({ x, y }));
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segs.push({ a, b, len, start: total });
    total += len;
  }
  return { pts, segs, total };
}

function pointAtPrep(prep, d) {
  d = Math.max(0, Math.min(prep.total, d));
  let s = prep.segs[prep.segs.length - 1];
  for (const seg of prep.segs) if (d <= seg.start + seg.len) { s = seg; break; }
  const t = s.len ? (d - s.start) / s.len : 0;
  const dx = (s.b.x - s.a.x) / (s.len || 1), dy = (s.b.y - s.a.y) / (s.len || 1);
  return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, dx, dy };
}

export class EcoWorld {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.minimap = options.minimap || null;
    this.minimapCtx = this.minimap ? this.minimap.getContext('2d') : null;
    this.pinsContainer = options.pinsContainer || null;
    this.onZoneClick = options.onZoneClick || (() => {});
    this.onBuildingClick = options.onBuildingClick || (() => {});
    this.cutawayMode = 'auto';
    this.selectedBuilding = null;
    this.hallBuilding = { type: 'hall', x: 1235, y: 586, w: 310, d: 150, h: 32, varIndex: 1, label: 'Terminal A · Check-in & Gates' };
    this.onHoverZone = options.onHoverZone || (() => {});
    this.countryId = options.countryId || 'kybernetien';
    this.data = buildWorldData(this.countryId);
    this.state = options.state || null;
    this.allocations = { 0: 0, 1: 0, 3: 0, 4: 0 };
    this.lightMode = 'day';
    this.overlay = 'none';
    this.labelsVisible = true;
    this.paused = false;
    this.speed = 1;
    this.time = 0;
    this.lastTs = performance.now();
    this.dpr = 1;
    this.width = 1;
    this.height = 1;
    this.insets = { left: 0, right: 0, top: 0, bottom: 0 };
    this.cam = { x: 100, y: 710, zoom: 0.45 };
    this.targetCam = { x: 100, y: 710, zoom: 0.45 };
    this.homeCam = { x: 100, y: 710, zoom: 0.45 };
    this.pointers = new Map();
    this.drag = null;
    this.pinch = null;
    this.hoveredVar = null;
    this.selectedVar = null;
    this.highlightedLink = null;
    this.previewActive = false;
    this.impacts = [];
    this.smoke = [];
    this.smokeBudget = 0;
    this.construction = [];
    this.raf = null;
    this.destroyed = false;
    this.frameCount = 0;
    this.lastPinKey = '';
    this.qualityLevel = 2;
    this.crowdFactor = 1;
    this.maxDprCap = null;
    this.perfWindowStart = performance.now();
    this.perfFrameSum = 0;
    this.perfFrameCount = 0;
    this.lastQualityChange = 0;
    this.fastWindows = 0;
    this.visualStyle = 'atmosphere';
    this.noisePattern = this.buildNoisePattern();
    this.shadowSprite = this.buildShadowSprite();
    this._shadowCache = { key: '', items: [] };
    this.waterAnchors = [];
    this.trackPool = Array.from({ length: 540 }, () => ({ x1: 0, y1: 0, x2: 0, y2: 0, age: 99, maxAge: 26 }));
    this.trackCursor = 0;
    this.trackStampClock = 0;
    this.sprayPool = Array.from({ length: 150 }, () => ({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.8, size: 4 }));
    this.sprayCursor = 0;
    this.sprayClock = 0;
    this.lastVehPos = new Map();

    for (let i = 0; i < 240; i++) {
      this.smoke.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, size: 10, shade: 0 });
    }

    this.buildPins();
    this.prepareStaticScene();
    this.bindEvents();
    this.resize();
    this.resetCamera(true);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  prepareStaticScene() {
    for (const b of this.data.buildings) {
      b.chimneys = [];
      if (b.smokestacks) {
        for (let i = 0; i < b.smokestacks; i++) {
          b.chimneys.push({ x: b.x + 18 + i * ((b.w - 34) / Math.max(1, b.smokestacks - 1 || 1)), y: b.y + 16, z: b.h + (b.type === 'powerplant' ? 66 : 48) });
        }
      }
      b.drawDepth = b.x + b.y + (b.w + b.d) * 0.42;
    }
    this.staticItems = [
      ...this.data.buildings.map(b => ({ kind: 'building', obj: b, depth: b.drawDepth, px: b.x + b.w / 2, py: b.y + b.d / 2 })),
      ...this.data.trees.map(t => ({ kind: 'tree', obj: t, depth: t.x + t.y, px: t.x, py: t.y })),
      ...this.data.windSites.map(w => ({ kind: 'wind', obj: w, depth: w.x + w.y, px: w.x, py: w.y })),
      ...this.data.solarPanels.map(s => ({ kind: 'solar', obj: s, depth: s.x + s.y, px: s.x, py: s.y })),
      ...this.data.cranes.map(c => ({ kind: 'crane', obj: c, depth: c.x + c.y, px: c.x, py: c.y })),
      ...this.data.tankSites.map(t => ({ kind: 'tank', obj: t, depth: t.x + t.y, px: t.x, py: t.y })),
      ...AIRPORT_STANDS.map((s, i) => ({ kind: 'parkedPlane', obj: { x: s.x, y: s.y, variant: i, tail: s.tail }, depth: s.x + s.y, px: s.x, py: s.y }))
    ].sort((a, b) => a.depth - b.depth);

    this.dynamicItems = Array.from({ length: 800 }, () => ({ kind: '', obj: null, depth: 0, px: 0, py: 0 }));
    this.dynamicCount = 0;
    this.waterAnchors = [];
    this._shadowCache.key = '';
    this.lastVehPos?.clear?.();
    for (let gx = 60; gx <= 1840; gx += 105) {
      for (let gy = 120; gy <= 1360; gy += 95) {
        const jx = gx + ((gx * 17 + gy * 7) % 31) - 15;
        const jy = gy + ((gx * 11 + gy * 13) % 27) - 13;
        if (!worldPointInPoly(jx, jy, ISLAND_POLY)) this.waterAnchors.push({ x: jx, y: jy });
      }
    }
  }

  buildPins() {
    if (!this.pinsContainer) return;
    this.pinsContainer.innerHTML = '';
    this.pinElements = new Map();
    for (const zone of ZONE_SHAPES) {
      const v = VARIABLES[zone.varIndex];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-pin tone-mid';
      btn.dataset.var = String(zone.varIndex);
      btn.setAttribute('aria-label', `${v.name} auf Karte fokussieren`);
      btn.innerHTML = `<span class="map-pin-badge">${icon(VAR_ICONS[zone.varIndex], 15)}</span><span class="map-pin-copy"><span class="map-pin-name">${v.name}</span><span class="map-pin-state"><b data-pin-value>${0}</b><em data-pin-delta></em></span></span>`;
      btn.addEventListener('click', ev => {
        ev.stopPropagation();
        if (this.suppressPinClick) { ev.preventDefault(); return; }
        this.focusVar(zone.varIndex);
        this.onZoneClick(zone.varIndex);
      });
      btn.addEventListener('pointerenter', () => { this.hoveredVar = zone.varIndex; });
      btn.addEventListener('pointerleave', () => { if (this.hoveredVar === zone.varIndex) this.hoveredVar = null; });
      this.pinsContainer.appendChild(btn);
      this.pinElements.set(zone.varIndex, btn);
    }
  }

  bindEvents() {
    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);

    this.onWheel = ev => {
      ev.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left, sy = ev.clientY - rect.top;
      const factor = Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 0.04 : 0.0016));
      this.zoomAt(factor, sx, sy);
    };
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    if (this.pinsContainer) this.pinsContainer.addEventListener('wheel', this.onWheel, { passive: false });

    const uiSelector = '.policy-panel,.topbar,.left-hud,.modal-backdrop,.network-view,.map-toolbar,.minimap-card,.onboarding-tip,.mobile-policy-peek';
    const onDown = ev => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      const target = ev.target;
      if (!(target === this.canvas || (this.pinsContainer && this.pinsContainer.contains(target)))) return;
      if (target.closest?.(uiSelector)) return;
      const fromPin = Boolean(target.closest?.('.map-pin'));
      if (!fromPin) this.canvas.focus({ preventScroll: true });
      this.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, startX: ev.clientX, startY: ev.clientY, fromPin });
      if (this.pointers.size === 1) {
        this.drag = { startX: ev.clientX, startY: ev.clientY, camX: this.targetCam.x, camY: this.targetCam.y, moved: 0, fromPin };
        this.pinch = null;
      } else if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        this.pinch = { dist: Math.max(12, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)), midX: (pts[0].x + pts[1].x) / 2, midY: (pts[0].y + pts[1].y) / 2 };
        this.drag = null;
      }
    };

    const onMove = ev => {
      const prev = this.pointers.get(ev.pointerId);
      if (!prev) {
        if (ev.pointerType !== 'mouse' || ev.target.closest?.(uiSelector)) return;
        if (ev.target !== this.canvas && !this.pinsContainer?.contains(ev.target)) return;
        const hit = this.hitTest(ev.clientX, ev.clientY);
        this.canvas.style.cursor = hit !== null ? 'pointer' : 'grab';
        if (hit !== this.hoveredVar) {
          this.hoveredVar = hit;
          this.onHoverZone(hit);
        }
        return;
      }
      prev.x = ev.clientX; prev.y = ev.clientY;
      const rect = this.canvas.getBoundingClientRect();
      if (this.pointers.size === 1 && this.drag) {
        const dx = ev.clientX - this.drag.startX, dy = ev.clientY - this.drag.startY;
        this.drag.moved = Math.max(this.drag.moved, Math.hypot(dx, dy));
        if (this.drag.moved > 5) ev.preventDefault();
        this.targetCam.x = this.drag.camX - dx / this.targetCam.zoom;
        this.targetCam.y = this.drag.camY - dy / this.targetCam.zoom;
        this.clampCamera(this.targetCam);
        this.canvas.classList.add('is-dragging');
      } else if (this.pointers.size >= 2) {
        if (!this.pinch) {
          const pts = [...this.pointers.values()];
          this.pinch = { dist: Math.max(12, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)), midX: (pts[0].x + pts[1].x) / 2, midY: (pts[0].y + pts[1].y) / 2 };
          return;
        }
        ev.preventDefault();
        const pts = [...this.pointers.values()].slice(0, 2);
        const dist = Math.max(12, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const oldMidX = this.pinch.midX - rect.left, oldMidY = this.pinch.midY - rect.top;
        this.targetCam.x -= (midX - oldMidX) / this.targetCam.zoom;
        this.targetCam.y -= (midY - oldMidY) / this.targetCam.zoom;
        this.zoomAt(dist / this.pinch.dist, midX, midY, true);
        this.pinch.dist = dist;
        this.pinch.midX = (pts[0].x + pts[1].x) / 2;
        this.pinch.midY = (pts[0].y + pts[1].y) / 2;
      }
    };

    const endPointer = ev => {
      const wasTap = this.drag && this.drag.moved < 7;
      const wasSingle = this.pointers.size === 1;
      const fromPin = this.drag?.fromPin;
      if (!wasTap && this.drag) {
        this.suppressPinClick = true;
        setTimeout(() => { this.suppressPinClick = false; }, 350);
      }
      this.pointers.delete(ev.pointerId);
      if (wasTap && wasSingle && !fromPin) {
        const building = this.hitBuilding(ev.clientX, ev.clientY);
        if (building) {
          this.selectedBuilding = building;
          this.selectedVar = building.varIndex;
          if (building.type !== 'hall') {
            const ip = iso(building.x + building.w * 0.5, building.y + building.d * 0.5, 0);
            this.targetCam.x = ip.x; this.targetCam.y = ip.y - 18;
            this.targetCam.zoom = Math.max(this.targetCam.zoom, 1.22);
            this.clampCamera(this.targetCam);
          }
          this.onBuildingClick(building);
        } else {
          const hit = this.hitTest(ev.clientX, ev.clientY);
          this.selectedBuilding = null;
          this.onBuildingClick(null);
          if (hit !== null) {
            this.selectedVar = hit;
            this.onZoneClick(hit);
          }
        }
      }
      if (this.pointers.size === 1) {
        const [p] = [...this.pointers.values()];
        this.drag = { startX: p.x, startY: p.y, camX: this.targetCam.x, camY: this.targetCam.y, moved: 10, fromPin: p.fromPin };
      } else this.drag = null;
      if (this.pointers.size < 2) this.pinch = null;
      this.canvas.classList.remove('is-dragging');
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);

    this.canvas.addEventListener('dblclick', ev => {
      const rect = this.canvas.getBoundingClientRect();
      this.zoomAt(1.65, ev.clientX - rect.left, ev.clientY - rect.top);
    });

    this.canvas.addEventListener('keydown', ev => {
      if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); this.zoomBy(1.2); }
      else if (ev.key === '-') { ev.preventDefault(); this.zoomBy(1 / 1.2); }
      else if (ev.key === '0') { ev.preventDefault(); this.resetCamera(); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); this.targetCam.x -= 80 / this.targetCam.zoom; }
      else if (ev.key === 'ArrowRight') { ev.preventDefault(); this.targetCam.x += 80 / this.targetCam.zoom; }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); this.targetCam.y -= 80 / this.targetCam.zoom; }
      else if (ev.key === 'ArrowDown') { ev.preventDefault(); this.targetCam.y += 80 / this.targetCam.zoom; }
      this.clampCamera(this.targetCam);
    });

    if (this.minimap) {
      const jump = ev => {
        const rect = this.minimap.getBoundingClientRect();
        const mx = (ev.clientX - rect.left) * (this.minimap.width / this.dpr) / rect.width;
        const my = (ev.clientY - rect.top) * (this.minimap.height / this.dpr) / rect.height;
        const m = this.mapBounds;
        if (!m) return;
        const ix = m.minX + ((mx - m.ox) / m.scale);
        const iy = m.minY + ((my - m.oy) / m.scale);
        const xy = this.isoToGround(ix, iy);
        this.targetCam.x = ix; this.targetCam.y = iy - 40;
        this.clampCamera(this.targetCam);
      };
      this.minimap.addEventListener('pointerdown', ev => {
        ev.preventDefault();
        this.minimap.setPointerCapture(ev.pointerId);
        this.minimapDragging = true;
        jump(ev);
      });
      this.minimap.addEventListener('pointermove', ev => { if (this.minimapDragging) jump(ev); });
      this.minimap.addEventListener('pointerup', () => { this.minimapDragging = false; });
    }
  }

  isoToGround(ix, iy) {
    const a = ix / ISO_X;
    return { x: (a + 2 * iy) / 2, y: (2 * iy - a) / 2 };
  }

  setInsets(insets) {
    this.insets = { ...this.insets, ...insets };
    const usableW = Math.max(280, this.width - this.insets.left - this.insets.right);
    const usableH = Math.max(240, this.height - this.insets.top - this.insets.bottom);
    const narrow = this.width <= 820 || (this.width <= 1000 && this.height <= 560);
    const z = narrow ? clamp(Math.min(usableW / 1150, usableH / 1200), 0.3, 0.62) : clamp(Math.min(usableW / 2460, usableH / 1470), 0.12, 0.58);
    const centerIso = iso(narrow ? 880 : 845, narrow ? 645 : 660, 0);
    this.homeCam = { x: centerIso.x, y: centerIso.y - (narrow ? 10 : 18), zoom: z };
    this.targetCam = { ...this.homeCam };
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    const mobile = this.width < 760;
    const cap = this.maxDprCap || (mobile ? 1.5 : 1.8);
    this.dpr = Math.min(window.devicePixelRatio || 1, cap);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    if (this.minimap) {
      const mr = this.minimap.getBoundingClientRect();
      this.minimap.width = Math.max(1, Math.round(mr.width * this.dpr));
      this.minimap.height = Math.max(1, Math.round(mr.height * this.dpr));
    }
    if (!this._insetsInitialized) {
      this._insetsInitialized = true;
      this.setInsets(this.insets);
    }
  }

  origin() {
    const left = this.insets.left, right = this.insets.right, top = this.insets.top, bottom = this.insets.bottom;
    return {
      x: left + (this.width - left - right) / 2,
      y: top + (this.height - top - bottom) / 2
    };
  }

  clampCamera(cam) {
    cam.zoom = clamp(cam.zoom, 0.12, 5.4);
    cam.x = clamp(cam.x, -900, 1350);
    cam.y = clamp(cam.y, -150, 1850);
  }

  screenFromIso(ix, iy, cam = this.cam) {
    const o = this.origin();
    return { x: (ix - cam.x) * cam.zoom + o.x, y: (iy - cam.y) * cam.zoom + o.y };
  }

  worldToScreen(x, y, z = 0) {
    const p = iso(x, y, z);
    return this.screenFromIso(p.x, p.y);
  }

  resetCamera(instant = false) {
    this.targetCam = { ...this.homeCam };
    if (instant) this.cam = { ...this.homeCam };
  }

  zoomBy(factor) {
    const o = this.origin();
    this.zoomAt(factor, o.x, o.y);
  }

  zoomAt(factor, sx, sy, fromPinch = false) {
    const o = this.origin();
    const oldZ = this.targetCam.zoom;
    const newZ = clamp(oldZ * factor, 0.12, 5.4);
    const wx = this.targetCam.x + (sx - o.x) / oldZ;
    const wy = this.targetCam.y + (sy - o.y) / oldZ;
    this.targetCam.zoom = newZ;
    this.targetCam.x = wx - (sx - o.x) / newZ;
    this.targetCam.y = wy - (sy - o.y) / newZ;
    this.clampCamera(this.targetCam);
    if (fromPinch) {
      this.cam.zoom = this.cam.zoom + (this.targetCam.zoom - this.cam.zoom) * 0.55;
    }
  }

  focusVar(varIndex, zoomLevel) {
    const pos = VAR_ZONE_FOCUS[varIndex] || VAR_ZONE_FOCUS[0];
    const p = iso(pos.x, pos.y, 12);
    this.targetCam.x = p.x;
    this.targetCam.y = p.y - 45;
    this.targetCam.zoom = clamp(zoomLevel || Math.max(0.92, this.cam.zoom * 1.45), 0.75, 2.1);
    this.selectedVar = varIndex;
    this.selectedBuilding = null;
    this.onBuildingClick(null);
    this.clampCamera(this.targetCam);
    this.impacts.push({ type: 'ring', x: pos.x, y: pos.y, color: VARIABLES[varIndex].color, born: this.time, duration: 1.8, radius: 120 });
  }

  setCountry(countryId) {
    this.countryId = countryId;
    this.data = buildWorldData(countryId);
    this.prepareStaticScene();
  }

  setState(state, allocations = state?.allocations || this.allocations) {
    this.state = state;
    this.allocations = { ...allocations };
  }

  setPaused(paused) { this.paused = paused; }
  setLightMode(mode) { this.lightMode = mode; }
  setVisualStyle(style) { this.visualStyle = style; if (style !== 'winter') { for (const t of this.trackPool) t.age = 99; for (const p of this.sprayPool) p.active = false; } }
  setOverlay(overlay) { this.overlay = overlay; }
  setLabelsVisible(value) { this.labelsVisible = value; }

  flashImpact(trace = [], after = null) {
    const sums = Array.from({ length: 8 }, () => 0);
    for (const t of trace) {
      if (t.delta) sums[t.to] += t.delta;
    }
    if (after && this.state) {
      this.state.values.forEach((v, i) => { if (Math.abs(after[i] - v) > Math.abs(sums[i])) sums[i] = after[i] - v; });
    }
    sums.forEach((delta, i) => {
      if (Math.abs(delta) < 0.5) return;
      const pos = VAR_ZONE_FOCUS[i];
      const goodDelta = (i === 2 || i === 5 || i === 6) ? -Math.sign(delta) : Math.sign(delta);
      const color = goodDelta >= 0 ? '#2f9a6e' : '#d45b43';
      this.impacts.push({ type: 'rise', x: pos.x, y: pos.y, z: 75, text: `${delta > 0 ? '+' : ''}${delta} ${VARIABLES[i].short}`, color, born: this.time, duration: 4.2 });
      this.impacts.push({ type: 'ring', x: pos.x, y: pos.y, color, born: this.time, duration: 2.4, radius: 150 });
    });
    for (const key of [0, 1, 3, 4]) {
      const a = this.allocations[key];
      if (a) {
        const pos = VAR_ZONE_FOCUS[key];
        for (let j = 0; j < 5; j++) {
          this.construction.push({ x: pos.x + (j - 2) * 24, y: pos.y + ((j % 2) * 20 - 10), born: this.time + j * 0.08, duration: 5.5 });
        }
      }
    }
  }

  hitBuilding(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left, sy = clientY - rect.top;
    const hallPoly = [[1235, 586], [1545, 586], [1545, 736], [1235, 736]].map(([x, y]) => this.worldToScreen(x, y, 6));
    if (pointInPoly(sx, sy, hallPoly)) return this.hallBuilding || (this.hallBuilding = { type: 'hall', x: 1235, y: 586, w: 310, d: 150, h: 32, varIndex: 1, label: 'Terminal A · Check-in & Gates' });
    for (const b of [...this.data.buildings].reverse()) {
      if (b.varIndex === undefined) continue;
      const corners = [this.worldToScreen(b.x - 6, b.y - 6, b.h), this.worldToScreen(b.x + b.w + 6, b.y - 6, b.h), this.worldToScreen(b.x + b.w + 6, b.y + b.d + 6, b.h), this.worldToScreen(b.x - 6, b.y + b.d + 6, b.h)];
      const groundBottom = this.worldToScreen(b.x + b.w / 2, b.y + b.d / 2, 0);
      const pad = (this.width <= 820 || (this.width <= 1000 && this.height <= 560)) ? 11 : 5;
      const minX = Math.min(...corners.map(c => c.x)) - pad, maxX = Math.max(...corners.map(c => c.x)) + pad;
      const minY = Math.min(...corners.map(c => c.y)) - pad, maxY = Math.max(groundBottom.y, ...corners.map(c => c.y)) + pad;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return b;
    }
    return null;
  }

  hitTest(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left, sy = clientY - rect.top;
    for (const b of this.data.buildings) {
      if (b.varIndex === undefined) continue;
      const corners = [
        this.worldToScreen(b.x - 6, b.y - 6, b.h),
        this.worldToScreen(b.x + b.w + 6, b.y - 6, b.h),
        this.worldToScreen(b.x + b.w + 6, b.y + b.d + 6, b.h),
        this.worldToScreen(b.x - 6, b.y + b.d + 6, b.h)
      ];
      const groundBottom = this.worldToScreen(b.x + b.w / 2, b.y + b.d / 2, 0);
      const minX = Math.min(...corners.map(c => c.x)) - 5, maxX = Math.max(...corners.map(c => c.x)) + 5;
      const minY = Math.min(...corners.map(c => c.y)) - 5, maxY = Math.max(groundBottom.y, ...corners.map(c => c.y)) + 5;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return b.varIndex;
    }
    for (const zone of [...ZONE_SHAPES].reverse()) {
      const poly = zone.poly.map(([x, y]) => this.worldToScreen(x, y, 4));
      if (pointInPoly(sx, sy, poly)) return zone.varIndex;
    }
    return null;
  }

  trackPerformance(frameMs, now) {
    if (document.hidden || frameMs > 250 || frameMs <= 0) return;
    this.perfFrameSum += frameMs;
    this.perfFrameCount += 1;
    const elapsed = now - this.perfWindowStart;
    if (elapsed < 2000) return;
    const avgMs = this.perfFrameSum / Math.max(1, this.perfFrameCount);
    this.perfFrameSum = 0;
    this.perfFrameCount = 0;
    this.perfWindowStart = now;
    if (now - this.lastQualityChange < 10000) return;
    if (avgMs > 25 && this.qualityLevel > 0) {
      this.qualityLevel -= 1;
      this.lastQualityChange = now;
      this.fastWindows = 0;
      this.applyQualityLevel();
    } else if (avgMs < 13.5 && this.qualityLevel < 2) {
      this.fastWindows += 1;
      if (this.fastWindows >= 3 && now - this.lastQualityChange > 20000) {
        this.qualityLevel += 1;
        this.lastQualityChange = now;
        this.fastWindows = 0;
        this.applyQualityLevel();
      }
    } else {
      this.fastWindows = 0;
    }
  }

  applyQualityLevel() {
    const caps = [1.0, 1.2, null];
    const crowds = [0.62, 0.75, 1];
    this.maxDprCap = caps[this.qualityLevel] ?? null;
    this.crowdFactor = crowds[this.qualityLevel] ?? 1;
    this.resize();
  }

  loop(ts) {
    if (this.destroyed) return;
    const rawFrameMs = ts - this.lastTs;
    const dt = Math.min(0.05, Math.max(0.001, rawFrameMs / 1000));
    this.lastTs = ts;
    this.trackPerformance(rawFrameMs, ts);
    const motionDt = this.paused ? 0 : dt * this.speed;
    this.time += motionDt;
    const smooth = 1 - Math.exp(-dt * 10);
    this.cam.x += (this.targetCam.x - this.cam.x) * smooth;
    this.cam.y += (this.targetCam.y - this.cam.y) * smooth;
    this.cam.zoom += (this.targetCam.zoom - this.cam.zoom) * smooth;

    this.updateSmoke(motionDt);
    if (this.visualStyle === 'winter' && motionDt > 0) this.updateWinterEffects(motionDt);
    else this.lastVehPos.clear();
    this.draw(ts / 1000);
    if (this.minimap && this.frameCount % 5 === 0) this.drawMinimap();
    this.frameCount++;
    this.raf = requestAnimationFrame(this.loop);
  }

  values() {
    return this.state ? this.state.values : [1, 9, 13, 4, 9, 20, 23, 0];
  }

  overlayTint(varIndex) {
    if (this.overlay === 'none') return null;
    const v = this.values()[varIndex];
    if (this.overlay === 'pollution' && varIndex !== 2 && varIndex !== 1) return null;
    return TONE_COLORS[toneForValue(varIndex, v)];
  }

  applyCamera(ctx = this.ctx) {
    const o = this.origin();
    const z = this.cam.zoom;
    ctx.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * (o.x - this.cam.x * z), this.dpr * (o.y - this.cam.y * z));
  }

  applyScreen(ctx = this.ctx) {
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  p(x, y, z = 0) { return iso(x, y, z); }

  poly(ctx, pts, fill = null, stroke = null, lineWidth = 1) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }

  line(ctx, pts, color, width = 1, dash = null) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  box(ctx, x, y, z, w, d, h, top = '#f2efe8', left = '#b6b4ac', right = '#d5d2ca', outline = 'rgba(30,40,40,.18)') {
    const a = this.p(x, y, z + h), b = this.p(x + w, y, z + h), c = this.p(x + w, y + d, z + h), dpt = this.p(x, y + d, z + h);
    const a0 = this.p(x, y, z), b0 = this.p(x + w, y, z), c0 = this.p(x + w, y + d, z), d0 = this.p(x, y + d, z);
    this.poly(ctx, [b, c, c0, b0], left, outline, 0.55);
    this.poly(ctx, [dpt, c, c0, d0], right, outline, 0.55);
    this.poly(ctx, [a, b, c, dpt], top, outline, 0.55);
  }

  wedgeRoof(ctx, x, y, z, w, d, rise, top, side) {
    const a = this.p(x, y, z), b = this.p(x + w, y, z), c = this.p(x + w, y + d, z), dp = this.p(x, y + d, z);
    const r0 = this.p(x, y + d * 0.5, z + rise), r1 = this.p(x + w, y + d * 0.5, z + rise);
    this.poly(ctx, [dp, c, r1, r0], side, 'rgba(20,30,30,.25)', 0.6);
    this.poly(ctx, [a, b, r1, r0], top, 'rgba(20,30,30,.2)', 0.6);
  }

  cylinder(ctx, x, y, z, r, h, color, topColor = null, ellipseRatio = 0.5) {
    const base = this.p(x, y, z), top = this.p(x, y, z + h);
    const g = ctx.createLinearGradient(base.x - r, 0, base.x + r, 0);
    g.addColorStop(0, shade(color, 0.76));
    g.addColorStop(0.35, color);
    g.addColorStop(0.75, shade(color, 1.08));
    g.addColorStop(1, shade(color, 0.72));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(top.x - r, top.y);
    ctx.lineTo(base.x - r, base.y);
    ctx.ellipse(base.x, base.y, r, r * ellipseRatio, 0, Math.PI, 0, true);
    ctx.lineTo(top.x + r, top.y);
    ctx.ellipse(top.x, top.y, r, r * ellipseRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = topColor || shade(color, 1.18);
    ctx.beginPath();
    ctx.ellipse(top.x, top.y, r, r * ellipseRatio, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  flatPoly(ctx, poly, z, fill, side = null, thickness = 4, stroke = null) {
    if (side) {
      const low = poly.map(([x, y]) => this.p(x, y, z - thickness));
      const high = poly.map(([x, y]) => this.p(x, y, z));
      for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length;
        if (low[i].y + low[j].y < high[i].y + high[j].y + 2) continue;
        this.poly(ctx, [high[i], high[j], low[j], low[i]], side);
      }
    }
    this.poly(ctx, poly.map(([x, y]) => this.p(x, y, z)), fill, stroke, 0.8);
  }

  traceSmoothIsland(ctx, poly, offsetY = 0) {
    const pts = poly.map(([x, y]) => { const q = iso(x, y, 0); return { x: q.x, y: q.y + offsetY }; });
    const last = pts[pts.length - 1], first = pts[0];
    ctx.beginPath();
    ctx.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2);
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i], next = pts[(i + 1) % pts.length];
      ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + next.x) / 2, (cur.y + next.y) / 2);
    }
    ctx.closePath();
  }

  drawGround(ctx) {
    const v = this.values();
    const env = v[2], san = v[0], prod = v[1], lq = v[4];
    this.applyScreen(ctx);
    const skyColors = this.lightMode === 'night' ? ['#1a2d3b', '#2a4553'] : this.lightMode === 'sunset' ? ['#d8c5b5', '#a9bcc2'] : ['#cddbe0', '#b5ccd2'];
    const g = ctx.createLinearGradient(0, 0, this.width, this.height);
    g.addColorStop(0, skyColors[0]); g.addColorStop(1, skyColors[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.width, this.height);

    this.applyCamera(ctx);
    const o = this.origin(), z = this.cam.zoom;
    const minX = this.cam.x - o.x / z - 350, maxX = this.cam.x + (this.width - o.x) / z + 350;
    const minY = this.cam.y - o.y / z - 350, maxY = this.cam.y + (this.height - o.y) / z + 350;

    ctx.save();
    ctx.strokeStyle = this.lightMode === 'night' ? 'rgba(110,190,198,.08)' : 'rgba(255,255,255,.18)';
    ctx.lineWidth = 1.1 / z;
    for (let k = -20; k <= 48; k++) {
      const x0 = k * 80, y0 = -400, x1 = k * 80 - 2500, y1 = 2100;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + 2500, y0 + 2500); ctx.stroke();
    }
    ctx.strokeStyle = this.lightMode === 'night' ? 'rgba(150,220,230,.12)' : 'rgba(255,255,255,.34)';
    ctx.lineWidth = 1.5 / z;
    const waveStart = Math.floor(minX / 110) * 110;
    for (let wx = waveStart; wx < maxX; wx += 110) {
      for (let wy = Math.floor(minY / 95) * 95; wy < maxY; wy += 95) {
        const n = Math.sin(wx * 0.031 + wy * 0.017);
        if (n < -0.15) continue;
        const shift = (this.time * 9 + n * 20) % 40;
        ctx.beginPath();
        ctx.moveTo(wx + shift, wy);
        ctx.quadraticCurveTo(wx + shift + 9, wy - 3, wx + shift + 20, wy);
        ctx.stroke();
      }
    }
    ctx.restore();

    this.traceSmoothIsland(ctx, ISLAND_POLY, 38);
    ctx.fillStyle = this.lightMode === 'night' ? '#3a4852' : '#8f99a6';
    ctx.fill();
    this.traceSmoothIsland(ctx, ISLAND_POLY, 25);
    ctx.fillStyle = this.lightMode === 'night' ? '#53616b' : '#bcc3cd';
    ctx.fill();
    this.traceSmoothIsland(ctx, ISLAND_POLY, 12);
    ctx.fillStyle = '#e4e7ec';
    ctx.fill();

    const landGrad = ctx.createLinearGradient(-300, 200, 1500, 1500);
    if (this.lightMode === 'night') {
      landGrad.addColorStop(0, '#466453'); landGrad.addColorStop(1, '#364f46');
    } else {
      const stress = clamp(env / 30, 0, 1) * 0.45;
      landGrad.addColorStop(0, mixHex('#eceef2', '#ded8ca', stress * 0.5));
      landGrad.addColorStop(1, mixHex('#dfe3e9', '#d3cfc4', stress * 0.5));
    }
    this.traceSmoothIsland(ctx, ISLAND_POLY, 0);
    ctx.strokeStyle = '#f8f9fb';
    ctx.lineWidth = 15;
    ctx.stroke();
    ctx.fillStyle = landGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(39,80,72,.35)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    this.traceSmoothIsland(ctx, ISLAND_POLY, 42);
    ctx.strokeStyle = 'rgba(255,255,255,.32)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([24, 40]);
    ctx.lineDashOffset = -this.time * 8;
    ctx.stroke();
    ctx.setLineDash([]);

    for (const pad of this.data.districtPads) {
      const tint = this.overlay === 'quality' || this.overlay === 'pollution' ? this.overlayTint(pad.varIndex) : null;
      const modelPad = mixHex(pad.fill, '#e8eaef', 0.58);
      const fill = tint ? mixHex(modelPad, tint, 0.28) : (this.lightMode === 'night' ? shade(modelPad, 0.5) : modelPad);
      this.flatPoly(ctx, pad.poly, 3, fill, pad.edge, 3, 'rgba(55,60,52,.22)');
    }

    this.drawFields(ctx, env, san, prod);
    this.drawUtilityLines(ctx);
    this.drawRiver(ctx, env);
    this.drawRoads(ctx);
    this.drawRail(ctx);
    this.drawRunway(ctx);
    this.drawCampusGrounds(ctx);
    drawArchitecturalGroundDetails(ctx, this);
    this.drawGroundStyleEffects(ctx);

    for (const zone of ZONE_SHAPES) {
      const active = zone.varIndex === this.hoveredVar || zone.varIndex === this.selectedVar;
      const overlayActive = (this.overlay === 'quality' || this.overlay === 'pollution') && this.overlayTint(zone.varIndex);
      if (active || overlayActive) {
        const color = VARIABLES[zone.varIndex].color;
        const pts = zone.poly.map(([x, y]) => this.p(x, y, 5));
        ctx.save();
        ctx.globalAlpha = active ? 0.18 : 0.1;
        this.poly(ctx, pts, overlayActive ? this.overlayTint(zone.varIndex) : color);
        ctx.globalAlpha = active ? 0.9 : 0.35;
        ctx.strokeStyle = color;
        ctx.lineWidth = (active ? 2.4 : 1.4) / z;
        ctx.setLineDash(active ? [10 / z, 6 / z] : []);
        ctx.lineDashOffset = -this.time * 18;
        ctx.stroke();
        ctx.restore();
      }
    }

    this.drawDraftSignals(ctx);
  }

  drawFields(ctx, env, san, prod) {
    const drought = env > 22 ? clamp((env - 22) / 8, 0, 1) : 0;
    for (let f = 0; f < this.data.fields.length; f++) {
      const field = this.data.fields[f];
      const poly = [[field.x, field.y], [field.x + field.w, field.y], [field.x + field.w, field.y + field.d], [field.x, field.y + field.d]];
      this.flatPoly(ctx, poly, 3.5, mixHex(field.crop, '#a78d63', drought), '#9c8d62', 2);
      const rows = Math.floor(field.d / 8);
      for (let r = 1; r < rows; r++) {
        const y = field.y + r * 8;
        this.line(ctx, [this.p(field.x + 4, y, 4), this.p(field.x + field.w - 4, y, 4)], r % 2 ? 'rgba(63,85,37,.3)' : 'rgba(244,232,162,.28)', 1.6);
      }
      if (san >= 12) {
        this.line(ctx, [this.p(field.x, field.y, 5), this.p(field.x + field.w, field.y, 5)], '#3e7b4d', 3.2);
      }
    }

    const activeSprinklers = clamp(Math.round(san / 5), 1, 4);
    for (let i = 0; i < activeSprinklers; i++) {
      const sx = 170 + (i % 2) * 130, sy = 690 + Math.floor(i / 2) * 145;
      const p = this.p(sx, sy, 18);
      ctx.strokeStyle = 'rgba(150,215,235,.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let k = -3; k <= 3; k++) {
        const ang = this.time * 1.5 + i + k * 0.22;
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(ang) * 22, p.y + Math.sin(ang) * 9);
      }
      ctx.stroke();
    }

    const cows = Math.round(5 + prod * 0.45);
    for (let i = 0; i < cows; i++) {
      const cx = 142 + ((i * 37) % 135), cy = 880 + ((i * 23) % 65);
      const p = this.p(cx, cy, 5);
      ctx.fillStyle = 'rgba(30,40,30,.22)';
      ctx.beginPath(); ctx.ellipse(p.x + 1.5, p.y + 2, 4, 2, 0, 0, 6.28); ctx.fill();
      this.box(ctx, cx - 3, cy - 1.5, 3, 6, 3, 3.5, '#f2efe6', '#c7c2b8', '#dedbd1', null);
    }
  }

  riverPolygon(width) {
    const pts = this.data.preppedRiver.pts;
    const left = [], right = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      left.push(this.p(pts[i].x + nx * width, pts[i].y + ny * width, 4));
      right.push(this.p(pts[i].x - nx * width, pts[i].y - ny * width, 4));
    }
    return [...left, ...right.reverse()];
  }

  drawRiver(ctx, env) {
    const waterColor = env < 10 ? mixHex('#50a4b5', '#5b99a6', env / 10) : mixHex('#5b99a6', '#85664c', (env - 10) / 19);
    this.poly(ctx, this.riverPolygon(26), '#d9cfb0');
    this.poly(ctx, this.riverPolygon(22), waterColor);
    this.poly(ctx, this.riverPolygon(9), 'rgba(185,229,233,.2)');

    const prep = this.data.preppedRiver;
    for (let i = 0; i < 26; i++) {
      const d = (i * 57 + this.time * 19) % prep.total;
      const pos = samplePolyline(prep, d, Math.sin(i * 2.3) * 9);
      const p = this.p(pos.x, pos.y, 5);
      const q = this.p(pos.x + pos.dx * 8, pos.y + pos.dy * 8, 5);
      this.line(ctx, [p, q], 'rgba(235,252,250,.55)', 1.2);
    }

    for (const br of [{ x: 455, y: 492, w: 88, d: 23 }, { x: 475, y: 910, w: 86, d: 22 }]) {
      this.box(ctx, br.x, br.y, 4, br.w, br.d, 9, '#e8e1d0', '#a8a294', '#cbc4b3');
      this.line(ctx, [this.p(br.x + 3, br.y + 3, 14), this.p(br.x + br.w - 3, br.y + 3, 14)], '#5a6568', 1.4);
      this.line(ctx, [this.p(br.x + 3, br.y + br.d - 3, 14), this.p(br.x + br.w - 3, br.y + br.d - 3, 14)], '#5a6568', 1.4);
      for (let x = br.x + 6; x < br.x + br.w - 4; x += 10) {
        this.box(ctx, x, br.y + 1, 13, 1.4, 1.4, 4, '#f7f3e8', '#aaa', '#ddd', null);
      }
    }

    const prepBarges = prep;
    for (let i = 0; i < 3; i++) {
      const d = (this.time * 14 + i * prepBarges.total / 3) % prepBarges.total;
      const pos = samplePolyline(prepBarges, d, 0);
      const a = this.p(pos.x - pos.dx * 11, pos.y - pos.dy * 11, 5);
      const b = this.p(pos.x + pos.dx * 11, pos.y + pos.dy * 11, 5);
      this.line(ctx, [a, b], '#6f4e3c', 8);
      this.line(ctx, [a, b], '#a84d37', 6);
      this.line(ctx, [this.p(pos.x - pos.dx * 15, pos.y - pos.dy * 15, 5), a], 'rgba(255,255,255,.45)', 1.4);
    }
  }

  traceRoadLine(ctx, road) {
    const pts = road.points.map(([x, y]) => this.p(x, y, 6));
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  }

  drawRoads(ctx) {
    const night = this.lightMode === 'night';
    for (const road of this.data.preppedRoads) {
      if (road.closed) {
        const pts = [...road.points, road.points[0]].map(([x, y]) => this.p(x, y, 6));
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = night ? '#b7b5a5' : '#f7f8fa'; ctx.lineWidth = road.width + 5; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.strokeStyle = night ? '#29363b' : '#858b92'; ctx.lineWidth = road.width; ctx.stroke();
      } else {
        this.traceRoadLine(ctx, road);
        ctx.strokeStyle = night ? '#b7b5a5' : '#f7f8fa'; ctx.lineWidth = road.width + 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
        this.traceRoadLine(ctx, road);
        ctx.strokeStyle = night ? '#29363b' : '#858b92'; ctx.lineWidth = road.width; ctx.stroke();
      }
    }
    ctx.save();
    ctx.strokeStyle = night ? 'rgba(255,214,112,.55)' : 'rgba(248,249,251,.9)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([7, 10]);
    for (const road of this.data.preppedRoads) {
      if (road.closed) {
        const pts = [...road.points, road.points[0]].map(([x, y]) => this.p(x, y, 6.5));
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
      } else {
        this.traceRoadLine(ctx, road);
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = night ? 'rgba(255,214,112,.55)' : 'rgba(248,249,251,.9)';
        ctx.stroke();
      }
    }
    ctx.restore();

    if (this.cam.zoom > 1.05) {
      const lamps = [];
      for (const road of this.data.preppedRoads.slice(0, 7)) {
        for (let d = 20; d < road.prep.total; d += 55) {
          const p = samplePolyline(road.prep, d, road.width * 0.5 + 2);
          lamps.push(p);
        }
      }
      for (const l of lamps) {
        const base = this.p(l.x, l.y, 5), top = this.p(l.x, l.y, 20);
        this.line(ctx, [base, top], night ? '#68787d' : '#6b7474', 1.1);
        ctx.fillStyle = night ? '#ffe596' : '#f4efe3';
        ctx.beginPath(); ctx.arc(top.x, top.y, night ? 2.5 : 1.5, 0, 6.28); ctx.fill();
      }
    }
  }

  drawRail(ctx) {
    const road = { points: [...this.data.preppedRail.pts.map(p => [p.x, p.y]), [this.data.preppedRail.pts[0].x, this.data.preppedRail.pts[0].y]] };
    this.traceRoadLine(ctx, road);
    ctx.strokeStyle = '#7a7770'; ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.stroke();
    this.traceRoadLine(ctx, road);
    ctx.strokeStyle = '#4b4f50'; ctx.lineWidth = 9; ctx.stroke();
    if (this.cam.zoom > 0.34) {
      ctx.strokeStyle = '#b8ad96'; ctx.lineWidth = 2.6;
      for (let d = 0; d < this.data.preppedRail.total; d += 9) {
        const p = samplePolyline(this.data.preppedRail, d, 0);
        this.line(ctx, [this.p(p.x - p.dy * 4.5, p.y + p.dx * 4.5, 7), this.p(p.x + p.dy * 4.5, p.y - p.dx * 4.5, 7)], '#b8ad96', 2.2);
      }
    }
    const aOff = [], bOff = [];
    for (const p of road.points) { aOff.push(this.p(p[0], p[1] - 2.7, 7.5)); bOff.push(this.p(p[0], p[1] + 2.7, 7.5)); }
    this.line(ctx, aOff, '#d7dddd', 1.1);
    this.line(ctx, bOff, '#d7dddd', 1.1);
  }

  drawRunway(ctx) {
    this.flatPoly(ctx, [[1218, 892], [1562, 892], [1562, 944], [1218, 944]], 5, '#555d63', '#41484d', 3);
    this.flatPoly(ctx, [[1235, 852], [1545, 852], [1545, 878], [1235, 878]], 5, '#7c8489', '#626a6f', 2);
    for (const x of [1270, 1385, 1505]) {
      this.flatPoly(ctx, [[x, 872], [x + 18, 872], [x + 18, 895], [x, 895]], 5, '#7c8489');
      this.line(ctx, [this.p(x + 9, 874, 6), this.p(x + 9, 893, 6)], '#ead044', 1.7);
    }
    this.flatPoly(ctx, [[1245, 738], [1545, 738], [1545, 846], [1245, 846]], 4.5, '#aeb2b4', '#8f9598', 2);
    for (let x = 1255; x < 1550; x += 22) this.line(ctx, [this.p(x, 918, 6), this.p(x + 12, 918, 6)], '#f5f5f1', 2.4);
    for (let i = 0; i < 7; i++) {
      const y = 896 + i * 6.5;
      this.line(ctx, [this.p(1230, y, 6), this.p(1247, y, 6)], '#f5f4ef', 3);
      this.line(ctx, [this.p(1533, y, 6), this.p(1552, y, 6)], '#f5f4ef', 3);
    }
    for (let i = 0; i < 14; i++) {
      const x = 1558 + i * 12;
      const blink = Math.floor(this.time * 10 - i * 1.4) % 14 === 0;
      const lp = this.p(x, 918, 6);
      ctx.fillStyle = blink ? '#fff8c8' : 'rgba(255,241,188,.65)';
      ctx.beginPath(); ctx.arc(lp.x, lp.y, blink ? 2.6 : 1.4, 0, 6.28); ctx.fill();
    }
    for (let x = 1226; x <= 1556; x += 18) {
      for (const y of [892, 944]) {
        const p = this.p(x, y, 7);
        ctx.fillStyle = this.lightMode === 'night' ? '#ffd86b' : 'rgba(255,246,205,.85)';
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.35, 0, 6.28); ctx.fill();
      }
    }
    this.applyScreen(ctx);
    ctx.save();
    ctx.font = '700 13px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(248,248,244,.9)'; ctx.textAlign = 'center';
    const n1 = this.worldToScreen(1262, 918, 6), n2 = this.worldToScreen(1518, 918, 6);
    ctx.save(); ctx.translate(n1.x, n1.y); ctx.rotate(Math.atan2(0.5, ISO_X)); ctx.scale(1, 0.65); ctx.fillText('07', 0, 4); ctx.restore();
    ctx.save(); ctx.translate(n2.x, n2.y); ctx.rotate(Math.atan2(0.5, ISO_X)); ctx.scale(1, 0.65); ctx.fillText('25', 0, 4); ctx.restore();
    ctx.restore();
    this.applyCamera(ctx);
  }

  drawCampusGrounds(ctx) {
    this.flatPoly(ctx, [[675, 245], [785, 245], [785, 305], [675, 305]], 4, '#a5b98c', '#8da379', 2);
    for (let i = 0; i < 4; i++) {
      this.line(ctx, [this.p(680, 254 + i * 13, 5), this.p(780, 254 + i * 13, 5)], 'rgba(250,248,236,.75)', 1.2);
    }
    this.flatPoly(ctx, [[842, 335], [932, 335], [932, 392], [842, 392]], 4, '#b96549', '#8f4b37', 2);
    this.line(ctx, [this.p(887, 338, 5), this.p(887, 389, 5)], 'rgba(255,255,255,.7)', 1.2);
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.2;
    const mid = this.p(887, 363, 5);
    ctx.beginPath(); ctx.ellipse(mid.x, mid.y, 9, 5, 0, 0, 6.28); ctx.stroke();

    this.flatPoly(ctx, [[480, 575], [710, 575], [710, 698], [480, 698]], 4.5, '#e8dfcb', '#cbbfa4', 2);
    const f = this.p(585, 642, 6);
    ctx.fillStyle = '#dcd8ca'; ctx.beginPath(); ctx.ellipse(f.x, f.y, 21, 10, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#5ca9b8'; ctx.beginPath(); ctx.ellipse(f.x, f.y - 1, 16, 7.5, 0, 0, 6.28); ctx.fill();
    this.cylinder(ctx, 585, 642, 6, 4, 12, '#e5dfd1');
    const jetH = 12 + Math.sin(this.time * 4) * 2;
    this.line(ctx, [this.p(585, 642, 18), this.p(585, 642, 18 + jetH)], 'rgba(225,250,255,.8)', 2);
  }

  drawUtilityLines(ctx) {
    const pipeRuns = [
      [[1014, 256, 15], [1092, 256, 15], [1108, 230, 26]],
      [[1194, 262, 15], [1252, 262, 15], [1262, 238, 26]],
      [[1398, 430, 13], [1462, 430, 13]]
    ];
    for (const run of pipeRuns) {
      this.line(ctx, run.map(([x, y, z]) => this.p(x, y, z)), '#7e8b8c', 3.2);
      this.line(ctx, run.map(([x, y, z]) => this.p(x, y, z + 1)), '#d7ad47', 1.1);
    }
    for (let x = 1015; x < 1090; x += 15) {
      this.line(ctx, [this.p(x, 256, 4), this.p(x, 256, 15)], '#687475', 1.2);
    }
    for (let i = 0; i < 14; i++) {
      const x = 1380 + (i % 7) * 14, y = 522 + Math.floor(i / 7) * 18;
      this.line(ctx, [this.p(x, y, 4), this.p(x + 10, y, 4)], 'rgba(246,221,125,.55)', 1.1);
    }
  }

  drawDraftSignals(ctx) {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
    for (const key of [0, 1, 3, 4]) {
      const alloc = Number(this.allocations[key] || 0);
      if (!alloc) continue;
      const pos = VAR_ZONE_FOCUS[key];
      const p = this.p(pos.x, pos.y, 12);
      const r = 58 + pulse * 18;
      ctx.save();
      ctx.strokeStyle = alloc > 0 ? 'rgba(230,159,47,.95)' : 'rgba(62,143,164,.95)';
      ctx.fillStyle = alloc > 0 ? 'rgba(240,175,63,.11)' : 'rgba(62,143,164,.12)';
      ctx.lineWidth = 2.5 / this.cam.zoom;
      ctx.setLineDash([8 / this.cam.zoom, 6 / this.cam.zoom]);
      ctx.lineDashOffset = -this.time * 24;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.55, 0, 0, 6.28); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  updateSmoke(dt) {
    if (dt <= 0) return;
    const v = this.values();
    const prodFactor = clamp(v[1] / 20, 0.08, 1.6);
    const cleanFactor = clamp(1.2 - v[0] / 34, 0.25, 1.2);
    const smokeScale = this.qualityLevel === 0 ? 0.45 : this.qualityLevel === 1 ? 0.72 : 1;
    this.smokeBudget += dt * (22 * prodFactor * cleanFactor) * smokeScale;
    const sources = [];
    for (const b of this.data.buildings) {
      if (!b.chimneys || !b.chimneys.length) continue;
      for (let i = 0; i < b.chimneys.length; i++) {
        if (i < Math.ceil(b.chimneys.length * clamp(v[1] / 22, 0.3, 1))) sources.push(b.chimneys[i]);
      }
    }
    while (this.smokeBudget >= 1 && sources.length) {
      this.smokeBudget -= 1;
      const p = this.smoke.find(s => !s.active);
      if (!p) break;
      const src = sources[Math.floor((this.time * 17 + this.smokeBudget * 13) % sources.length)];
      p.active = true; p.x = src.x; p.y = src.y; p.z = src.z;
      p.vx = 5 + v[2] * 0.18; p.vy = -2 + Math.sin(this.time) * 1.2; p.vz = 14 + (this.time % 5);
      p.age = 0; p.life = 5.5 + (v[2] * 0.12); p.size = 7 + v[1] * 0.18; p.shade = Math.random();
    }
    for (const p of this.smoke) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vz *= 0.994;
    }
  }

  drawSmoke(ctx) {
    const v = this.values();
    this.applyCamera(ctx);
    for (const p of this.smoke) {
      if (!p.active) continue;
      const k = p.age / p.life;
      const pos = this.p(p.x, p.y, p.z);
      const r = p.size * (0.6 + k * 1.5);
      const base = v[2] > 15 ? '#5d5c55' : v[0] > 15 ? '#e5ebe7' : '#a7aba6';
      ctx.fillStyle = mixHex(base, '#d9dedb', p.shade * 0.45);
      ctx.globalAlpha = (1 - k) * (0.42 + clamp(v[2] / 60, 0, 0.25));
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, 6.28);
      ctx.arc(pos.x + r * 0.6, pos.y - r * 0.2, r * 0.72, 0, 6.28);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (v[2] > 14) {
      this.applyScreen(ctx);
      const alpha = clamp((v[2] - 14) / 35, 0, 0.22);
      const grad = ctx.createRadialGradient(this.width * 0.5, this.height * 0.42, this.width * 0.12, this.width * 0.5, this.height * 0.45, this.width * 0.7);
      grad.addColorStop(0, `rgba(176,158,113,${alpha * 0.65})`);
      grad.addColorStop(1, `rgba(126,117,91,${alpha})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
      this.applyCamera(ctx);
    }
  }

  drawWindows(ctx, b, rows = 3, cols = 5, startH = 0.18) {
    if (this.cam.zoom < 0.46) return;
    const pal = b.palette;
    const night = this.lightMode === 'night';
    const grime = clamp((this.values()[2] - 14) / 24, 0, 0.45);
    const glass = night ? '#ffd977' : mixHex('#577c8c', '#6a7067', grime);
    const colsClamped = Math.min(cols, 7), rowsClamped = Math.min(rows, 6);
    const ch = b.h * 0.115, cwX = b.w / (colsClamped * 2.2), cwY = b.d / (colsClamped * 2.2);
    for (let r = 0; r < rowsClamped; r++) {
      const z0 = b.h * (startH + r * (0.7 / Math.max(1, rowsClamped)));
      for (let c = 0; c < colsClamped; c++) {
        const hash = ((b.seed * 31 + r * 17 + c * 13) % 11) / 11;
        const lit = night ? hash > 0.34 : true;
        const color = lit ? (night && hash > 0.72 ? '#ffe9ad' : glass) : '#354b56';
        const ux0 = (c + 0.55) / (colsClamped + 0.2), ux1 = ux0 + cwX / b.w;
        const yFace = b.y + b.d + 0.15;
        this.poly(ctx, [this.p(b.x + b.w * ux0, yFace, z0), this.p(b.x + b.w * ux1, yFace, z0), this.p(b.x + b.w * ux1, yFace, z0 + ch), this.p(b.x + b.w * ux0, yFace, z0 + ch)], color);
        const uy0 = (c + 0.55) / (colsClamped + 0.2), uy1 = Math.min(0.92, uy0 + cwY / b.d);
        const xFace = b.x + b.w + 0.15;
        this.poly(ctx, [this.p(xFace, b.y + b.d * uy0, z0), this.p(xFace, b.y + b.d * uy1, z0), this.p(xFace, b.y + b.d * uy1, z0 + ch), this.p(xFace, b.y + b.d * uy0, z0 + ch)], night && !lit ? '#2f414b' : shade(pal.left, 0.72));
      }
    }
  }

  roofSolar(ctx, x, y, z, w, d, cols = 4) {
    for (let i = 0; i < cols; i++) {
      const px = x + 8 + i * ((w - 16) / cols);
      this.box(ctx, px, y + d * 0.22, z + 0.5, Math.max(6, (w - 24) / cols - 2), d * 0.5, 1.6, '#244f6d', '#3d647a', '#35647e', 'rgba(220,240,245,.4)');
    }
  }

  drawBuilding(ctx, b) {
    drawArchitecturalBuilding(ctx, this, b);
    if (this.visualStyle === 'winter') this.drawRoofSnow(ctx, b);
    else this.drawRooftopGarden(ctx, b);
  }

  drawRoofSnow(ctx, b) {
    if (b.w < 12 || b.d < 12 || this.getCutawayOpen(b) > 0.35) return;
    const inset = 2.5;
    const poly = [[b.x + inset, b.y + inset], [b.x + b.w - inset, b.y + inset], [b.x + b.w - inset, b.y + b.d - inset], [b.x + inset, b.y + b.d - inset]];
    ctx.save();
    this.flatPoly(ctx, poly, b.h + 2.4, '#ffffff', '#cbdaf0', 2.5, 'rgba(180,200,225,.5)');
    ctx.restore();
  }

  drawRooftopGarden(ctx, b) {
    const v = this.values();
    if (v[0] < 14 || b.w < 18 || b.d < 18) return;
    const skipTypes = ['tower', 'dome', 'hangar', 'silo', 'greenhouse', 'barn', 'monitor'];
    if (skipTypes.includes(b.type)) return;
    const open = this.getCutawayOpen(b);
    if (open > 0.35) return;
    const hash = Math.abs(Math.round(b.x * 13 + b.y * 7)) % 26;
    if (v[0] < 14 + hash * 0.5) return;
    const z = b.h + 1.4;
    const inset = 4;
    const poly = [[b.x + inset, b.y + inset], [b.x + b.w - inset, b.y + inset], [b.x + b.w - inset, b.y + b.d - inset], [b.x + inset, b.y + b.d - inset]];
    ctx.save();
    ctx.globalAlpha = 0.88;
    this.flatPoly(ctx, poly, z, '#88b97c', '#6e9e64', 1.5, 'rgba(55,100,58,.35)');
    const spots = [[0.25, 0.3], [0.68, 0.28], [0.35, 0.72], [0.74, 0.68]];
    for (let i = 0; i < spots.length; i++) {
      const tx = b.x + inset + (b.w - inset * 2) * spots[i][0];
      const ty = b.y + inset + (b.d - inset * 2) * spots[i][1];
      const c = this.p(tx, ty, z + 3.5 + (i % 2));
      ctx.fillStyle = i % 2 ? '#6fa368' : '#5b9459';
      ctx.beginPath();
      ctx.arc(c.x, c.y, clamp(this.cam.zoom * 4.5, 2.2, 7), 0, 6.28);
      ctx.fill();
    }
    ctx.restore();
  }

  drawOutdoorLife(ctx, v) {
    if (v[4] < 12 || !this.data.peoplePaths?.length) return;
    const rich = clamp((v[4] - 11) / 12, 0, 1);
    const spots = Math.round(8 + rich * 22);
    ctx.save();
    this.applyCamera(ctx);
    for (let i = 0; i < spots; i++) {
      const prep = this.data.peoplePaths[(i * 7) % this.data.peoplePaths.length];
      const pos = samplePolyline(prep, (i * 97.3 + this.time * 2.1 * (i % 2 ? 1 : -1)) % prep.total, (i % 3 - 1) * 3);
      this.drawPerson(ctx, pos.x, pos.y, i * 1.7 + this.time * 1.5, i % 3 === 0 ? '#d88b3a' : i % 3 === 1 ? '#4a8fa8' : '#c95d5a', i % 2 ? '#e5b994' : '#c98d63', 0.95);
      if (i % 5 === 0) {
        const tab = this.p(pos.x + 8, pos.y + 5, 6);
        ctx.fillStyle = '#f3ede0';
        ctx.strokeStyle = 'rgba(80,95,95,.35)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(tab.x, tab.y, clamp(this.cam.zoom * 5, 2, 8), 0, 6.28);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e2b34f';
        const top = this.p(pos.x + 8, pos.y + 5, 16);
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(tab.x - 5 * this.cam.zoom, tab.y - 2 * this.cam.zoom);
        ctx.lineTo(tab.x + 5 * this.cam.zoom, tab.y - 2 * this.cam.zoom);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawWeatherEffects(ctx) {
    const v = this.values();
    this.applyScreen(ctx);
    const ctx2 = ctx;
    if (v[2] >= 18 && this.lightMode !== 'night' && this.visualStyle !== 'winter') {
      const haze = clamp((v[2] - 16) / 30, 0, 0.18);
      const o = this.origin();
      const grad = ctx2.createRadialGradient(o.x, o.y, this.height * 0.1, o.x, o.y, Math.max(this.width, this.height) * 0.62);
      grad.addColorStop(0, `rgba(146,136,112,${haze})`);
      grad.addColorStop(1, `rgba(146,136,112,${haze * 0.35})`);
      ctx2.fillStyle = grad;
      ctx2.fillRect(0, 0, this.width, this.height);
    }
    if (this.state && (this.state.heatwaveUntilRound || 0) >= (this.state.round || 1)) {
      ctx2.fillStyle = 'rgba(236,148,46,.11)';
      ctx2.fillRect(0, 0, this.width, this.height);
    }
    if (this.lightMode === 'sunset' && (this.visualStyle === 'atmosphere' || this.visualStyle === 'winter')) {
      const gradSun = ctx2.createRadialGradient(this.width * 0.12, this.height * 0.22, 10, this.width * 0.12, this.height * 0.22, this.width * 0.85);
      gradSun.addColorStop(0, 'rgba(255,178,92,0.16)');
      gradSun.addColorStop(0.55, 'rgba(255,168,96,0.05)');
      gradSun.addColorStop(1, 'rgba(255,168,96,0)');
      ctx2.globalCompositeOperation = 'screen';
      ctx2.fillStyle = gradSun;
      ctx2.fillRect(0, 0, this.width, this.height);
      ctx2.globalCompositeOperation = 'source-over';
    }
  }

  buildNoisePattern() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 160; c.height = 160;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(160, 160);
    let seed = 987654321 >>> 0;
    for (let i = 0; i < 160 * 160; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = seed >>> 24;
      const idx = i * 4;
      if (v < 128) {
        img.data[idx] = 46; img.data[idx + 1] = 64; img.data[idx + 2] = 58;
        img.data[idx + 3] = Math.round((128 - v) * 0.26);
      } else {
        img.data[idx] = 255; img.data[idx + 1] = 255; img.data[idx + 2] = 255;
        img.data[idx + 3] = Math.round((v - 128) * 0.22);
      }
    }
    ctx.putImageData(img, 0, 0);
    return this.ctx.createPattern(c, 'repeat');
  }

  buildShadowSprite() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(14,28,34,0.85)');
    g.addColorStop(0.55, 'rgba(14,28,34,0.4)');
    g.addColorStop(1, 'rgba(14,28,34,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return c;
  }

  drawWinterSnowBase(ctx) {
    ctx.save();
    this.traceSmoothIsland(ctx, ISLAND_POLY, 0);
    ctx.clip();
    ctx.fillStyle = this.lightMode === 'night' ? '#5b7194' : '#f2f7fe';
    ctx.fillRect(-900, -900, 3800, 3800);
    if (this.noisePattern) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = this.noisePattern;
      ctx.fillRect(-900, -900, 3800, 3800);
    }
    ctx.restore();
  }

  getCachedShadowHulls() {
    const key = `${this.countryId}:${this.lightMode}`;
    if (this._shadowCache.key !== key) {
      const sun = getSunSettings(this.lightMode);
      const hulls = [];
      for (const b of this.data.buildings) {
        if (b.w < 16 || b.d < 16) continue;
        hulls.push(computeBuildingShadowPoly(b, 5.2, sun).hull);
      }
      this._shadowCache = { key, items: hulls, sun };
    }
    return this._shadowCache;
  }

  drawGroundStyleEffects(ctx) {
    const winter = this.visualStyle === 'winter';
    const sun = getSunSettings(this.lightMode);

    if (winter) {
      this.drawWinterSnowBase(ctx);
      this.drawRoads(ctx);
    }

    // Procedural ground grain clipped to island land
    if (this.noisePattern) {
      ctx.save();
      this.traceSmoothIsland(ctx, ISLAND_POLY, 0);
      ctx.clip();
      ctx.globalAlpha = winter ? 0.4 : 0.75;
      ctx.fillStyle = this.noisePattern;
      ctx.fillRect(-900, -900, 3800, 3800);
      ctx.restore();
    }

    // Frost dust on fields in winter (roads stay clear on top of base snow)
    if (winter && this.data.fields) {
      ctx.save();
      ctx.globalAlpha = this.lightMode === 'night' ? 0.22 : 0.48;
      for (const f of this.data.fields) {
        this.flatPoly(ctx, [[f.x + 1, f.y + 1], [f.x + f.w - 1, f.y + 1], [f.x + f.w - 1, f.y + f.d - 1], [f.x + 1, f.y + f.d - 1]], 4.4, '#eef5ff');
      }
      ctx.restore();
    }

    // Building directional shadow hulls + soft contact AO sprites
    const cache = this.getCachedShadowHulls();
    ctx.save();
    ctx.fillStyle = winter ? (this.lightMode === 'night' ? 'rgba(28,46,86,0.22)' : 'rgba(96,128,186,0.16)') : `rgba(18,34,40,${sun.shadowAlpha * (this.lightMode === 'night' ? 0.7 : 0.85)})`;
    ctx.beginPath();
    for (const hull of cache.items) {
      const pts = hull.map(p => this.p(p.x, p.y, p.z));
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
    }
    ctx.fill();
    if (this.shadowSprite) {
      ctx.globalAlpha = winter ? 0.32 : 0.26;
      for (const b of this.data.buildings) {
        const center = this.p(b.x + b.w * 0.5, b.y + b.d * 0.5, 5.4);
        const rw = Math.max(16, (b.w + b.d) * 0.72);
        ctx.drawImage(this.shadowSprite, center.x - rw * 0.5, center.y - rw * 0.24, rw, rw * 0.48);
      }
    }
    ctx.restore();

    // Tree soft shadows + trunk AO projected onto ground and across roads
    if (this.shadowSprite) {
      const len = sun.shadowLength * 34;
      ctx.save();
      for (const t of this.data.trees) {
        const base = this.p(t.x + Math.cos(sun.azimuth) * len * 0.5, t.y + Math.sin(sun.azimuth) * len * 0.5, 5.2);
        const sw = t.r * (1.6 + sun.shadowLength * 0.5), sh = t.r * 0.85;
        ctx.globalAlpha = winter ? 0.2 : 0.17;
        ctx.drawImage(this.shadowSprite, base.x - sw * 0.5, base.y - sh * 0.5, sw, sh);
      }
      ctx.restore();
    }

    // Wet asphalt / icy sheen (Atmosphaere & Winter)
    if (this.visualStyle === 'atmosphere' || winter) {
      ctx.save();
      ctx.strokeStyle = winter ? 'rgba(205,236,255,0.34)' : this.lightMode === 'night' ? 'rgba(140,185,220,0.13)' : this.lightMode === 'sunset' ? 'rgba(255,214,160,0.24)' : 'rgba(255,255,255,0.20)';
      ctx.lineWidth = winter ? 2.4 : 2.1;
      ctx.lineCap = 'round';
      for (const road of this.data.preppedRoads) {
        if (road.closed) {
          const pts = [...road.points, road.points[0]].map(([x, y]) => this.p(x, y, 6.8));
          ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        } else {
          this.traceRoadLine(ctx, road);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    if (winter) this.drawTireTracks(ctx);
  }

  updateWinterEffects(dt) {
    const v = this.values();
    const congestion = clamp((v[6] - 25) * 0.022 + (v[1] - 12) * 0.018, 0, 0.65);
    const maxCars = Math.min(this.data.vehicles.length, Math.round(clamp(Math.round(18 + v[6] * 1.25 + v[1] * 1.05 - v[0] * 0.4), 18, this.data.vehicles.length) * (0.75 + 0.25 * this.crowdFactor)));
    this.trackStampClock += dt;
    const doStamp = this.trackStampClock >= 0.11;
    if (doStamp) this.trackStampClock %= 0.11;

    for (let i = 0; i < maxCars; i++) {
      const veh = this.data.vehicles[i];
      const road = this.data.preppedRoads[veh.road];
      const pos = this.bounceSample(road.prep, veh.dist + this.time * veh.speed * (1 - congestion * 0.7) * veh.direction, veh.lane);
      const prev = this.lastVehPos.get(i);
      this.lastVehPos.set(i, { x: pos.x, y: pos.y });
      if (!doStamp || !prev) continue;
      const dx = pos.x - prev.x, dy = pos.y - prev.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.4 || dist > 26) continue;
      const nx = -dy / dist, ny = dx / dist, laneOff = 2.2;
      for (const side of [-1, 1]) {
        const t = this.trackPool[this.trackCursor];
        this.trackCursor = (this.trackCursor + 1) % this.trackPool.length;
        const off = side * laneOff;
        t.x1 = prev.x + nx * off; t.y1 = prev.y + ny * off;
        t.x2 = pos.x + nx * off; t.y2 = pos.y + ny * off;
        t.age = 0; t.maxAge = 26;
      }
      if (this.qualityLevel > 0) {
        this.sprayClock += 1;
        if (this.sprayClock % (this.qualityLevel === 2 ? 2 : 4) === 0) {
          const p = this.sprayPool[this.sprayCursor];
          this.sprayCursor = (this.sprayCursor + 1) % this.sprayPool.length;
          p.active = true;
          p.x = pos.x - (dx / dist) * 5 + (Math.random() - 0.5) * 4;
          p.y = pos.y - (dy / dist) * 5 + (Math.random() - 0.5) * 4;
          p.z = 7; p.vx = -(dx / dist) * 12 + (Math.random() - 0.5) * 9; p.vy = -(dy / dist) * 12 + (Math.random() - 0.5) * 9;
          p.vz = 7 + Math.random() * 7; p.age = 0; p.life = 0.65 + Math.random() * 0.35; p.size = 2.5 + Math.random() * 2;
        }
      }
    }

    for (const t of this.trackPool) if (t.age < 99) t.age += dt;
    for (const p of this.sprayPool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vz -= 18 * dt;
      if (p.z < 4) p.z = 4;
    }
  }

  drawTireTracks(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    const buckets = [[], [], []];
    for (const t of this.trackPool) {
      if (t.age >= t.maxAge || t.age > 26) continue;
      const b = t.age < 8 ? 0 : t.age < 16 ? 1 : 2;
      buckets[b].push(t);
    }
    const alphas = [0.30, 0.19, 0.09];
    for (let b = 0; b < 3; b++) {
      if (!buckets[b].length) continue;
      ctx.strokeStyle = this.lightMode === 'night' ? `rgba(170,190,220,${alphas[b] * 0.8})` : `rgba(64,80,102,${alphas[b]})`;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      for (const t of buckets[b]) {
        const a = this.p(t.x1, t.y1, 7.1), c = this.p(t.x2, t.y2, 7.1);
        ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  drawSnowSpray(ctx) {
    if (this.visualStyle !== 'winter' || this.qualityLevel === 0) return;
    this.applyCamera(ctx);
    ctx.save();
    for (const p of this.sprayPool) {
      if (!p.active) continue;
      const k = p.age / p.life;
      const pos = this.p(p.x, p.y, p.z);
      ctx.fillStyle = `rgba(255,253,248,${(1 - k) * 0.78})`;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, p.size * (1.1 + k * 1.8), 0, 6.28);
      ctx.fill();
    }
    ctx.restore();
  }

  drawWaterReflections(ctx) {
    if ((this.visualStyle !== 'atmosphere' && this.visualStyle !== 'winter') || this.qualityLevel === 0 || !this.waterAnchors.length) return;
    this.applyScreen(ctx);
    ctx.save();
    ctx.lineCap = 'round';
    const isNight = this.lightMode === 'night';
    const isSunset = this.lightMode === 'sunset';
    const baseColor = isNight ? [255, 208, 120] : isSunset ? [255, 192, 96] : [255, 255, 255];
    const baseAlpha = isNight ? 0.42 : isSunset ? 0.5 : 0.36;
    ctx.lineWidth = isNight ? 2.2 : 2.6;
    const zScale = clamp(this.cam.zoom * 2.6, 0.8, 2.6);
    let drawn = 0;
    for (let i = 0; i < this.waterAnchors.length; i++) {
      const a = this.waterAnchors[i];
      const p = this.worldToScreen(a.x, a.y, 1.5);
      if (p.x < 30 || p.x > this.width - 30 || p.y < 40 || p.y > this.height - 60) continue;
      // Vertical reflection column of broken shimmering dashes
      for (let seg = 0; seg < 5; seg++) {
        const sy = p.y + seg * 7.5 * zScale;
        const w = (22 + (i % 4) * 7) * zScale * (1 - seg * 0.12) * (0.8 + 0.2 * Math.sin(this.time * 2.6 + i + seg));
        const shift = Math.sin(this.time * 2.2 + i * 0.8 + seg * 0.6) * 7 * zScale;
        ctx.strokeStyle = `rgba(${baseColor[0]},${baseColor[1]},${baseColor[2]},${(baseAlpha * (1 - seg * 0.15)).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.5 + shift, sy);
        ctx.lineTo(p.x + w * 0.5 + shift, sy);
        ctx.stroke();
      }
      if (++drawn > 55) break;
    }
    ctx.restore();
  }

  drawGodRays(ctx) {
    if (this.visualStyle !== 'atmosphere' || this.qualityLevel < 2 || this.lightMode === 'night') return;
    this.applyScreen(ctx);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const isSunset = this.lightMode === 'sunset';
    const sx = isSunset ? -40 : -80, sy = isSunset ? this.height * 0.14 : -60;
    const grad = ctx.createLinearGradient(sx, sy, sx + this.width * 0.75, sy + this.height * 0.9);
    const alpha = isSunset ? 0.26 : 0.09;
    grad.addColorStop(0, `rgba(255,220,150,${alpha})`);
    grad.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = grad;
    for (let i = 0; i < 4; i++) {
      const a0 = 0.45 + i * 0.2, spread = 0.055 + (i % 2) * 0.03;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a0 - spread) * this.width * 1.5, sy + Math.sin(a0 - spread) * this.height * 1.6);
      ctx.lineTo(sx + Math.cos(a0 + spread) * this.width * 1.5, sy + Math.sin(a0 + spread) * this.height * 1.6);
      ctx.closePath();
      ctx.fill();
    }
    // Dust motes in light shafts
    ctx.fillStyle = `rgba(255,240,195,${isSunset ? 0.6 : 0.38})`;
    for (let i = 0; i < 22; i++) {
      const mx = ((i * 131 + this.time * 11) % (this.width * 0.7));
      const my = ((i * 79 + this.time * 7) % (this.height * 0.75)) + 30;
      ctx.beginPath();
      ctx.arc(mx, my, 1.8 + (i % 3) * 0.7, 0, 6.28);
      ctx.fill();
    }
    ctx.restore();
  }

  drawSnowfallOverlay(ctx) {
    if (this.visualStyle !== 'winter') return;
    const count = this.qualityLevel === 2 ? 85 : this.qualityLevel === 1 ? 42 : 0;
    if (!count) return;
    this.applyScreen(ctx);
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const f = snowFlakeAt(i, this.time, this.width, this.height);
      ctx.moveTo(f.x + f.r, f.y);
      ctx.arc(f.x, f.y, f.r, 0, 6.28);
    }
    ctx.fill();
    ctx.restore();
  }

  drawFilmGrade(ctx) {
    if (this.visualStyle === 'modell') return;
    this.applyScreen(ctx);
    const w = this.width, h = this.height;
    const key = `${Math.round(w)}x${Math.round(h)}:${this.lightMode}:${this.visualStyle}`;
    if (!this._gradeCache || this._gradeCache.key !== key) {
      const warm = ctx.createLinearGradient(0, 0, w * 0.4, h);
      if (this.lightMode === 'sunset') { warm.addColorStop(0, 'rgba(255,178,102,0.16)'); warm.addColorStop(1, 'rgba(24,66,72,0.16)'); }
      else if (this.lightMode === 'night') { warm.addColorStop(0, 'rgba(70,110,170,0.06)'); warm.addColorStop(1, 'rgba(10,24,44,0.12)'); }
      else { warm.addColorStop(0, 'rgba(255,240,205,0.10)'); warm.addColorStop(1, 'rgba(26,76,80,0.13)'); }
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(10,24,28,0)');
      vig.addColorStop(1, this.visualStyle === 'winter' ? 'rgba(20,38,58,0.12)' : 'rgba(10,24,28,0.15)');
      this._gradeCache = { key, warm, vig };
    }
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = this._gradeCache.warm;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = this._gradeCache.vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  getCutawayOpen(b) {
    if (this.cutawayMode === 'open') return 1;
    if (this.cutawayMode === 'closed') return 0;
    const t = clamp((this.cam.zoom - 0.7) / 0.75, 0, 1);
    let open = t * t * (3 - 2 * t);
    if (b === this.selectedBuilding) open = Math.max(open, 0.94);
    else if (b.varIndex === this.hoveredVar && this.cam.zoom > 0.85) open = Math.max(open, 0.35);
    return open;
  }

  setCutawayMode(mode) {
    this.cutawayMode = mode;
  }

  focusHall(zoomLevel = 1.8) {
    const ip = iso(1390, 661, 0);
    this.targetCam.x = ip.x; this.targetCam.y = ip.y - 12;
    this.targetCam.zoom = clamp(zoomLevel, 0.5, 4.5);
    this.selectedVar = 1;
    this.selectedBuilding = this.hallBuilding;
    this.clampCamera(this.targetCam);
  }

  focusBuilding(b, zoomLevel = 2.6) {
    if (!b) return;
    this.selectedBuilding = b;
    this.selectedVar = b.varIndex;
    const ip = iso(b.x + b.w * 0.5, b.y + b.d * 0.5, 0);
    this.targetCam.x = ip.x; this.targetCam.y = ip.y - 14;
    this.targetCam.zoom = clamp(zoomLevel, 0.5, 4.8);
    this.clampCamera(this.targetCam);
  }

  drawFlag(ctx, x, y, z, poleH, color) {
    const sys = this.state?.systemId || 'klassik';
    this.line(ctx, [this.p(x, y, z), this.p(x, y, z + poleH)], '#8f999a', 1.4);
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const wave = Math.sin(this.time * 5 - i * 0.8) * 1.8 * (i / 6);
      pts.push(this.p(x + i * 3.2, y, z + poleH - 2 - i * 0.25 + wave));
    }
    for (let i = 6; i >= 0; i--) {
      const wave = Math.sin(this.time * 5 - i * 0.8) * 1.8 * (i / 6);
      pts.push(this.p(x + i * 3.2, y, z + poleH - 13 + wave));
    }
    const base = sys === 'china' ? '#d9342b' : sys === 'usa' ? '#f3efe7' : sys === 'eu' ? '#2a559e' : color;
    this.poly(ctx, pts, base);
    if (sys === 'usa') {
      for (let r = 0; r < 3; r++) {
        const zz = z + poleH - 3 - r * 3.5;
        this.line(ctx, [this.p(x, y - 0.1, zz), this.p(x + 19, y - 0.1, zz)], '#cc3f37', 1.8);
      }
      this.poly(ctx, [this.p(x, y - 0.2, z + poleH - 2), this.p(x + 8.5, y - 0.2, z + poleH - 2.4), this.p(x + 8.5, y - 0.2, z + poleH - 8), this.p(x, y - 0.2, z + poleH - 8)], '#284c85');
    } else if (sys === 'china') {
      const star = this.p(x + 5, y, z + poleH - 6);
      ctx.fillStyle = '#f5cf49'; ctx.beginPath(); ctx.arc(star.x, star.y, 2.2, 0, 6.28); ctx.fill();
    } else if (sys === 'eu') {
      const c = this.p(x + 10, y, z + poleH - 7);
      ctx.fillStyle = '#f4cb46';
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(c.x + Math.cos(k * 1.26) * 3.4, c.y + Math.sin(k * 1.26) * 2.4, 0.8, 0, 6.28); ctx.fill(); }
    }
  }

  drawTree(ctx, t, stress) {
    const sway = Math.sin(this.time * 1.2 + t.seed) * 0.8;
    const base = this.p(t.x, t.y, 4);
    ctx.fillStyle = 'rgba(30,45,32,.18)';
    ctx.beginPath(); ctx.ellipse(base.x + 4, base.y + 2, t.r * 0.85, t.r * 0.4, 0, 0, 6.28); ctx.fill();
    this.line(ctx, [base, this.p(t.x, t.y, t.h * 0.75)], '#6e5539', 2.5);
    const dead = this.values()[2] > 23 && ((Math.floor(t.seed * 17) % 5) === 0);
    if (dead) {
      const top = this.p(t.x, t.y, t.h);
      this.line(ctx, [this.p(t.x, t.y, t.h * 0.4), { x: top.x - 8, y: top.y + 6 }], '#5e5143', 1.6);
      this.line(ctx, [this.p(t.x, t.y, t.h * 0.5), { x: top.x + 9, y: top.y + 3 }], '#5e5143', 1.6);
      return;
    }
    const isWinter = this.visualStyle === 'winter';
    const dark = isWinter ? '#6e8a82' : mixHex(t.kind === 'pine' ? '#4b6b58' : '#587763', '#888d7b', stress);
    const mid = isWinter ? '#9db5ac' : mixHex(t.kind === 'pine' ? '#65856f' : '#76937d', '#a4a48f', stress);
    const hi = isWinter ? '#ddebe8' : mixHex(t.kind === 'pine' ? '#86a38b' : '#94ae97', '#bdb9a5', stress);
    if (t.kind === 'pine') {
      for (let layer = 0; layer < 3; layer++) {
        const z0 = t.h * (0.2 + layer * 0.22), r = t.r * (1 - layer * 0.22);
        const c = this.p(t.x + sway * 0.4, t.y, z0 + t.h * 0.45);
        this.poly(ctx, [this.p(t.x - r + sway, t.y, z0), this.p(t.x + sway, t.y, z0 + t.h * 0.48), this.p(t.x + r + sway, t.y, z0), this.p(t.x + sway, t.y + r * 0.45, z0 + 2)], layer === 2 ? hi : layer === 1 ? mid : dark);
      }
    } else {
      const lobes = [[-0.35, 0, 0.75], [0.35, 0.1, 0.7], [0, -0.25, 0.78], [0.05, 0.28, 0.65]];
      for (let i = 0; i < lobes.length; i++) {
        const [lx, ly, lr] = lobes[i];
        const p = this.p(t.x + lx * t.r + sway, t.y + ly * t.r, t.h * (0.72 + i * 0.04));
        ctx.fillStyle = i === 2 ? hi : i === 1 ? dark : mid;
        ctx.beginPath(); ctx.arc(p.x, p.y, t.r * lr, 0, 6.28); ctx.fill();
      }
    }
  }

  drawWind(ctx, w, active, ghost = false) {
    const base = this.p(w.x, w.y, 5), top = this.p(w.x, w.y, w.size);
    ctx.save();
    if (ghost) ctx.globalAlpha = 0.45 + Math.sin(this.time * 4) * 0.2;
    this.line(ctx, [base, top], ghost ? '#e7a93e' : '#eef0eb', 5);
    this.line(ctx, [this.p(w.x + 1.2, w.y, 5), this.p(w.x + 1.2, w.y, w.size)], ghost ? '#e7a93e' : '#b6c0c0', 1.5);
    ctx.fillStyle = ghost ? '#e7a93e' : '#f7f7f1';
    ctx.beginPath(); ctx.arc(top.x, top.y, 4, 0, 6.28); ctx.fill();
    const windSpeed = 1.15 + clamp((this.values()[0] - 4) / 14, 0, 1) * 1.75;
    const angle = ghost ? 0.3 : this.time * 1.65 * windSpeed + w.phase;
    for (let k = 0; k < 3; k++) {
      const a = angle + k * Math.PI * 2 / 3;
      const dx = Math.cos(a), dy = Math.sin(a), len = w.size * 0.34;
      ctx.fillStyle = ghost ? '#e7a93e' : '#f5f5ef';
      ctx.strokeStyle = 'rgba(70,85,88,.32)'; ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(top.x + dx * 4, top.y + dy * 4);
      ctx.lineTo(top.x + dx * len - dy * 3, top.y + dy * len + dx * 3);
      ctx.lineTo(top.x + dx * (len * 0.88) + dy * 2.2, top.y + dy * (len * 0.88) - dx * 2.2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  drawSolar(ctx, s, active) {
    const p = this.p(s.x, s.y, 8);
    const pts = [this.p(s.x, s.y, 8), this.p(s.x + 11, s.y, 8), this.p(s.x + 11, s.y + 9, 12), this.p(s.x, s.y + 9, 12)];
    this.poly(ctx, pts, active ? '#245b80' : '#777f80', '#d5dad7', 0.6);
    if (active) {
      const glint = ((this.time * 0.3 + s.phase) % 1);
      if (glint < 0.2) {
        const k = glint / 0.2;
        this.line(ctx, [{ x: p.x - 6 + k * 12, y: p.y - 2 }, { x: p.x - 2 + k * 12, y: p.y + 2 }], 'rgba(235,253,255,.85)', 1.4);
      }
    }
  }

  drawTank(ctx, t) {
    this.cylinder(ctx, t.x, t.y, 4, t.r, t.h, t.color, null);
    this.cylinder(ctx, t.x, t.y, 4 + t.h * 0.45, t.r + 0.12, 2.4, '#c45740');
    this.cylinder(ctx, t.x, t.y, t.h + 4, 2.4, 2, '#8f9b9c');
  }

  drawCrane(ctx, c, index) {
    const base = this.p(c.x, c.y, 4), top = this.p(c.x, c.y, c.h);
    this.line(ctx, [this.p(c.x - 9, c.y - 5, 4), this.p(c.x - 3, c.y, c.h)], '#8f5f2d', 3);
    this.line(ctx, [this.p(c.x + 9, c.y + 5, 4), this.p(c.x + 3, c.y, c.h)], c.color, 3);
    this.line(ctx, [base, top], c.color, 2.5);
    const boomEnd = this.p(c.x + 18, c.y + 68, c.h + 4), back = this.p(c.x - 12, c.y - 32, c.h + 3);
    this.line(ctx, [back, boomEnd], c.color, 4);
    this.line(ctx, [top, { x: top.x, y: top.y - 14 }], '#5a5f5e', 1.5);
    this.line(ctx, [{ x: top.x, y: top.y - 14 }, boomEnd], '#5a5f5e', 1);
    const t = 0.35 + (Math.sin(this.time * 0.45 + index * 2) * 0.5 + 0.5) * 0.5;
    const tx = top.x + (boomEnd.x - top.x) * t, ty = top.y + (boomEnd.y - top.y) * t;
    this.line(ctx, [{ x: tx, y: ty }, { x: tx, y: ty + 36 }], '#3e4648', 1.1);
    ctx.fillStyle = ['#c6533d', '#3d788c', '#d4a03c'][index % 3];
    ctx.fillRect(tx - 7, ty + 35, 14, 7);
  }

  drawAirplaneShape(ctx, sx, sy, angle, scale, accent = '#3c78b4') {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#f5f4ef';
    ctx.strokeStyle = 'rgba(45,58,65,.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(24, 0); ctx.quadraticCurveTo(22, -3.5, 15, -3.5); ctx.lineTo(-18, -3); ctx.lineTo(-24, -7); ctx.lineTo(-22, 0); ctx.lineTo(-24, 7); ctx.lineTo(-18, 3); ctx.lineTo(15, 3.5); ctx.quadraticCurveTo(22, 3.5, 24, 0);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(7, -2); ctx.lineTo(-7, -24); ctx.lineTo(-12, -24); ctx.lineTo(-5, -2); ctx.lineTo(-5, 2); ctx.lineTo(-12, 24); ctx.lineTo(-7, 24); ctx.lineTo(7, 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(-12, -2.2, 24, 1.4);
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-24, -11); ctx.lineTo(-21, 0); ctx.fill();
    ctx.fillStyle = '#2e4654';
    ctx.beginPath(); ctx.ellipse(18, 0, 3, 2, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#6c7d85';
    ctx.beginPath(); ctx.ellipse(0, -10, 4, 1.8, 0, 0, 6.28); ctx.ellipse(0, 10, 4, 1.8, 0, 0, 6.28); ctx.fill();
    ctx.restore();
  }

  drawParkedPlane(ctx, obj) {
    const p = this.worldToScreen(obj.x, obj.y, 7);
    const accent = obj.tail || ['#7356c8', '#4f86c6', '#e19a35'][obj.variant % 3];
    const sh = this.worldToScreen(obj.x + 5, obj.y + 8, 5);
    ctx.save();
    ctx.fillStyle = 'rgba(25,32,40,.2)';
    ctx.beginPath(); ctx.ellipse(sh.x, sh.y, 26 * this.cam.zoom, 12 * this.cam.zoom, -0.52, 0, 6.28); ctx.fill();
    ctx.restore();
    this.drawAirplaneShape(ctx, p.x, p.y, Math.atan2(-0.5, ISO_X), clamp(this.cam.zoom, 0.3, 2.5) * 1.08, accent);
    this.applyCamera(ctx);
  }

  bounceSample(prep, rawDistance, lane = 0) {
    const total = prep.total || 1;
    const cycle = ((rawDistance % (2 * total)) + 2 * total) % (2 * total);
    const forward = cycle <= total;
    const d = forward ? cycle : 2 * total - cycle;
    const p = samplePolyline(prep, d, lane);
    if (!forward) { p.dx *= -1; p.dy *= -1; }
    return p;
  }

  drawVehicle(ctx, v, pos, congestion = 0) {
    const c = this.p(pos.x, pos.y, 8);
    const angle = Math.atan2((pos.dx + pos.dy) * 0.5, (pos.dx - pos.dy) * ISO_X);
    const L = v.type === 'bus' ? 19 : v.type === 'truck' ? 18 : v.type === 'ambulance' ? 12 : 10.5;
    const W = v.type === 'bus' || v.type === 'truck' ? 6.4 : 5.2;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(20,28,30,.28)';
    roundedRect(ctx, -L / 2 + 1.5, -W / 2 + 2, L, W, 1.8); ctx.fill();
    const body = v.type === 'ambulance' ? '#f4f2ec' : v.color;
    ctx.fillStyle = body;
    roundedRect(ctx, -L / 2, -W / 2, L, W, 1.6); ctx.fill();
    if (v.type === 'truck') {
      ctx.fillStyle = '#e7e3d7'; ctx.fillRect(-L * 0.42, -W * 0.42, L * 0.58, W * 0.84);
      ctx.fillStyle = '#4c666f'; ctx.fillRect(L * 0.2, -W * 0.38, 3, W * 0.76);
    } else if (v.type === 'bus') {
      ctx.fillStyle = '#3c5965'; ctx.fillRect(-L * 0.38, -W * 0.32, L * 0.72, W * 0.64);
      ctx.fillStyle = '#e8c255'; ctx.fillRect(-L * 0.2, -W * 0.48, L * 0.55, 1.1);
    } else {
      ctx.fillStyle = v.type === 'ambulance' ? '#d95b47' : '#46636e';
      roundedRect(ctx, -L * 0.2, -W * 0.38, L * 0.42, W * 0.76, 1); ctx.fill();
      ctx.fillStyle = shade(body, 1.18); ctx.fillRect(-L * 0.1, -W * 0.36, L * 0.24, W * 0.72);
    }
    if (v.type === 'ambulance') {
      ctx.fillStyle = Math.floor(this.time * 6) % 2 ? '#ff4b38' : '#438dff';
      ctx.fillRect(-1, -W * 0.4, 2.5, W * 0.8);
    }
    if (this.lightMode === 'night' || congestion > 0.5) {
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(L / 2 - 0.8, -W / 2 + 0.5, 1.2, 1.3);
      ctx.fillRect(L / 2 - 0.8, W / 2 - 1.8, 1.2, 1.3);
    }
    ctx.restore();
  }

  drawPerson(ctx, x, y, phase, shirt, skin, scale = 1) {
    const stride = Math.sin(this.time * 9 + phase) * 1.25;
    ctx.fillStyle = 'rgba(25,35,32,.2)';
    ctx.beginPath(); ctx.ellipse(this.p(x, y, 4).x, this.p(x, y, 4).y, 2.5 * scale, 1.2 * scale, 0, 0, 6.28); ctx.fill();
    if (this.cam.zoom < 0.3) {
      const p = this.p(x, y, 8);
      ctx.fillStyle = shirt; ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, 6.28); ctx.fill();
      return;
    }
    this.line(ctx, [this.p(x - stride * 0.4, y, 4), this.p(x, y, 8)], '#394248', 1.25 * scale);
    this.line(ctx, [this.p(x + stride * 0.4, y, 4), this.p(x, y, 8)], '#394248', 1.25 * scale);
    const mutedShirt = mixHex(shirt, '#313b49', 0.62);
    this.line(ctx, [this.p(x, y, 7), this.p(x, y, 11.8)], mutedShirt, 2.7 * scale);
    const head = this.p(x, y, 14);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(head.x, head.y, 1.65 * scale, 0, 6.28); ctx.fill();
  }

  drawDynamicItems() {
    const ctx = this.ctx;
    const v = this.values();
    const t = this.time;
    const items = [];
    const push = (kind, obj, x, y, extra = 0) => items.push({ kind, obj, depth: x + y + extra, x, y });

    const congestion = clamp((v[6] - 25) * 0.022 + (v[1] - 12) * 0.018, 0, 0.65);
    const activeCars = clamp(Math.round((18 + v[6] * 1.25 + v[1] * 1.05 - v[0] * 0.4) * (0.75 + 0.25 * this.crowdFactor)), 14, this.data.vehicles.length);
    for (let i = 0; i < activeCars; i++) {
      const veh = this.data.vehicles[i];
      const road = this.data.preppedRoads[veh.road];
      const pos = this.bounceSample(road.prep, veh.dist + t * veh.speed * (1 - congestion * 0.7) * veh.direction, veh.lane);
      push('vehicle', { v: veh, pos, congestion }, pos.x, pos.y);
    }
    for (const sv of this.data.serviceVehicles) {
      const pos = this.bounceSample(sv.prep, sv.dist + t * sv.speed, sv.lane);
      push('vehicle', { v: { type: sv.type, color: sv.color }, pos, congestion: 0 }, pos.x, pos.y, 2);
    }

    for (let i = 0; i < 3; i++) {
      const pos = this.bounceSample(this.data.tractorPaths[i], i * 90 + t * 17, 0);
      push('tractor', pos, pos.x, pos.y);
    }

    const activePeople = clamp(Math.round((100 + v[6] * 8) * this.crowdFactor), Math.round(60 * this.crowdFactor), this.data.people.length);
    for (let i = 0; i < activePeople; i++) {
      const p = this.data.people[i];
      const prep = this.data.peoplePaths[p.path];
      const total = prep.total;
      const d = ((p.dist + t * p.speed * p.direction) % total + total) % total;
      const pos = samplePolyline(prep, d, p.lane);
      push('person', { p, pos }, pos.x, pos.y, 2);
    }

    const pol = v[7];
    const protestCount = clamp(Math.round(Math.max(0, 7 - pol) * 8), 0, this.data.protestors.length);
    for (let i = 0; i < protestCount; i++) {
      const pr = this.data.protestors[i];
      push('protestor', { ...pr, jitterX: Math.sin(t * 0.7 + pr.phase) * 1.5, jitterY: Math.cos(t * 0.6 + pr.phase) * 1.2 }, pr.x, pr.y, 3);
    }

    if (pol < -4) {
      for (let i = 0; i < 6; i++) {
        const pos = this.bounceSample(this.data.preppedRoads[0].prep, 220 + i * 34 + Math.sin(t * 0.25 + i) * 18, -4);
        push('armored', pos, pos.x, pos.y, 4);
      }
    }

    const railPrep = this.data.preppedRail;
    const head = (t * 48 + 260) % railPrep.total;
    for (let car = 7; car >= 0; car--) {
      const d = ((head - car * 20) % railPrep.total + railPrep.total) % railPrep.total;
      const pos = samplePolyline(railPrep, d, 0);
      push('traincar', { pos, index: car, freight: car > 3 }, pos.x, pos.y, 8);
    }

    const all = this.staticItems.concat(items);
    all.sort((a, b) => a.depth - b.depth);

    this.applyCamera(ctx);
    const o = this.origin(), z = this.cam.zoom;
    const minX = this.cam.x - o.x / z - 180, maxX = this.cam.x + (this.width - o.x) / z + 180;
    const minY = this.cam.y - o.y / z - 260, maxY = this.cam.y + (this.height - o.y) / z + 130;

    for (const item of all) {
      const ip = iso(item.px ?? item.x ?? item.obj.x, item.py ?? item.y ?? item.obj.y, 0);
      if (ip.x < minX || ip.x > maxX || ip.y < minY || ip.y > maxY) continue;
      switch (item.kind) {
        case 'building': this.drawBuilding(ctx, item.obj); break;
        case 'tree': this.drawTree(ctx, item.obj, clamp((v[2] - 7) / 20 - v[0] * 0.009, 0, 1)); break;
        case 'tank': this.drawTank(ctx, item.obj); break;
        case 'wind': {
          const active = v[0] >= item.obj.threshold;
          const planned = (this.allocations[0] || 0) > 0 && (v[0] + this.allocations[0]) >= item.obj.threshold;
          if (active || (planned && this.cam.zoom > 0.38)) this.drawWind(ctx, item.obj, active, !active);
          else if (this.cam.zoom > 0.55) this.cylinder(ctx, item.obj.x, item.obj.y, 4, 6, 2, '#a7aaa3');
          break;
        }
        case 'solar': {
          if (v[0] >= item.obj.threshold || (this.allocations[0] || 0) > 0) this.drawSolar(ctx, item.obj, v[0] >= item.obj.threshold);
          break;
        }
        case 'crane': {
          const idx = this.data.cranes.indexOf(item.obj);
          this.drawCrane(ctx, item.obj, idx < 0 ? 0 : idx);
          break;
        }
        case 'parkedPlane': this.drawParkedPlane(ctx, item.obj); break;
        case 'vehicle': this.drawVehicle(ctx, item.obj.v, item.obj.pos, item.obj.congestion); break;
        case 'tractor': {
          const pos = item.obj;
          this.drawVehicle(ctx, { type: 'truck', color: '#d6a538' }, pos, 0);
          break;
        }
        case 'person': this.drawPerson(ctx, item.obj.pos.x, item.obj.pos.y, item.obj.p.phase, item.obj.p.shirt, item.obj.p.skin); break;
        case 'protestor': {
          const px = item.obj.x + item.obj.jitterX, py = item.obj.y + item.obj.jitterY;
          this.drawPerson(ctx, px, py, item.obj.phase, item.obj.color, item.obj.skin, 1.08);
          if (item.obj.placard) {
            const bob = Math.sin(t * 4 + item.obj.phase) * 1.8;
            this.line(ctx, [this.p(px, py, 11), this.p(px, py, 22 + bob)], '#6c553a', 0.9);
            const a = this.p(px - 3.8, py, 19 + bob), b = this.p(px + 3.8, py, 19 + bob), c = this.p(px + 3.8, py, 25 + bob), d = this.p(px - 3.8, py, 25 + bob);
            this.poly(ctx, [a, b, c, d], Math.floor(item.obj.phase * 10) % 2 ? '#f4ead3' : '#d65b45', '#5c4c3d', 0.4);
          }
          break;
        }
        case 'armored': this.drawVehicle(ctx, { type: 'truck', color: '#4f6549' }, item.obj, 1); break;
        case 'traincar': {
          const { pos, index, freight } = item.obj;
          const p = this.p(pos.x, pos.y, 9);
          const angle = Math.atan2((pos.dx + pos.dy) * 0.5, (pos.dx - pos.dy) * ISO_X);
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(angle);
          ctx.fillStyle = 'rgba(20,25,25,.28)'; ctx.fillRect(-8, -2, 17, 6);
          const col = index === 0 ? '#d05b3e' : freight ? ['#3e7285', '#c5953d', '#5c8467'][index % 3] : '#e5e0d2';
          roundedRect(ctx, -8.5, -3.4, 17, 6.8, 1.4); ctx.fillStyle = col; ctx.fill();
          if (!freight || index === 0) { ctx.fillStyle = '#3f5963'; for (let w = -5; w <= 4; w += 3) ctx.fillRect(w, -1.8, 2, 3.6); }
          ctx.restore();
          break;
        }
      }
    }
    this.applyCamera(ctx);
  }

  drawBoats(ctx) {
    this.applyScreen(ctx);
    const zoom = this.cam.zoom;
    for (const b of this.data.boats) {
      const x = 240 + ((tMod(this.time * b.speed + b.offset, 1480))) ;
      const y = b.y;
      const p = this.worldToScreen(x, y, 0);
      if (p.x < -200 || p.x > this.width + 200 || p.y < -200 || p.y > this.height + 200) continue;
      const scale = clamp(zoom, 0.28, 1.5) * b.size;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(0.5, ISO_X));
      ctx.scale(scale, scale);
      ctx.strokeStyle = 'rgba(240,253,255,.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-45, -8); ctx.quadraticCurveTo(-75, -15, -105, -12); ctx.moveTo(-45, 8); ctx.quadraticCurveTo(-75, 15, -105, 12); ctx.stroke();
      ctx.fillStyle = 'rgba(20,40,45,.25)'; roundedRect(ctx, -34, -9, 72, 24, 5); ctx.fill();
      ctx.fillStyle = b.color; roundedRect(ctx, -38, -12, 76, 22, 7); ctx.fill();
      ctx.fillStyle = '#ece7d9'; roundedRect(ctx, -33, -9, 66, 16, 4); ctx.fill();
      if (b.type === 'cargo') {
        const colors = ['#c5573f', '#3c758b', '#d6a13c', '#4c8a6e'];
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = colors[(r + c + Math.floor(b.offset)) % 4];
            ctx.fillRect(-23 + c * 10, -8 + r * 7, 9, 6);
          }
        }
      }
      ctx.fillStyle = '#ffffff'; roundedRect(ctx, 21, -7, 10, 12, 2); ctx.fill();
      ctx.fillStyle = '#3c5964'; ctx.fillRect(25, -5, 4, 8);
      ctx.restore();
    }
  }

  drawAircraft(ctx) {
    this.applyScreen(ctx);
    const z = this.cam.zoom;
    const accent = this.state ? '#2f6f73' : '#3c78b4';
    const phase = (this.time / 38) % 1;
    if (phase < 0.8) {
      let x, altitude;
      if (phase < 0.42) {
        const k = phase / 0.42;
        x = 1800 - k * 270;
        altitude = 270 * (1 - k) * (1 - k) + 2;
      } else {
        const k = (phase - 0.42) / 0.38;
        x = 1530 - k * 290;
        altitude = 2;
      }
      const pos = this.worldToScreen(x, 918, altitude);
      const ground = this.worldToScreen(x, 918, 0);
      ctx.save();
      ctx.fillStyle = `rgba(20,30,35,${0.22 - altitude / 1800})`;
      ctx.beginPath(); ctx.ellipse(ground.x + altitude * 0.25, ground.y + altitude * 0.2, Math.max(5, 28 * z * (1 + altitude / 250)), Math.max(2, 10 * z), 0, 0, 6.28); ctx.fill();
      ctx.restore();
      this.drawAirplaneShape(ctx, pos.x, pos.y, Math.atan2(-0.5, -ISO_X), clamp(z, 0.35, 1.6) * 1.1, accent);
    }

    const taxiCycle = (this.time * 19) % 520;
    const taxiForward = taxiCycle < 260;
    const tx = 1248 + (taxiForward ? taxiCycle : 520 - taxiCycle);
    const tp = this.worldToScreen(tx, 865, 8);
    this.drawAirplaneShape(ctx, tp.x, tp.y, taxiForward ? Math.atan2(0.5, ISO_X) : Math.atan2(-0.5, -ISO_X), clamp(z, 0.32, 1.4) * 0.92, '#d28732');

    const heliA = this.time * 0.18;
    const hx = 880 + Math.cos(heliA) * 420, hy = 600 + Math.sin(heliA) * 300, hz = 150 + Math.sin(this.time * 0.7) * 12;
    const hp = this.worldToScreen(hx, hy, hz), hg = this.worldToScreen(hx, hy, 0);
    ctx.fillStyle = 'rgba(20,30,35,.12)'; ctx.beginPath(); ctx.ellipse(hg.x, hg.y, 9 * z, 4 * z, 0, 0, 6.28); ctx.fill();
    ctx.save(); ctx.translate(hp.x, hp.y);
    const hs = clamp(z, 0.35, 1.5);
    ctx.fillStyle = '#e0a53e'; ctx.strokeStyle = '#5d4b2b'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(0, 0, 7 * hs, 3.8 * hs, 0, 0, 6.28); ctx.fill(); ctx.stroke();
    ctx.fillRect(-17 * hs, -1 * hs, 13 * hs, 2 * hs);
    const rot = Math.sin(this.time * 40) * 15 * hs;
    ctx.strokeStyle = 'rgba(45,52,55,.75)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-rot, -rot * 0.35); ctx.lineTo(rot, rot * 0.35); ctx.stroke();
    ctx.restore();
  }

  drawConstructionAndImpacts(ctx) {
    this.applyCamera(ctx);
    this.construction = this.construction.filter(c => this.time - c.born < c.duration);
    for (const c of this.construction) {
      if (this.time < c.born) continue;
      const age = this.time - c.born;
      ctx.save();
      ctx.globalAlpha = clamp(1 - age / c.duration, 0, 1) * 0.8;
      const p0 = this.p(c.x, c.y, 4), p1 = this.p(c.x, c.y, 34);
      this.line(ctx, [p0, p1], '#d9972f', 2);
      this.line(ctx, [p1, this.p(c.x + 22, c.y + 12, 34)], '#d9972f', 2);
      this.line(ctx, [p0, this.p(c.x + 12, c.y, 4)], '#e6b354', 1);
      this.line(ctx, [this.p(c.x, c.y, 18), this.p(c.x + 12, c.y, 18)], '#e6b354', 1.2);
      ctx.restore();
    }

    this.impacts = this.impacts.filter(im => this.time - im.born < im.duration);
    for (const im of this.impacts) {
      const k = (this.time - im.born) / im.duration;
      if (im.type === 'ring') {
        const p = this.p(im.x, im.y, 9);
        ctx.save(); ctx.globalAlpha = (1 - k) * 0.75; ctx.strokeStyle = im.color; ctx.lineWidth = 3 / this.cam.zoom;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, im.radius * (0.4 + k), im.radius * (0.4 + k) * 0.5, 0, 0, 6.28); ctx.stroke(); ctx.restore();
      }
    }

    this.applyScreen(ctx);
    for (const im of this.impacts) {
      if (im.type !== 'rise') continue;
      const k = (this.time - im.born) / im.duration;
      const p = this.worldToScreen(im.x, im.y, im.z + k * 45);
      ctx.save();
      ctx.globalAlpha = clamp((1 - k) * 1.6, 0, 1);
      ctx.font = '600 13px "IBM Plex Mono", monospace';
      const w = ctx.measureText(im.text).width + 18;
      ctx.fillStyle = 'rgba(252,250,243,.95)';
      roundedRect(ctx, p.x - w / 2, p.y - 16, w, 26, 13); ctx.fill();
      ctx.fillStyle = im.color; ctx.fillText(im.text, p.x - w / 2 + 9, p.y + 2);
      ctx.restore();
    }
  }

  drawLandmarkLabels(ctx) {
    this.applyScreen(ctx);
    if (!this.labelsVisible || this.cam.zoom < 0.52) return;
    const priority = ['parliament', 'university', 'terminal', 'factory', 'powerplant', 'recycling', 'hospital', 'treatment', 'harboroffice', 'library', 'school', 'market', 'familycenter', 'barn'];
    const used = [];
    const hallLabel = { type: 'terminal', x: 1250, y: 600, w: 290, d: 10, h: 30, label: 'Terminal A · Check-in & Gates', varIndex: 1 };
    const sorted = [hallLabel, ...this.data.buildings].filter(b => b.label && (priority.includes(b.type) || this.cam.zoom > 1.25)).sort((a, b) => priority.indexOf(a.type) - priority.indexOf(b.type));
    ctx.font = '600 11px "IBM Plex Sans", sans-serif';
    for (const b of sorted) {
      if (priority.indexOf(b.type) === -1 && used.length > 30) break;
      const p = this.worldToScreen(b.x + b.w * 0.5, b.y + b.d * 0.5, b.h + (b.type === 'terminal' ? 28 : 18));
      if (p.x < 20 || p.x > this.width - 20 || p.y < 20 || p.y > this.height - 20) continue;
      const w = ctx.measureText(b.label).width + 14;
      const box = { x: p.x - w / 2, y: p.y - 10, w, h: 20 };
      if (used.some(u => !(box.x + box.w < u.x || box.x > u.x + u.w || box.y + box.h < u.y || box.y > u.y + u.h))) continue;
      used.push(box);
      ctx.fillStyle = this.hoveredVar === b.varIndex ? 'rgba(216,123,49,.95)' : 'rgba(24,51,53,.86)';
      roundedRect(ctx, box.x, box.y, box.w, box.h, 5); ctx.fill();
      ctx.fillStyle = '#f7f4ea'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(b.label, p.x, p.y + 0.5);
    }
  }

  drawNightAtmosphere(ctx) {
    if (this.lightMode === 'day') return;
    this.applyScreen(ctx);
    ctx.fillStyle = this.lightMode === 'night' ? 'rgba(12,28,48,.32)' : 'rgba(122,62,52,.1)';
    ctx.fillRect(0, 0, this.width, this.height);
    if (this.lightMode !== 'night') return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const spots = [[585, 642], [610, 560], [1010, 820], [1100, 900], [1390, 665], [1350, 838], [1440, 838], [760, 210], [880, 180], [1190, 360], [1330, 330]];
    for (const [x, y] of spots) {
      const p = this.worldToScreen(x, y, 20);
      const r = 65 * this.cam.zoom;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(12, r));
      g.addColorStop(0, 'rgba(255,210,118,.2)'); g.addColorStop(1, 'rgba(255,210,118,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(12, r), 0, 6.28); ctx.fill();
    }
    ctx.restore();
  }

  draw(realTime) {
    const ctx = this.ctx;
    ctx.save();
    this.drawGround(ctx);
    this.applyCamera(ctx);
    drawGrandTerminal(ctx, this);
    this.drawDynamicItems();
    this.drawOutdoorLife(ctx, this.values());
    drawExhibitionAccents(ctx, this);
    this.drawNightAtmosphere(ctx);
    this.drawWaterReflections(ctx);
    this.drawWeatherEffects(ctx);
    this.drawBoats(ctx);
    this.drawSmoke(ctx);
    this.drawSnowSpray(ctx);
    this.drawAircraft(ctx);
    this.drawConstructionAndImpacts(ctx);
    this.drawLandmarkLabels(ctx);
    ctx.restore();
    this.applyScreen(ctx);
    this.drawGodRays(ctx);
    this.drawSnowfallOverlay(ctx);
    this.drawFilmGrade(ctx);
    this.applyScreen(ctx);
    this.updatePins();
  }

  updatePins() {
    if (!this.pinElements) return;
    const mobile = this.width <= 820 || (this.width <= 1000 && this.height <= 560);
    const fullW = mobile ? 54 : 134;
    const fullH = 36;
    const compactW = mobile ? 30 : 33;
    const compactH = mobile ? 30 : 33;
    const overlaps = (ax, ay, aw, ah, bx, by, bw, bh) =>
      ax - aw / 2 < bx + bw / 2 + 6 && bx - bw / 2 < ax + aw / 2 + 6 && ay - ah < by + 4 && by - bh < ay + 4;

    const items = [];
    for (const zone of ZONE_SHAPES) {
      const el = this.pinElements.get(zone.varIndex);
      const value = this.values()[zone.varIndex];
      const tone = toneForValue(zone.varIndex, value);
      const selected = this.selectedVar === zone.varIndex;
      const hovered = this.hoveredVar === zone.varIndex;
      const priority = selected ? 0 : hovered ? 1 : tone === 'bad' ? 2 : 3;
      const p = this.worldToScreen(zone.pin.x, zone.pin.y, 115);
      items.push({ zone, el, value, tone, selected, hovered, priority, x: p.x, y: p.y });
    }
    items.sort((a, b) => a.priority - b.priority || a.zone.varIndex - b.zone.varIndex);

    const placed = [];
    for (const item of items) {
      const { el, x, y } = item;
      const minX = (this.insets?.left || 0) + 26;
      const maxX = this.width - (mobile ? 62 : (this.insets?.right || 0) + 26);
      const bottomSafe = mobile ? this.height - 70 : this.height - 24;
      const clampedX = Math.max(minX, Math.min(maxX, x));
      const clampedY = Math.min(bottomSafe, y);
      const baseVisible = this.labelsVisible && !this.pinsHidden && maxX > minX && clampedX > 16 && clampedX < this.width - 16 && clampedY > 28;
      if (!baseVisible) {
        el.style.display = 'none';
        continue;
      }
      const nudges = item.selected || item.hovered ? [0, -40, 40, -78, 78] : item.priority === 2 ? [0, -38, 38] : [0];
      let chosen = null;
      for (const dy of nudges) {
        const cx = clampedX, cy = Math.min(bottomSafe, y + dy);
        const hit = placed.some(b => overlaps(cx, cy, fullW, fullH, b.x, b.y, b.w, b.h));
        if (!hit) { chosen = { cx, cy, compact: false, hide: false }; break; }
      }
      if (!chosen) {
        if (item.selected || item.hovered) {
          const dy = -84 - (item.priority * 10);
          chosen = { cx: clampedX, cy: Math.min(bottomSafe, y + dy), compact: false, hide: false };
        } else {
          const compactHit = placed.some(b => overlaps(clampedX, clampedY, compactW, compactH, b.x, b.y, b.w, b.h));
          chosen = compactHit && this.cam.zoom < 0.38 ? { hide: true } : { cx: clampedX, cy: clampedY, compact: true, hide: false };
        }
      }

      el.style.display = chosen.hide ? 'none' : '';
      if (chosen.hide) continue;
      el.style.transform = `translate3d(${chosen.cx.toFixed(1)}px,${chosen.cy.toFixed(1)}px,0) translate(-50%,-100%)`;
      el.style.zIndex = item.selected ? '14' : item.hovered ? '13' : chosen.compact ? '3' : String(6 + (5 - item.priority));
      el.classList.toggle('map-pin-compact', Boolean(chosen.compact));
      placed.push({ x: chosen.cx, y: chosen.cy, w: chosen.compact ? compactW : fullW, h: chosen.compact ? compactH : fullH });

      const alloc = this.allocations[item.zone.varIndex] || 0;
      const key = `${Math.round(item.value)}|${alloc}|${item.selected}`;
      if (el.dataset.cache !== key) {
        el.dataset.cache = key;
        el.querySelector('[data-pin-value]').textContent = String(Math.round(item.value));
        const deltaEl = el.querySelector('[data-pin-delta]');
        deltaEl.textContent = alloc ? `${alloc > 0 ? '+' : ''}${alloc}` : '';
        deltaEl.className = alloc > 0 ? 'delta-pos' : 'delta-neg';
      }
      el.classList.toggle('is-selected', item.selected);
      el.classList.toggle('is-hovered', item.hovered);
      for (const t of Object.keys(TONE_COLORS)) el.classList.toggle(`tone-${t}`, t === item.tone);
    }
  }

  drawMinimap() {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const rect = this.minimap.getBoundingClientRect();
    if (rect.width > 5 && rect.height > 5) {
      const targetW = Math.round(rect.width * this.dpr), targetH = Math.round(rect.height * this.dpr);
      if (Math.abs(this.minimap.width - targetW) > 2 || Math.abs(this.minimap.height - targetH) > 2) {
        this.minimap.width = targetW; this.minimap.height = targetH;
      }
    }
    const cssW = this.minimap.width / this.dpr, cssH = this.minimap.height / this.dpr;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = this.lightMode === 'night' ? '#1b3d48' : '#9cc9cd';
    ctx.fillRect(0, 0, cssW, cssH);
    const pts = ISLAND_POLY.map(([x, y]) => iso(x, y, 0));
    const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
    const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
    const scale = Math.min((cssW - 18) / (maxX - minX), (cssH - 14) / (maxY - minY));
    const ox = (cssW - (maxX - minX) * scale) / 2, oy = (cssH - (maxY - minY) * scale) / 2;
    this.mapBounds = { minX, minY, scale, ox, oy };
    ctx.beginPath();
    pts.forEach((p, i) => { const x = (p.x - minX) * scale + ox, y = (p.y - minY) * scale + oy; if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.closePath(); ctx.fillStyle = this.lightMode === 'night' ? '#476a59' : '#c7d6b2'; ctx.fill();
    ctx.strokeStyle = '#f7f0dc'; ctx.lineWidth = 2; ctx.stroke();

    for (const z of ZONE_SHAPES) {
      const p = iso(z.pin.x, z.pin.y, 0);
      const x = (p.x - minX) * scale + ox, y = (p.y - minY) * scale + oy;
      ctx.fillStyle = TONE_COLORS[toneForValue(z.varIndex, this.values()[z.varIndex])];
      ctx.beginPath(); ctx.arc(x, y, z.varIndex === this.selectedVar ? 4.5 : 3.2, 0, 6.28); ctx.fill();
      if (z.varIndex === this.selectedVar) { ctx.strokeStyle = '#162f31'; ctx.lineWidth = 1.5; ctx.stroke(); }
    }

    const o = this.origin();
    const corners = [
      [this.insets.left, this.insets.top], [this.width - this.insets.right, this.insets.top],
      [this.width - this.insets.right, this.height - this.insets.bottom], [this.insets.left, this.height - this.insets.bottom]
    ];
    ctx.beginPath();
    corners.forEach(([sx, sy], i) => {
      const ix = this.cam.x + (sx - o.x) / this.cam.zoom, iy = this.cam.y + (sy - o.y) / this.cam.zoom;
      const x = (ix - minX) * scale + ox, y = (iy - minY) * scale + oy;
      if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath(); ctx.strokeStyle = '#e07a35'; ctx.lineWidth = 1.8; ctx.stroke();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('wheel', this.onWheel);
  }
}

function tMod(n, m) { return ((n % m) + m) % m; }
