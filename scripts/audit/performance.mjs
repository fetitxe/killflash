import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { read, save, snapshots } from './trees.mjs';
import { verify } from '../reference.mjs';

// Each process warms up on the same initial insert before timing the 90 designs.
// Keep the full measurements, not just percentiles, to diagnose noisy runs.
await snapshots('performance', async ({ baseline, candidate, out }) => {
  const groups = { baseline, candidate }, batches = [];
  const manifest = join(baseline, 'tests/fixtures/reference.json');
  for (let lap = 1; lap <= 3; lap++) {
    const pair = {};
    for (const [label, cwd] of Object.entries(groups)) {
      console.log('Batch', lap, label);
      execFileSync(process.execPath, ['scripts/benchmark.mjs', manifest], { cwd, stdio: 'inherit' });
      const { version } = read(join(cwd, 'package.json'));
      const report = read(resolve(cwd, 'artifacts/benchmark-' + version + '.json'));
      verify(report.rows, manifest);
      assert.equal(report.rows.length, 90);
      assert.equal(report.rows.flatMap(row => row.signatures.stl).length, 340);
      save(join(out, label + '-' + lap + '.json'), report);
      pair[label] = report.summary;
    }
    batches.push(pair);
  }
  const metrics = {};
  for (const key of Object.keys(batches[0].baseline)) {
    const values = batches.map(pair => {
      const base = pair.baseline[key].p95, current = pair.candidate[key].p95;
      assert.ok(base > 0 && current > 0);
      return { base, current, percent: +((current / base - 1) * 100).toFixed(2) };
    });
    const alert = values.filter(v => v.current > v.base * 1.1).length >= 2;
    metrics[key] = { values, alert };
    console.log(key, values, alert ? 'review' : 'ok');
  }
  return { metrics, alerts: Object.keys(metrics).filter(key => metrics[key].alert) };
})
