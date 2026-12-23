import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import Module from 'manifold-3d';
import { references, verify } from './reference.mjs';
import { matrixDefaults } from '../src/matrix.js';
import { generateAssembly } from '../src/assembly.js';
import { serializeConfig, validateConfig } from '../src/config.js';
import { createHistory } from '../src/history.js';
import { rayX } from '../tests/ray.js';
import { encodeSTL } from '../src/stl.js';
import { encodeZIP } from '../src/zip.js';
import { opticalInput, createOpticalAudit } from '../src/optics.js';

const wasm = await Module();
wasm.setup();
const rows = [], now = () => performance.now();
const hash = data => createHash('sha256').update(data).digest('hex');
const sample = { angle: 9, azimuth: 37 };
function verifyEngraving(config, model) {
  const d = validateConfig(config), p = model.parameters;
  const z = (d.markZ ?? (d.gridStart ?? 0) + p.height / 2) - p.markHeight / 4;
  const body = model.components.find(piece => piece.id === 'body');
  const bottom = rayX(body, z, 0, -Math.PI / 2).at(-1);
  const opposite = rayX(body, z, 0, Math.PI / 2).at(-1);
  const inside = p.construction === 'integral' ? d.openingRadius : d.pocketRadius;
  assert.ok(Math.abs(opposite - bottom - p.markDepth) < 3e-4, 'Measured engraving depth');
  assert.ok(bottom * d.cos - inside >= 0.6 * (opposite * d.cos - inside) - 3e-4, 'Remaining wall');
}
function run(config) {
  const start = now();
  const model = generateAssembly(wasm, config);
  const generated = now();
  const audit = createOpticalAudit(wasm, opticalInput(model));
  const prepared = now();
  try {
    const map = audit.measure(sample);
    const measured = now();
    const curve = audit.curve(sample);
    const projected = now();
    const files = [...model.components, ...model.coupons].map((p, i) =>
      ({ name: i + '-' + p.id + '.stl', data: encodeSTL(p.positions, p.indices) }));
    const encoded = now();
    encodeZIP(files);
    const packed = now();
    verifyEngraving(config, model);
    const metrics = { generation: generated - start, prepare: prepared - generated,
      map: measured - prepared, curve: projected - measured, stl: encoded - projected, zip: packed - encoded };
    const signatures = { stl: files.map(f => hash(new Uint8Array(f.data))),
      json: hash(JSON.stringify(serializeConfig(model.parameters))), optics: hash(JSON.stringify([map, curve])) };
    return { metrics, signatures, triangles: model.stats.triangles };
  } finally { audit.dispose(); }
}

const replay = process.argv.includes('--history');
const repeats = replay || process.argv.includes('--repeat') ? 3 : 1;
const baseline = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const cases = [...references()];
assert.equal(cases.length, 90);
// Bookend the real configurations with two edits so even the first and
// last cases must be recovered by both undo and redo.
const history = createHistory();
let active = { config: matrixDefaults(), id: 'initial' };
function recover(pass) {
  if (!replay) return cases;
  if (!pass) {
    for (const item of [...cases, { config: matrixDefaults(), id: 'reset' }]) {
      history.record(active, { kind: 'import' });
      active = item;
    }
    return cases;
  }
  const direction = pass === 1 ? 'undo' : 'redo';
  const restored = cases.map(() => (active = history.move(direction, active)));
  active = history.move(direction, active);
  assert.equal(active.id, pass === 1 ? 'initial' : 'reset');
  assert.deepEqual(pass === 1 ? [...restored].reverse() : restored, cases);
  return restored;
}
run(matrixDefaults());
for (let i = 0; i < repeats; i++) {
  const pass = recover(i).map(({ id, config }) => ({ id, ...run({ ...config }) }));
  if (replay && i === 1) pass.reverse();
  if (baseline) verify(pass, baseline);
  if (i === 0) rows.push(...pass);
  else for (const [j, item] of pass.entries()) {
    const row = rows[j];
    assert.deepEqual(item.signatures, row.signatures, row.id);
    row.samples ??= [row.metrics];
    row.samples.push(item.metrics);
  }
}
if (repeats > 1) for (const row of rows) {
  row.metrics = Object.fromEntries(Object.keys(row.metrics).map(key =>
    [key, row.samples.map(m => m[key]).sort((a, b) => a - b)[1]]));
}
function summary(data) {
  return Object.fromEntries(Object.keys(data[0].metrics).map(key => {
    const values = data.map(r => r.metrics[key]).sort((a, b) => a - b);
    const percentile = p => +values[Math.ceil(p * values.length) - 1].toFixed(2);
    return [key, { p50: percentile(.5), p95: percentile(.95), max: percentile(1) }];
  }));
}
const version = JSON.parse(readFileSync('package.json')).version;
const report = { version, node: process.version, repeats, replay, summary: summary(rows), rows };
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/benchmark-' + version + '.json', JSON.stringify(report, null, 2));
console.table(report.summary);
