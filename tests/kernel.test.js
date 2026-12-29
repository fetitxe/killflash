import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { trackNative } from '../scripts/track-native.mjs';
import { nativeScope, withResources } from '../src/kernel/resources.js';
import { generateAssembly } from '../src/assembly.js';
import { generateMesh, DEFAULTS } from '../src/geometry.js';
import { matrixDefaults } from '../src/matrix.js';
import { createOpticalAudit, opticalInput } from '../src/optics.js';
import { encodeSTL } from '../src/io/stl.js';

const wasm = await Module();
wasm.setup();
const adapter = matrixDefaults({ position: 'external', construction: 'retainer', retention: 'sleeve' });

test('reverse cleanup is idempotent and attempts every destructor even when several fail', () => {
  const order = [];
  const handle = (n, fail = false) => ({ delete() {
    order.push(n);
    if (fail) throw new Error('delete ' + n);
  } });
  const primary = new Error('primary');
  assert.throws(() => withResources(own => {
    const first = own(handle(1));
    own(handle(2, true));
    own(first);
    own(handle(3, true));
    throw primary;
  }), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, primary);
    assert.deepEqual(error.errors.map(e => e.message), ['primary', 'delete 3', 'delete 2']);
    return true;
  });
  assert.deepEqual(order, [3, 2, 1]);
  const scope = nativeScope();
  scope.own(handle(4));
  scope.dispose();
  scope.dispose();
  assert.throws(() => scope.own(handle(5)), /Closed/);
  assert.deepEqual(order, [3, 2, 1, 4]);
});

function failureAt(name, occurrence = 1) {
  let count = 0;
  const fault = new Error('injected ' + name);
  const tracker = trackNative(wasm, operation => {
    if (operation === name && ++count === occurrence) throw fault;
  });
  const matches = error => error === fault || error.cause === fault;
  return { tracker, matches };
}

test('failed intermediate and final operations discard the complete assembly and release all native handles', () => {
  for (const [name, occurrence] of [
    ['CrossSection', 2], ['_Extrude', 2], ['_Revolve', 2], ['add', 1], ['intersect', 1],
    ['project', 2], ['slice', 3], ['getMesh', 7], ['Manifold', 3], ['Manifold', 6],
    ['delete:contours', 1], ['delete:_ToPolygons', 1], ['delete:project', 2],
    ['delete:Manifold', 2],
  ]) {
    const { tracker, matches } = failureAt(name, occurrence);
    const label = name + '/' + occurrence;
    assert.throws(() => generateAssembly(tracker.wasm, adapter), matches, label);
    tracker.balanced(label);
  }
  // Recover on the same WASM module.
  const tracker = trackNative(wasm);
  const result = generateAssembly(tracker.wasm, adapter);
  assert.deepEqual(result.components.map(c => c.id), ['body', 'cartridge', 'retainer', 'sleeve']);
  assert.equal(result.coupons.length, 4);
  tracker.balanced('recovery');
});

test('standalone extrusion, threaded input and slot cutters clean up during failures', () => {
  for (const [name, run] of [
    ['delete:_ToPolygons', module => generateMesh(module, DEFAULTS)],
    ['status', module => generateAssembly(module, matrixDefaults({ retention: 'threaded' }))],
    ['transform', module => generateAssembly(module, matrixDefaults({ position: 'external', retention: 'slotted' }))],
  ]) {
    const { tracker, matches } = failureAt(name);
    assert.throws(() => run(tracker.wasm), matches, name);
    tracker.balanced(name);
  }
});

test('failed projections release only the transient scope, failed initialisation releases all solids', () => {
  const model = generateAssembly(wasm, adapter);
  const input = opticalInput(model);
  const init = failureAt('Manifold', 3);
  assert.throws(() => createOpticalAudit(init.tracker.wasm, input), init.matches);
  init.tracker.balanced('optical creation');
  const { tracker, matches } = failureAt('project');
  const audit = createOpticalAudit(tracker.wasm, input);
  try {
    assert.equal(tracker.live, model.components.length);
    assert.throws(() => audit.measure({ angle: 4 }), matches);
    assert.equal(tracker.live, model.components.length);
    assert.ok(audit.measure({ angle: 4 }).net > 0);
  } finally { audit.dispose(); audit.dispose(); }
  tracker.balanced('optical disposal');
});

test('shared solids never share transferable STL buffers with their coupons or the kernel', () => {
  const model = generateAssembly(wasm, adapter);
  const all = [...model.components, ...model.coupons];
  const buffers = all.flatMap(c => [c.positions.buffer, c.indices.buffer]);
  assert.equal(new Set(buffers).size, buffers.length);
  const before = all.map(c => encodeSTL(c.positions, c.indices));
  const clone = structuredClone(model, { transfer: buffers });
  assert.ok(buffers.every(b => b.byteLength === 0));
  generateAssembly(wasm, matrixDefaults());
  const after = [...clone.components, ...clone.coupons].map(c => encodeSTL(c.positions, c.indices));
  assert.deepEqual(after, before);
});
