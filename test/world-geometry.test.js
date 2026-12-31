import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorldData } from '../src/worldData.js';
import { HALL, AIRPORT_STANDS } from '../src/archModel.js';

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.d && a.y + a.d > b.y;
}

test('Neue Terminalhalle und Flughafengebäude liegen überlagungsfrei auf dem Areal', () => {
  const data = buildWorldData('kybernetien');
  assert.equal(data.buildings.some(b => b.type === 'terminal'), false);
  const tower = data.buildings.find(b => b.type === 'tower');
  assert.ok(!overlaps(HALL, tower), 'Kontrollturm überlappt nicht mit der Halle');
  const hangars = data.buildings.filter(b => b.type === 'hangar');
  assert.equal(hangars.length, 3);
  for (const h of hangars) assert.ok(!overlaps(HALL, h) && h.y > 944, `Hangar ${h.label} liegt südlich der Runway`);
  assert.ok(HALL.x >= 1222 && HALL.x + HALL.w <= 1572 && HALL.y >= 580);
  for (const stand of AIRPORT_STANDS) {
    assert.ok(stand.y > HALL.frontY && stand.y < 850, `Stand ${stand.label} liegt auf dem Vorfeld vor der Glasfassade`);
  }
});

test('Jede Startlandschaft erzeugt deterministische Architekturdaten mit cutawayfähigen Gebäuden', () => {
  for (const id of ['kybernetien', 'kybinnien', 'kyborien']) {
    const a = buildWorldData(id), b = buildWorldData(id);
    assert.equal(a.buildings.length, b.buildings.length);
    assert.ok(a.buildings.length >= 60);
    assert.ok(a.buildings.filter(x => x.w > 15 && x.d > 15).length > 45);
    assert.ok(a.people.length >= 450);
    assert.ok(a.serviceVehicles.length >= 12);
  }
});
