import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'manifold-3d';
import { DEFAULTS, createSection, generateMesh, validateParameters, validateMesh, polygonArea } from '../src/geometry.js';
import { encodeSTL } from '../src/stl.js';
const wasm = await Module(); wasm.setup();

function dimensions(positions) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) { const k = i % 3; min[k] = Math.min(min[k], positions[i]); max[k] = Math.max(max[k], positions[i]); }
  return { min, max, size: max.map((v, k) => v - min[k]) };
}

test('default dimensions, positive volume and Blender reference hole count', () => {
  const m = generateMesh(wasm, DEFAULTS);
  assert.equal(m.stats.cells, 121);
  const { min, size } = dimensions(m.positions);
  assert.ok(Math.abs(size[0] - 39.8) < 1e-4);
  assert.ok(Math.abs(size[1] - 39.8) < 1e-4);
  assert.equal(size[2], 8); assert.equal(min[2], 0);
  assert.ok(m.stats.volume > 0);
});

test('central cell has requested opening, neighbours have normal wall thickness', () => {
  const { holes } = createSection(DEFAULTS);
  const center = holes.find(poly => poly.length === 6 && Math.abs(poly.reduce((s, p) => s + p[0], 0)) < 1e-7 && Math.abs(poly.reduce((s, p) => s + p[1], 0)) < 1e-7);
  assert.ok(center);
  assert.ok(Math.abs(Math.max(...center.map(p => p[1])) - Math.min(...center.map(p => p[1])) - DEFAULTS.hexSize) < 1e-7);
  const above = holes.find(poly => poly.length === 6 && Math.abs(poly.reduce((s, p) => s + p[0], 0)) < 1e-7 && Math.abs(poly.reduce((s, p) => s + p[1], 0) / 6 - 3.6) < 1e-7);
  assert.ok(above);
  assert.ok(Math.abs(Math.min(...above.map(p => p[1])) - Math.max(...center.map(p => p[1])) - DEFAULTS.wall) < 1e-7);
});

test('clipping preserves at least the radial rim at every outer polygon side', () => {
  const { p, holes } = createSection(DEFAULTS);
  const outerApothem = p.radius * Math.cos(Math.PI / p.segments);
  for (const poly of holes) for (const [x, y] of poly) for (let i = 0; i < p.segments; i++) {
    const a = 2 * Math.PI * (i + 0.5) / p.segments;
    assert.ok(outerApothem - x * Math.cos(a) - y * Math.sin(a) >= p.rim - 1e-7);
  }
});

for (const [label, changes, cells] of [
  ['small', { hexSize: 2, diameter: 30, height: 5, wall: 0.45, rim: 0.9 }, 139],
  ['rotated', { hexSize: 5, diameter: 50, height: 12, wall: 1, rim: 2, rotation: 17 }, 61],
  ['zero clearance', { rotation: 30, clearance: 0, segments: 96 }, 121],
  ['fine contour', { diameter: 55, hexSize: 4, rotation: -23, segments: 384 }, null],
  ['thin cell walls', { wall: 0.2, rim: 0.3, height: 0.5 }, null],
  ['large valid piece', { diameter: 150, hexSize: 10, height: 50, rim: 3 }, null],
]) test(`valid closed connected solid: ${label}`, () => {
  const params = { ...DEFAULTS, ...changes }, mesh = generateMesh(wasm, params);
  if (cells) assert.equal(mesh.stats.cells, cells);
  const dims = dimensions(mesh.positions).size;
  assert.ok(Math.abs(dims[0] - (params.diameter - params.clearance)) < 1e-4);
  assert.ok(Math.abs(dims[2] - params.height) < 1e-5);
  assert.ok(validateMesh(mesh.positions, mesh.indices) > 0);
});

test('invalid inputs and excessive complexity are rejected before WASM', () => {
  for (const changes of [{ wall: 0 }, { hexSize: NaN }, { height: Infinity }, { diameter: '40' }, { rim: 10, diameter: 10 }, { segments: 97 }, { clearance: -1 }, { diameter: 150, hexSize: 0.5, wall: 0.2 }]) {
    assert.throws(() => validateParameters({ ...DEFAULTS, ...changes }));
  }
});

test('independent topology checker rejects an open triangle', () => {
  assert.throws(() => validateMesh(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), new Uint32Array([0, 1, 2])));
});

test('binary STL has exact length, finite normalized normals and unscaled millimetre coordinates', () => {
  const mesh = generateMesh(wasm, DEFAULTS), buffer = encodeSTL(mesh.positions, mesh.indices), view = new DataView(buffer);
  const triangles = view.getUint32(80, true);
  assert.equal(triangles, mesh.indices.length / 3);
  assert.equal(buffer.byteLength, 84 + 50 * triangles);
  const emitted = [];
  for (let i = 0; i < triangles; i++) {
    const start = 84 + 50 * i;
    const normal = [0, 1, 2].map(k => view.getFloat32(start + 4 * k, true));
    assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-5);
    for (let k = 0; k < 9; k++) {
      const value = view.getFloat32(start + 12 + k * 4, true);
      assert.ok(Number.isFinite(value)); emitted.push(value);
      const index = mesh.indices[i * 3 + Math.floor(k / 3)] * 3 + k % 3;
      assert.equal(value, mesh.positions[index]);
    }
    assert.equal(view.getUint16(start + 48, true), 0);
  }
  assert.ok(Math.abs(dimensions(emitted).size[0] - 39.8) < 1e-4);
  fs.mkdirSync('examples', { recursive: true });
  fs.writeFileSync('examples/killflash_D40_H8_s3_mm.stl', new Uint8Array(buffer));
});

test('height changes scale volume but do not change the section', () => {
  const a = generateMesh(wasm, DEFAULTS), b = generateMesh(wasm, { ...DEFAULTS, height: 16 });
  assert.equal(a.stats.cells, b.stats.cells);
  assert.ok(Math.abs(b.stats.volume / a.stats.volume - 2) < 1e-5);
});

test('section symmetry and area remain valid after rotation', () => {
  const section = createSection({ ...DEFAULTS, rotation: 17 });
  assert.ok(section.holes.every(p => polygonArea(p) > 0));
  assert.ok(section.holes.reduce((sum, poly) => sum + polygonArea(poly), 0) < polygonArea(section.outer));
});
