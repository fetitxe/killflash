import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { createDrafts, matrixDefaults } from '../src/matrix.js';
import { validateConfig, serializeConfig, toEditorConfig } from '../src/io/config.js';
import { generateAssembly } from '../src/assembly.js';
import { encodeSTL } from '../src/io/stl.js';

const wasm = await Module(); wasm.setup();
const config = construction => matrixDefaults({ position: 'external', retention: 'slotted', construction, oRingCount: 'two' });
const stl = piece => encodeSTL(piece.positions, piece.indices);

// Inspect the exported triangles independently of the profile used for the cuts.
function sectionAt(piece, z) {
  const solid = new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: piece.positions, triVerts: piece.indices }));
  try {
    const section = solid.slice(z);
    try { return { area: section.area(), contours: section.numContour() }; }
    finally { section.delete(); }
  } finally { solid.delete(); }
}

for (const construction of ['visor', 'retainer']) {
  const p = { ...config(construction), slotCount: 7, clampRecess: 0.35 };
  test(construction + ': slots, recess and both grooves stop before the cartridge in body and sample', () => {
    const d = validateConfig(p);
    const end = d.p.slotLength - p.mountLength;
    const band = d.p.clampPosition - p.mountLength + p.clampWidth / 2;
    assert.ok(d.oRings.lands.every(length => length > 0));
    for (const groove of d.oRings.grooves) assert.ok(groove.start > end && groove.end < 0);
    const model = generateAssembly(wasm, p);
    const rigid = generateAssembly(wasm, matrixDefaults({ position: 'external', construction }));
    for (const kind of ['components', 'coupons']) {
      const [body, ...rest] = model[kind];
      assert.deepEqual(rest.map(piece => piece.id), construction === 'visor' ? ['cartridge'] : ['cartridge', 'retainer']);
      rest.forEach((piece, i) => assert.deepEqual(stl(piece), stl(rigid[kind][i + 1])));
      const straight = sectionAt(body, end - p.slotWidth);
      const tip = sectionAt(body, end - p.slotWidth / 8);
      const root = sectionAt(body, end + 0.1);
      assert.equal(straight.contours, p.slotCount);
      assert.equal(root.contours, 2);
      assert.ok(sectionAt(body, band).area < straight.area);
      assert.ok(straight.area < tip.area && tip.area < root.area);
      for (const { z } of d.oRings.grooves) {
        const groove = sectionAt(body, z);
        assert.equal(groove.contours, 2);
        assert.ok(groove.area < root.area);
      }
    }
  });

  test(construction + ': reject cuts across the root, wall or O-ring zone', () => {
    for (const [extra, code] of [
      [{ slotSizing: 'custom', slotLength: p.mountLength }, 'error.slotBridge'],
      [{ bridge: 2 }, 'error.slotRingBridge'],
      [{ clampRecess: p.skirt }, 'error.clampWall'],
      [{ clampSizing: 'custom', clampPosition: 9 }, 'error.clampZone'],
    ]) assert.throws(() => validateConfig({ ...p, ...extra }), { code });
    const json = serializeConfig(validateConfig(p).p);
    assert.throws(() => toEditorConfig({ ...json, calculation: 'legacy' }), { code: 'error.adapterLegacy' });
  });
}

test('slotted adapter dimensions survive a change of cartridge construction', () => {
  const bank = createDrafts();
  const p = { ...config('integral'), slotCount: 5, bridge: 5, clampWidth: 3, clampRecess: 0.2 };
  const visor = bank.change(p, 'construction', 'visor');
  const plug = bank.change(visor, 'construction', 'retainer');
  for (const target of [visor, plug, bank.change(plug, 'construction', 'integral')]) {
    for (const key of ['slotCount', 'bridge', 'clampWidth', 'clampRecess', 'oRingCount']) assert.equal(target[key], p[key]);
    validateConfig(target);
  }
});
