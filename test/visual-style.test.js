import test from 'node:test';
import assert from 'node:assert/strict';
import { nextVisualStyle, getSunSettings, convexHull, computeBuildingShadowPoly, snowFlakeAt, VISUAL_STYLES, VISUAL_STYLE_LABELS } from '../src/visualStyleMath.js';

test('Visuelle Stile laufen im festen Zyklus und haben Labels', () => {
  assert.deepEqual(VISUAL_STYLES, ['modell', 'atmosphere', 'winter']);
  let s = 'modell';
  s = nextVisualStyle(s);
  assert.equal(s, 'atmosphere');
  s = nextVisualStyle(s);
  assert.equal(s, 'winter');
  s = nextVisualStyle(s);
  assert.equal(s, 'modell');
  assert.equal(nextVisualStyle('unknown'), 'modell');
  for (const key of VISUAL_STYLES) assert.ok(VISUAL_STYLE_LABELS[key].short && VISUAL_STYLE_LABELS[key].desc);
});

test('Sonneneinstellungen: Abendrot wirft längere Schatten als Tag, Nacht kürzere', () => {
  const day = getSunSettings('day'), sunset = getSunSettings('sunset'), night = getSunSettings('night');
  assert.ok(sunset.shadowLength > day.shadowLength);
  assert.ok(night.shadowLength < day.shadowLength);
});

test('Convex Hull und Gebäudeschatten-Polygon sind korrekt', () => {
  const hull = convexHull([[0, 0], [4, 0], [4, 4], [0, 4], [2, 2], [1, 3], [3, 1], [2, 2]]);
  assert.equal(hull.length, 4);
  const b = { x: 10, y: 20, w: 30, d: 20, h: 40 };
  const sh = computeBuildingShadowPoly(b, 5, getSunSettings('sunset'));
  assert.ok(sh.hull.length >= 4);
  for (const p of sh.hull) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('Schneeflocken-Positionen sind deterministisch und innerhalb des Bildschirmfensters', () => {
  for (const t of [0, 3.4, 25.1, 120.7]) {
    const a = snowFlakeAt(17, t, 390, 844), b = snowFlakeAt(17, t, 390, 844);
    assert.deepEqual(a, b);
    assert.ok(a.x >= -12 && a.x <= 390 + 12, `x out of range: ${a.x}`);
    assert.ok(a.y >= -12 && a.y <= 844 + 12, `y out of range: ${a.y}`);
    assert.ok(a.r > 0.5 && a.alpha > 0 && a.alpha <= 1);
  }
});
