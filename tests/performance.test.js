import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { workerSlot } from '../src/worker-slot.js';
import { encodeZIP } from '../src/zip.js';
import { validateMesh } from '../src/geometry.js';
import { positiveSection, polygonsOf, extrudeSection, revolveSection } from '../src/adapters/sections.js';

test('native contour copies and containers are released on early exits', () => {
  let live = 0;
  const fail = () => { throw Error('conversion'); };
  class Vector {
    constructor() { live++; }
    delete() { live--; }
    push_back() { fail(); }
    size() { return 1; }
    get() { return Object.assign(new Vector(), { get: fail }); }
  }
  const wasm = { Vector_vec2: Vector, Vector2_vec2: Vector, _Extrude: fail, _Revolve: fail };
  const section = { _ToPolygons: () => new Vector() };
  for (const convert of [() => positiveSection(wasm, [[[0, 0]]]), () => polygonsOf(section),
    () => extrudeSection(wasm, section, 2), () => revolveSection(wasm, section, 96)]) {
    assert.throws(convert, /conversion/);
    assert.equal(live, 0);
  }
});

function harness(options) {
  const tasks = [], results = [];
  const slot = workerSlot(() => {
    const task = {
      postMessage(data) { this.request = data; },
      terminate() { this.stopped = true; },
      respond() { this.onmessage({ data: { ...this.request, result: {} } }); },
    };
    tasks.push(task);
    return task;
  }, { kind: 'optics', ...options });
  const run = model => {
    slot.run({}, data => results.push(data.id), error => results.push(error), { model });
    return tasks.at(-1);
  };
  return { tasks, results, slot, run };
}

test('100 revisions discard interrupted jobs and bound worker reuse', () => {
  const { tasks, results, slot, run } = harness();
  for (let i = 1; i <= 100; i++) {
    const task = run();
    if (i % 25) task.respond();
    else {
      slot.cancel();
      task.respond();
      task.onerror();
    }
  }
  assert.equal(tasks.length, 8);
  assert.equal(results.length, 96);
  assert.ok(results.every(id => id % 25));
  assert.ok(tasks.every(w => w.stopped));
});

test('new model, worker error, clone failure and idle expiry recycle the kernel', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { results, run } = harness();
  const a = {}, b = {};
  const old = run(a);
  old.respond();
  const active = run(b);
  assert.ok(old.stopped);
  assert.equal(active.request.model, b);
  active.onmessageerror();
  assert.ok(active.stopped);
  const next = run(b);
  next.respond();
  next.postMessage = () => { throw Error('clone'); };
  run(b);
  assert.ok(next.stopped);
  const idle = run(b);
  idle.respond();
  t.mock.timers.tick(30001);
  assert.ok(idle.stopped);
  const hung = run(b);
  t.mock.timers.tick(25001);
  assert.ok(hung.stopped);
  hung.respond();
  assert.deepEqual(results, [1, 'error.workerRun', 3, 'error.workerRun', 5, 'error.timeout']);
});

test('ZIP stores the exact CRC32 of binary and UTF-8 payloads in both directories', () => {
  for (const data of [new Uint8Array(), Uint8Array.from({ length: 65537 }, (_, i) => i), 'Ángulo 9°']) {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const view = new DataView(encodeZIP([{ name: 'a', data }]));
    for (const offset of [14, 31 + bytes.length + 16]) assert.equal(view.getUint32(offset, true), crc32(bytes));
  }
});

test('fast validation rejects repeated, fractional, out-of-range and collinear vertices', () => {
  const v = new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]);
  for (const index of [1, -1, 1.5, 3, NaN])
    assert.throws(() => validateMesh(v, [0, 1, index]), { code: 'error.triangleInvalid' });
  assert.throws(() => validateMesh(v, [0, 1, 2]), { code: 'error.triangleDegenerate' });
});
