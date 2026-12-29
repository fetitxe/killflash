import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import Module from 'manifold-3d';
import { references } from '../reference.mjs';
import { snapshots, save } from './trees.mjs';

// Investigate generation separately when a whole-batch comparison raises an
// alert. Pair identical inputs back to back, reversing their order each lap.
async function engine(root, encoder) {
  const load = file => import(pathToFileURL(join(root, 'src', file)));
  const { generateAssembly } = await load('assembly.js');
  const { encodeSTL } = await load(encoder);
  const wasm = await Module();
  wasm.setup();
  return {
    generate: config => generateAssembly(wasm, config),
    signatures: model => [...model.components, ...model.coupons].map(piece =>
      createHash('sha256').update(new Uint8Array(encodeSTL(piece.positions, piece.indices))).digest('hex')),
  };
}

const percentile = (values, p) => values.toSorted((a, b) => a - b)[Math.ceil(p * values.length) - 1];
const percent = (a, b) => +(100 * (b / a - 1)).toFixed(2);
await snapshots('generation', async ({ baseline, candidate, out }) => {
  const engines = [await engine(baseline, 'stl.js'), await engine(candidate, 'io/stl.js')];
  const cases = [...references()];
  assert.equal(cases.length, 90);
  for (const e of engines) e.generate({ ...cases[0].config });
  const samples = [];
  for (let lap = 1; lap <= 3; lap++) {
    const rows = [];
    let stl = 0;
    for (const [index, { id, config }] of cases.entries()) {
      const first = (index + lap) % 2, order = [first, 1 - first];
      const times = [], models = [];
      for (const i of order) {
        const input = { ...config };
        const start = performance.now();
        models[i] = engines[i].generate(input);
        times[i] = performance.now() - start;
      }
      const [old, current] = engines.map((e, i) => e.signatures(models[i]));
      assert.deepEqual(current, old, id);
      stl += current.length;
      rows.push({ id, first: first ? 'candidate' : 'baseline', baseline: times[0], candidate: times[1] });
    }
    assert.equal(stl, 340);
    const base = percentile(rows.map(r => r.baseline), .95);
    const current = percentile(rows.map(r => r.candidate), .95);
    const sample = { lap, stl, base, current, percent: percent(base, current),
      medianPairedChange: percent(1, percentile(rows.map(r => r.candidate / r.baseline), .5)) };
    samples.push(sample);
    console.log(sample);
    save(join(out, 'pairs-' + lap + '.json'), rows);
  }
  return { samples, alert: samples.filter(s => s.current > s.base * 1.1).length >= 2 };
})
