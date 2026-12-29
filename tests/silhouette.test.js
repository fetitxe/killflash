import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { createSilhouetteTopology, writeSilhouette } from '../src/silhouette.js';
import { defaultsForMode } from '../src/io/legacy.js';
import { generateAssembly } from '../src/assembly.js';
import { encodeSTL } from '../src/io/stl.js';

function cylinder({ alternate = false, upperRadius = 20 } = {}) {
  const positions = [], indices = [], n = 96;
  for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n;
    positions.push(20 * Math.cos(a), 20 * Math.sin(a), 0,
      upperRadius * Math.cos(a), upperRadius * Math.sin(a), 8);
  }
  positions.push(0, 0, 0, 0, 0, 8);
  for (let i = 0; i < n; i++) {
    const a = 2 * i, b = 2 * ((i + 1) % n), c = a + 1, d = b + 1;
    indices.push(...(alternate ? [a, b, c, b, d, c] : [a, b, d, a, d, c]), 2 * n, b, a, 2 * n + 1, c, d);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
function lines(mesh, direction) {
  const topology = createSilhouetteTopology(mesh.positions, mesh.indices);
  const output = new Float32Array(topology.points.length);
  return output.subarray(0, writeSilhouette(topology, direction, output) * 3);
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} ≠ ${b}`);

test('a triangulated plane never acquires an interior silhouette diagonal', () => {
  const mesh = { positions: new Float32Array([0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) };
  for (const direction of [[0, 0, 1], [1, 0, 0], [1, 2, -3]]) assert.equal(lines(mesh, direction).length, 0);
});

test('cylinder side view restores exactly two full-height lateral contours without facet diagonals', () => {
  const result = lines(cylinder(), [1, 0, 0]);
  assert.equal(result.length, 12);
  for (let i = 0; i < result.length; i += 6) {
    near(result[i], 0); near(result[i + 3], 0);
    near(Math.abs(result[i + 1]), 20); near(result[i + 1], result[i + 4]);
    near(Math.abs(result[i + 2] - result[i + 5]), 8);
  }
});

test('lateral contours follow camera rotation and disappear in axial plan view', () => {
  const mesh = cylinder(), front = lines(mesh, [1, 0, 0]), side = lines(mesh, [0, 1, 0]);
  assert.equal(side.length, 12); assert.notDeepEqual(front, side);
  for (let i = 0; i < side.length; i += 3) { near(Math.abs(side[i]), 20); near(side[i + 1], 0); }
  assert.equal(lines(mesh, [0, 0, 1]).length, 0);
});

test('changing quad triangulation does not change the silhouette; tapered surfaces retain sloping sides', () => {
  assert.deepEqual(lines(cylinder(), [1, 0, 0]), lines(cylinder({ alternate: true }), [1, 0, 0]));
  const result = lines(cylinder({ upperRadius: 16 }), [1, 0, 0]);
  assert.equal(result.length, 12);
  for (let i = 0; i < result.length; i += 3) near(Math.hypot(result[i], result[i + 1]), result[i + 2] === 0 ? 20 : 16);
});

test('real engraved body gains lateral silhouettes without changing printable mesh buffers or binary STL', async () => {
  const wasm = await Module(); wasm.setup();
  const model = generateAssembly(wasm, { ...defaultsForMode('outer'), construction: 'visor', height: 3 });
  for (const piece of model.components) {
    const before = encodeSTL(piece.positions, piece.indices);
    const positions = piece.positions.slice(), indices = piece.indices.slice();
    const result = lines(piece, [1, 0, 0]);
    if (piece.id === 'body') {
      assert.ok(result.length > 0);
      let longSide = false;
      for (let i = 0; i < result.length; i += 6) if (Math.abs(result[i + 2] - result[i + 5]) > 7) longSide = true;
      assert.ok(longSide);
    }
    assert.deepEqual(piece.positions, positions); assert.deepEqual(piece.indices, indices);
    assert.deepEqual(encodeSTL(piece.positions, piece.indices), before);
  }
});
