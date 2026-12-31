import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseSemver(version) {
  const match = SEMVER_RE.exec(String(version));
  if (!match) throw new Error(`Invalid semantic version: ${version}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function bumpSemver(version, kind = 'patch') {
  const [major, minor, patch] = parseSemver(version);
  if (kind === 'major') return `${major + 1}.0.0`;
  if (kind === 'minor') return `${major}.${minor + 1}.0`;
  if (kind === 'patch') return `${major}.${minor}.${patch + 1}`;
  throw new Error(`Invalid bump type: ${kind} (expected major, minor or patch)`);
}

export function compareSemver(a, b) {
  const pa = parseSemver(a), pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function tagVersions(tags) {
  const versions = [];
  for (const tag of tags) {
    const name = String(tag).replace(/^refs\/tags\//, '').replace(/^v/, '');
    if (SEMVER_RE.test(name)) versions.push(name);
  }
  return versions;
}

export function computeNextVersion(currentVersion, tags = [], kind = 'patch') {
  parseSemver(currentVersion);
  const candidates = [currentVersion, ...tagVersions(tags)];
  const highest = candidates.reduce((best, v) => compareSemver(v, best) > 0 ? v : best, currentVersion);
  return bumpSemver(highest, kind);
}

function argValue(args, flag, fallback) {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : fallback;
}

export function bumpProjectVersions(directory, kind = 'patch', tags = []) {
  const pkgPath = join(directory, 'package.json');
  const lockPath = join(directory, 'package-lock.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const next = computeNextVersion(pkg.version, tags, kind);
  pkg.version = next;
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  if (existsSync(lockPath)) {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
    lock.version = next;
    if (lock.packages && lock.packages['']) lock.packages[''].version = next;
    writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
  }
  return next;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const kind = argValue(args, '--bump', 'patch');
  const directory = resolve(process.cwd(), argValue(args, '--dir', '.'));
  const tagsText = process.env.BUMP_EXTRA_TAGS || '';
  const next = bumpProjectVersions(directory, kind, tagsText.split(/\s+/).filter(Boolean));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${next}\n`);
  process.stdout.write(`Next semantic version: ${next}\n`);
}
