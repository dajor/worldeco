import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { bumpSemver, compareSemver, computeNextVersion, tagVersions } from '../scripts/bump-version.mjs';

test('SemVer bump steigert patch, minor und major exakt nach Standard', () => {
  assert.equal(bumpSemver('1.2.3', 'patch'), '1.2.4');
  assert.equal(bumpSemver('1.2.3', 'minor'), '1.3.0');
  assert.equal(bumpSemver('1.2.3', 'major'), '2.0.0');
  assert.throws(() => bumpSemver('01.2.3', 'patch'));
  assert.throws(() => bumpSemver('1.2.3', 'build'));
  assert.ok(compareSemver('1.10.0', '1.9.9') > 0);
});

test('Nächste Version berücksichtigt auch bereits vorhandene höhere Release-Tags', () => {
  const tags = tagVersions(['v1.0.0', 'v1.4.2', 'not-a-version', 'refs/tags/v2.0.0']);
  assert.deepEqual(tags, ['1.0.0', '1.4.2', '2.0.0']);
  assert.equal(computeNextVersion('1.0.0', tags, 'patch'), '2.0.1');
  assert.equal(computeNextVersion('2.0.0', [], 'minor'), '2.1.0');
});

test('CLI aktualisiert package.json und package-lock.json gemeinsam', () => {
  const dir = mkdtempSync(join(tmpdir(), 'worleco-semver-'));
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.2.3' }, null, 2));
    writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ name: 'x', version: '1.2.3', packages: { '': { name: 'x', version: '1.2.3' } } }, null, 2));
    execFileSync(process.execPath, [new URL('../scripts/bump-version.mjs', import.meta.url).pathname, '--dir', dir, '--bump', 'minor']);
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const lock = JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8'));
    assert.equal(pkg.version, '1.3.0');
    assert.equal(lock.version, '1.3.0');
    assert.equal(lock.packages[''].version, '1.3.0');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
