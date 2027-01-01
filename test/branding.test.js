import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Sichtbare Marke in Titel, Kopfzeile und Paket ist durchgehend worldeco', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(html, /<title>worldeco · Kybernetische Simulation<\/title>/);
  assert.match(html, /<div class="brand-word">worldeco<\/div>/);
  assert.doesNotMatch(html, /<div class="brand-word">worleco<\/div>/);
  assert.equal(pkg.name, 'worldeco');
});
