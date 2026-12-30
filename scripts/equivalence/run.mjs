import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { differences } from './compare.mjs';

const modes = {
  comparison: ['v4.2.0', '2346156facadc923abdac1bc016b3a6866383c6a', 'compare'],
  library: ['v4.1.0', '25c170620f6aa930e85fb4d97389699f17df01a5', 'library'],
  recovery: ['v4.0.0', '3f101093324a717cd701185fd000c7db6d5defdc', 'recover'],
  candidate: ['v3.6.0', '1b62b059045e3466c1852680b70a100b36673218', 'candidate'],
};
const mode = Object.keys(modes).find(key => process.argv.includes('--' + key)) ?? 'candidate';
const [tag, pinned, scenario] = modes[mode];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const commit = git('rev-parse', tag + '^{commit}');
assert.equal(commit, pinned, 'Unexpected reference tag');
const self = process.argv.includes('--self');
const out = resolve('artifacts/equivalence', self ? 'control' : mode);
mkdirSync(out, { recursive: true });
const dir = mkdtempSync(out + '/trees-');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const save = (name, value) => writeFileSync(out + '/' + name + '.json', JSON.stringify(value, null, 2));
const probe = fileURLToPath(new URL('./probe.mjs', import.meta.url));
const info = { tag, commit, head: git('rev-parse', 'HEAD'), node: process.version, self };
save('summary', { ...info, passed: false, state: 'running' });

function run(name) {
  const cwd = dir + '/' + name;
  const identity = name === 'comparison' && !self ? scenario : mode === 'candidate' ? 'reference' : 'candidate';
  execFileSync(process.execPath, [probe, identity], { cwd, stdio: 'inherit' });
  const result = read(cwd + '/results.json');
  save(name, result);
  return result;
}

try {
  const base = dir + '/baseline', copy = dir + '/comparison';
  mkdirSync(base);
  execFileSync('git', ['archive', '--format=tar', '--output=' + dir + '/source.tar', commit,
    'package.json', 'package-lock.json', 'src', 'examples', 'tests/fixtures']);
  execFileSync('tar', ['-xf', dir + '/source.tar', '-C', base]);
  const locked = read(base + '/package-lock.json').packages['node_modules/manifold-3d'];
  const current = read('package-lock.json').packages['node_modules/manifold-3d'];
  assert.equal(locked.integrity, current.integrity);
  assert.equal(locked.version, read('node_modules/manifold-3d/package.json').version);
  info.kernel = locked.version;
  mkdirSync(copy);
  for (const path of ['examples', 'tests', 'package.json']) cpSync(base + '/' + path, copy + '/' + path, { recursive: true });
  cpSync(self ? base + '/src' : 'src', copy + '/src', { recursive: true });
  const expected = run('baseline');
  const fixed = read(base + '/tests/fixtures/reference.json');
  assert.equal(Object.keys(fixed).length, 90);
  for (const [id, signature] of Object.entries(fixed)) assert.equal(expected.models[id]?.signature, signature, id);
  const actual = run('comparison');
  const changes = differences(expected, actual, { identity: !self && mode === 'candidate' });
  const reopen = fileURLToPath(new URL('./reopen.mjs', import.meta.url));
  execFileSync(process.execPath, [reopen, copy + '/exchange.json', tag], { cwd: base, stdio: 'inherit' });
  const reopened = read(base + '/reopened.json');
  if (self) {
    // Mutate only the in-memory copy, after saving its unmodified results.
    const id = Object.keys(fixed)[0];
    const rejected = Object.keys(actual.matrix).find(key => actual.matrix[key].code);
    actual.models[id].dimensions.fitEntrance += 0.1;
    actual.models[id].audit = 'missing-interference';
    actual.models[id].analysis.maps[0] = 'shifted-map';
    actual.models[id].analysis.coupon = 'wrong-sample';
    actual.models[id].presentation.dimensions[0][1] = 'wrong-dimension';
    actual.models[id].presentation.localized.en.guide = 'wrong-guide';
    actual.matrix[rejected].code = 'error.injected';
    actual.models[id].files.body.raw = 'damaged';
    actual.models[id].files['en/config'].name = 'renamed.json';
    actual.models[id].events[3].data.format = 'invalid-format';
    actual.resolutions[id].limits = 'different-bound';
    actual.resolutions[id].plan = 'reversed-clearance';
    const detected = differences(expected, actual);
    assert.deepEqual(detected.map(d => d.path), [
      ['matrix', rejected, 'code'],
      ['models', id, 'dimensions', 'fitEntrance'],
      ['models', id, 'audit'],
      ['models', id, 'analysis', 'maps', '0'],
      ['models', id, 'analysis', 'coupon'],
      ['models', id, 'presentation', 'dimensions', '0', '1'],
      ['models', id, 'presentation', 'localized', 'en', 'guide'],
      ['models', id, 'files', 'body', 'raw'],
      ['models', id, 'files', 'en/config', 'name'],
      ['models', id, 'events', '3', 'data', 'format'],
      ['resolutions', id, 'plan'],
      ['resolutions', id, 'limits'],
    ]);
    save('negative-controls', detected);
  }
  const matrix = Object.keys(fixed).map(id => expected.models[id]);
  const summary = { ...info, passed: !changes.length, changes: changes.length,
    counts: Object.fromEntries(Object.entries(expected).filter(([k]) => k !== 'coverage').map(([k, v]) => [k, Object.keys(v).length])),
    probes: expected.coverage,
    reopened,
    downloadChecks: Object.values(expected.models).reduce((n, m) => n + Object.keys(m.files).length, 0),
    events: Object.values(expected.models).reduce((n, m) => n + m.events.length, 0),
    dimensionLinks: Object.values(expected.models).reduce((n, m) => n + m.presentation.dimensions.length, 0),
    pieceViews: Object.values(expected.models).reduce((n, m) => n + m.presentation.projections.length, 0),
    extraMaps: Object.values(expected.models).reduce((n, m) => n + m.analysis.maps.length, 0),
    shiftedCurves: Object.values(expected.models).filter(m => m.analysis.shifted).length,
    matrixSTL: matrix.reduce((n, m) => n + m.stl.length, 0),
    historicalSTL: Object.values(expected.models).filter(m => !matrix.includes(m)).reduce((n, m) => n + m.stl.length, 0),
    archives: Object.values(expected.models).flatMap(m => Object.values(m.files)).filter(f => f.updated).length };
  save('changes', changes);
  save('summary', summary);
  console.log(summary);
  if (changes.length) {
    console.error(changes.slice(0, 5));
    process.exitCode = 1;
  }
} catch (error) {
  save('summary', { ...info, passed: false, state: 'aborted', message: error.message });
  throw error;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
