import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { matrixDefaults } from '../src/matrix.js';
import { header, PROTOCOL } from '../src/application/protocol.js';
import { serializeConfig } from '../src/io/config.js';
import { polygonArea } from '../src/geometry.js';
import { encodeSTL } from '../src/io/stl.js';
import { localizeModel } from '../src/model-text.js';
import { createOpticalAudit, throughCell, opticalInput } from '../src/optics.js';
import { opticalJobs } from '../src/optical-view.js';

const wasm = await Module(); wasm.setup();
const make = (axes, values) => generateAssembly(wasm, { ...matrixDefaults(axes), ...values });
const close = (x, y, tol = .001) => assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y);
function inspect(model, run = audit => audit.measure()) {
  const audit = createOpticalAudit(wasm, opticalInput(model));
  try { return run(audit); } finally { audit.dispose(); }
}

test('axial pass uses clipped apertures and excludes residuals filled with material', () => {
  const regular = make({ position: 'internal' }), a = inspect(regular);
  const b = inspect(make({ position: 'internal' }, { wall: 0.8 }));
  const c = inspect(make({ position: 'internal' }, { perimeterPolicy: 'close', residualWidth: 0.8 }));
  close(a.net, 757.19644);
  close(b.net, 681.35968);
  close(a.aperture, b.aperture);
  close(a.web + a.net, a.aperture);
  assert.equal(a.total, 121);
  assert.equal(a.hidden, 0);
  assert.ok(c.total < a.total && c.open < a.open);
  assert.equal(c.total - c.partial, a.total - a.partial);
});

test('the measured optic face obscures 24 holes and reduces the area without double counting', () => {
  const model = make({ position: 'external', construction: 'visor' });
  const a = inspect(model);
  close(a.open, 725.5831);
  close(a.net, 596.5285);
  close(a.rimArea, Math.PI * 16.5 ** 2);
  assert.equal(a.hidden, 24);
  assert.deepEqual(a.losses.map(l => l.key), ['rim']);
  const copy = opticalInput(model);
  copy.components.push({ ...copy.components[0] });
  const audit = createOpticalAudit(wasm, copy);
  try {
    const b = audit.measure({ angle: 12, azimuth: 53 });
    const once = inspect(model, a => a.measure({ angle: 12, azimuth: 53 }));
    close(b.net, once.net);
    close(b.extra, b.losses.reduce((s, l) => s + l.area, 0));
  } finally { audit.dispose(); }
});

test('each ray must stay in one convex cell, with the expected flat and corner limits', () => {
  const h = Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)]);
  close(polygonArea(throughCell(h, 0, 0)), 1.5 * Math.sqrt(3));
  assert.equal(throughCell(h, 0, 1.74).length, 0);
  assert.ok(polygonArea(throughCell(h, 1.74, 0)) > 0);
  assert.equal(throughCell(h, 2.01, 0).length, 0);
  // One full pitch would align different cells in a global image overlap.
  const m = make({ position: 'internal' });
  inspect(m, audit => {
    const angle = Math.atan2(3.6, 8) * 180 / Math.PI;
    const none = audit.measure({ angle, azimuth: 90 });
    assert.equal(none.net, 0);
    assert.equal(none.hidden, m.stats.cells);
    assert.equal(audit.measure({ angle: 89.9 }).net, 0);
    assert.throws(() => audit.measure({ angle: 90 }), RangeError);
    assert.throws(() => audit.measure({ angle: -1 }), RangeError);
  });
});

test('rotating the grid and the incident direction together preserves the isolated opening', () => {
  const m = make({ position: 'internal' }), rotated = make({ position: 'internal' }, { rotation: 30 });
  const shallow = make({ position: 'internal' }, { height: 4 });
  const pass = (model, angle, azimuth) => inspect(model, a => a.measure({ angle, azimuth }).angular);
  close(pass(m, 10, 0), pass(m, 10, 60));
  close(pass(m, 10, 0), pass(rotated, 10, 30));
  close(pass(m, 0, 0), pass(m, 0, 98));
  close(pass(m, 10, 0), pass(shallow, Math.atan(2 * Math.tan(Math.PI / 18)) * 180 / Math.PI, 0));
  assert.ok(pass(m, 21, 0) > 0);
  close(pass(m, 21, 90), 0);
});

// Independent ray/triangle test in assembled STL coordinates, from the front
// plane towards -Z (and backwards for the parts in front of the grid).
function hit(part, x, y, z, u, v) {
  const { positions: p, indices: f } = part;
  for (let i = 0; i < f.length; i += 3) {
    const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3;
    const ex = p[b] - p[a], ey = p[b + 1] - p[a + 1], ez = p[b + 2] - p[a + 2];
    const fx = p[c] - p[a], fy = p[c + 1] - p[a + 1], fz = p[c + 2] - p[a + 2];
    const hx = v * fz + fy, hy = -fx - u * fz, hz = u * fy - v * fx;
    const det = ex * hx + ey * hy + ez * hz;
    if (Math.abs(det) < 1e-12) continue;
    const dx = x - p[a], dy = y - p[a + 1], dz = z - p[a + 2];
    const s = (dx * hx + dy * hy + dz * hz) / det;
    if (s < 0 || s > 1) continue;
    const t = (u * (dy * ez - dz * ey) + v * (dz * ex - dx * ez) - (dx * ey - dy * ex)) / det;
    if (t >= 0 && t + s <= 1) return true;
  }
  return false;
}

function contains(contours, x, y) {
  let inside = false;
  for (const poly of contours) {
    let [a, b] = poly.at(-1);
    for (const [c, d] of poly) {
      if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
      a = c; b = d;
    }
  }
  return inside;
}

for (const construction of ['visor', 'retainer']) {
  test(construction + ' map matches independent oblique rays through the final moving assembly', () => {
    const model = make({ position: 'external', construction, retention: 'sleeve' });
    const { grid, parameters: p, dimensions: d, reference } = model;
    const angle = 11, azimuth = 31, rad = Math.PI / 180;
    const u = Math.tan(angle * rad) * Math.cos(azimuth * rad);
    const v = Math.tan(angle * rad) * Math.sin(azimuth * rad);
    inspect(model, audit => {
      for (const axial of [construction === 'visor' ? -100 : 0, 100]) {
        const r = audit.measure({ angle, azimuth, radial: 100, direction: axial === 100 ? 122 : 316, axial });
        const { x, y, z } = r.offset, tip = d.gridStart + p.height;
        close(Math.hypot(x, y), p.cartridgeClearance / 2);
        close(z, axial === 100 ? model.audit.travel.high : model.audit.travel.low);
        for (let i = 0; i < 160; i++) {
          const radius = grid.radius * Math.sqrt((i + 0.31) / 160);
          const a = radius * Math.cos(i * 2.4), b = radius * Math.sin(i * 2.4);
          const blocked = reference && Math.hypot(a + x + u * (tip + z - reference.z),
            b + y + v * (tip + z - reference.z)) > reference.innerRadius;
          const expected = !blocked && !model.components.some(part => part.id === 'cartridge'
            ? hit(part, a, b, tip, u, v) : hit(part, a + x, b + y, tip + z, u, v));
          assert.equal(contains(r.visible, a, b), expected, JSON.stringify({ axial, a, b }));
        }
      }
      assert.throws(() => audit.measure({ radial: 101 }), RangeError);
    });
  });
}

test('the map attributes clipping by internal ribs, a shoulder and female threads', () => {
  for (const [axes, values, key] of [
    [{ retention: 'sleeve' }, { ribCount: 2, ribWidth: 1, ribHeight: 0.2, innerFit: -0.1, interference: true }, 'ribs'],
    [{ stop: 'shoulder' }, {}, 'shoulder'], [{ retention: 'threaded' }, {}, 'thread'],
  ]) {
    const model = make({ position: 'external', ...axes }, values);
    const r = inspect(model, a => a.measure({ angle: 9 }));
    assert.ok(r.losses.some(loss => loss.key === key && loss.area > 0), key);
    close(r.losses.reduce((sum, loss) => sum + loss.area, 0), r.extra);
  }
});

test('changing angle or leaving the view cancels queued results and late errors', () => {
  const workers = [], replies = [];
  const jobs = opticalJobs(() => {
    const task = { postMessage(data) { task.last = data; }, terminate() { task.stopped = true; } };
    workers.push(task);
    return task;
  });
  const model = {};
  const start = () => jobs.run({ chart: true, model, options: {} }, ({ result, samples, failed }) =>
    replies.push(failed ? 'failed' : result?.angle ?? samples.map(s => s.angle)));
  const map = id => ({ data: { ...header('optics', id, id), result: { angle: id } } });
  const curve = id => ({ data: { ...header('optics', id, id), samples: [{ angle: id }] } });
  start();
  workers[0].onmessage(map(1));
  start();
  assert.ok(workers[0].stopped);
  workers[0].onmessage(curve(1));
  workers[0].onerror();
  workers[1].onmessage(map(2));
  workers[1].onmessage(curve(2));
  assert.equal(workers[1].last.model, model);
  start();
  assert.equal(workers.length, 2);
  assert.equal(workers[1].last.model, undefined);
  workers[1].onmessage(curve(2));
  workers[1].onmessage(map(3));
  workers[1].onmessage(curve(3));
  jobs.dispose();
  assert.deepEqual(workers[1].last, { protocol: PROTOCOL, release: true });
  start(); jobs.cancel();
  workers[2].onmessage(map(4));
  assert.ok(workers[2].stopped);
  assert.deepEqual(replies, [1, 2, [2], 3, [3]]);
});

test('curve, translation and inspection leave STL buffers and JSON unchanged', () => {
  const model = make({ position: 'external', construction: 'retainer', retention: 'slotted' });
  const files = () => [...model.components, ...model.coupons].map(c => new Uint8Array(encodeSTL(c.positions, c.indices)));
  const before = files(), json = serializeConfig(model.parameters);
  const opts = { azimuth: 73, axial: 100, radial: 100, direction: 48 };
  const curve = inspect(localizeModel(model, 'es'), a => a.curve(opts));
  const other = inspect(localizeModel(model, 'en'), a => a.curve(opts));
  assert.deepEqual(other, curve);
  close(curve[0].net, inspect(model, a => a.measure(opts)).net);
  close(curve.at(-1).net, 0);
  assert.ok(curve.every(s => s.net >= 0 && s.net <= s.angular));
  assert.deepEqual(files(), before);
  assert.deepEqual(serializeConfig(model.parameters), json);
});
