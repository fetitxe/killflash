import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import Module from 'manifold-3d';
import { references } from './reference.mjs';
import { trackNative } from './track-native.mjs';
import { verifyEngraving } from './verify-engraving.mjs';
import { generateAssembly } from '../src/assembly.js';

const laps = Number(process.argv[2] ?? 1);
assert.ok(Number.isSafeInteger(laps) && laps > 0);
const wasm = await Module();
wasm.setup();
const tracker = trackNative(wasm);
const matrix = [...references()];
assert.equal(matrix.length, 90);
const samples = [];
function verify({ id, config }) {
  const model = generateAssembly(tracker.wasm, config);
  tracker.balanced(id);
  verifyEngraving(config, model);
  const pieces = [...model.components, ...model.coupons];
  const buffers = pieces.flatMap(p => [p.positions.buffer, p.indices.buffer]);
  assert.equal(new Set(buffers).size, buffers.length, id);
  return pieces.length;
}
for (let lap = 1; lap <= laps; lap++) {
  let pieces = 0;
  for (const row of matrix) pieces += verify(row);
  assert.equal(pieces, 340);
  global.gc?.();
  const { heapUsed, arrayBuffers } = process.memoryUsage();
  const sample = { lap, pieces, ...tracker.stats, live: tracker.live, heapUsed, arrayBuffers };
  samples.push(sample);
  mkdirSync('artifacts/kernel', { recursive: true });
  writeFileSync('artifacts/kernel/audit.json', JSON.stringify({
    designsPerLap: matrix.length, samples, handles: Object.fromEntries(tracker.names),
  }, null, 2));
  console.log(JSON.stringify(sample));
}
