import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import Module from 'manifold-3d';
import { AXES, resolveMatrix, matrixDefaults } from '../src/matrix.js';
import { generateAssembly } from '../src/assembly.js';
import { serializeConfig } from '../src/config.js';
import { encodeSTL } from '../src/stl.js';
import { encodeZIP } from '../src/zip.js';
import { opticalInput, createOpticalAudit } from '../src/optics.js';

const wasm = await Module();
wasm.setup();
const rows = [], now = () => performance.now();
const hash = data => createHash('sha256').update(data).digest('hex');
const axes = Object.entries({ ...AXES, oRingCount: ['none', 'one', 'two'] })
  .reduce((a, [key, values]) => a.flatMap(row => values.map(v => ({ ...row, [key]: v }))), [{}]);
const sample = { angle: 9, azimuth: 37 };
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
    const metrics = { generation: generated - start, prepare: prepared - generated,
      map: measured - prepared, curve: projected - measured, stl: encoded - projected, zip: packed - encoded };
    const signatures = { stl: files.map(f => hash(new Uint8Array(f.data))),
      json: hash(JSON.stringify(serializeConfig(model.parameters))), optics: hash(JSON.stringify([map, curve])) };
    return { metrics, signatures, triangles: model.stats.triangles };
  } finally { audit.dispose(); }
}

run(matrixDefaults());
for (const a of axes) {
  let valid;
  try { valid = resolveMatrix(a); }
  catch (e) { if (e.code?.startsWith('error.')) continue; throw e; }
  rows.push({ id: Object.values(a).join('/'), ...run(matrixDefaults(valid)) });
}
assert.equal(rows.length, 90);
function summary(data) {
  return Object.fromEntries(Object.keys(data[0].metrics).map(key => {
    const values = data.map(r => r.metrics[key]).sort((a, b) => a - b);
    const percentile = p => +values[Math.ceil(p * values.length) - 1].toFixed(2);
    return [key, { p50: percentile(.5), p95: percentile(.95), max: percentile(1) }];
  }));
}
const version = JSON.parse(readFileSync('package.json')).version;
const report = { version, node: process.version, summary: summary(rows), rows };
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/benchmark-' + version + '.json', JSON.stringify(report, null, 2));
console.table(report.summary);
if (process.argv[2]) {
  const baseline = JSON.parse(readFileSync(process.argv[2]));
  const fingerprints = records => records.map(({ id, signatures }) => ({ id, ...signatures }));
  assert.deepEqual(fingerprints(rows), fingerprints(baseline.rows));
  console.log('Identical STL, JSON and optical results:', rows.length);
}
