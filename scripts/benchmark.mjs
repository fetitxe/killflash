import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import Module from 'manifold-3d';
import { references, verify } from './reference.mjs';
import { matrixDefaults } from '../src/matrix.js';
import { generateAssembly } from '../src/assembly.js';
import { serializeConfig } from '../src/config.js';
import { encodeSTL } from '../src/stl.js';
import { encodeZIP } from '../src/zip.js';
import { opticalInput, createOpticalAudit } from '../src/optics.js';

const wasm = await Module();
wasm.setup();
const rows = [], now = () => performance.now();
const hash = data => createHash('sha256').update(data).digest('hex');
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

const repeats = process.argv.includes('--repeat') ? 3 : 1;
const baseline = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const cases = [...references()];
assert.equal(cases.length, 90);
run(matrixDefaults());
for (let i = 0; i < repeats; i++) {
  const pass = cases.map(({ id, config }) => ({ id, ...run({ ...config }) }));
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
const report = { version, node: process.version, repeats, summary: summary(rows), rows };
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/benchmark-' + version + '.json', JSON.stringify(report, null, 2));
console.table(report.summary);
