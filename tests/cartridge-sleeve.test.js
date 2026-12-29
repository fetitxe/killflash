import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { createDrafts, matrixDefaults } from '../src/matrix.js';
import { serializeConfig, validateConfig, toEditorConfig } from '../src/io/config.js';
import { generateAssembly } from '../src/assembly.js';
import { encodeSTL } from '../src/io/stl.js';
import { FIELDS } from '../src/controls.js';
import { fieldPresentation } from '../src/field-text.js';

const wasm = await Module(); wasm.setup();
const config = construction => matrixDefaults({ position: 'external', retention: 'sleeve', construction });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' != ' + b);
const stl = piece => encodeSTL(piece.positions, piece.indices);
const part = (pieces, name) => pieces.find(piece => piece.id === name);

function intersection(a, b) {
  const handles = [];
  function solid(piece) {
    const body = new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: piece.positions, triVerts: piece.indices }));
    handles.push(body);
    return body;
  }
  try {
    const overlap = solid(a).intersect(solid(b));
    handles.push(overlap);
    assert.equal(overlap.status(), 'NoError');
    return overlap.volume();
  } finally { handles.reverse().forEach(handle => handle.delete()); }
}

for (const construction of ['retainer', 'visor']) {
  const p = config(construction);
  test(construction + ': both fits size the skirt, with no hidden rigid clearance', () => {
    const d = validateConfig({ ...p, clearance: 50, ribCount: 3 });
    near(d.fitEntrance, 42.8); near(d.fitEnd, 42.8);
    near(d.sleevePlay, 0.4 / (2 * d.cos));
    near(d.ribs.dimensions.minimum, 40);
    near(d.shift, d.sleevePlay + d.drift);
    const thicker = validateConfig({ ...p, sleeveThickness: 2 });
    near(thicker.fitEntrance, 44.4);
    near(thicker.cartridgeRadius, d.cartridgeRadius);
    near(thicker.gridDiameter, d.gridDiameter);
    near(thicker.outerAt(0) - d.outerAt(0), 0.8 / d.cos ** 2);
    assert.ok(!FIELDS.find(f => f.key === 'clearance').show(p));
    const gap = FIELDS.find(f => f.key === 'sleeveFrontGap');
    for (const lang of ['es', 'en']) {
      const { label, hint } = fieldPresentation(gap, p, lang);
      assert.match(label, /mm/); assert.match(hint, /Z = 0/);
      assert.doesNotMatch(label, /panal|honeycomb/i);
    }
  });

  test(construction + ': check final solids, lip bounds, isolation and fit samples', () => {
    const a = generateAssembly(wasm, { ...p, sleeveLip: true, lipWidth: 3, ribCount: 3 });
    const original = generateAssembly(wasm, { ...p, sleeveLip: true, lipWidth: 3, ribCount: 3,
      construction: 'integral', calculation: 'resolved' });
    const sleeve = part(a.components, 'sleeve');
    assert.deepEqual(stl(sleeve), stl(part(original.components, 'sleeve')));
    assert.deepEqual(stl(sleeve), stl(part(a.coupons, 'sleeve')));
    near(a.stats.minZ, -15); near(a.stats.totalLength, a.stats.maxZ + 15);
    near(a.stats.diameter, 2 * sleeve.bounds.max[0]);
    near(sleeve.bounds.max[2], -p.sleeveFrontGap);
    assert.equal(a.dimensions.supportZ, 0);
    assert.notEqual(sleeve.color, part(a.components, 'cartridge').color);
    for (const pieces of [a.components, a.coupons]) {
      assert.equal(pieces.length, construction === 'visor' ? 3 : 4);
      for (const piece of pieces) {
        assert.ok(piece.volume > 0);
        if (piece.id !== 'sleeve') near(intersection(part(pieces, 'sleeve'), piece), 0);
      }
    }
    assert.ok(part(a.coupons, 'body').volume > part(a.components, 'body').volume);
    assert.ok(part(a.coupons, 'cartridge').volume < part(a.components, 'cartridge').volume);
  });

  test(construction + ': interference requires consent and stays confined to the intended interface', () => {
    for (const [extra, code] of [
      [{ innerFit: -0.1 }, 'error.interferenceRequired'],
      [{ outerFit: -0.1 }, 'error.interferenceRequired'],
      [{ ribCount: 3, ribHeight: 0.2 }, 'error.ribInterference'],
      [{ ribCount: 3, ribHeight: 4, interference: true }, 'error.ribOptical'],
      [{ innerFit: -2.6, outerFit: 0, interference: true }, 'error.sleeveRigidBore'],
      [{ sleeveFrontGap: 14 }, 'error.sleeveLength'],
      [{ chamferMode: 'custom', chamfer: 1.2 }, 'error.sleeveChamfer'],
    ]) assert.throws(() => validateConfig({ ...p, ...extra }), { code });
    const model = generateAssembly(wasm, { ...p, outerFit: -0.1, interference: true, ribCount: 3, ribHeight: 0.2 });
    const sleeve = part(model.components, 'sleeve');
    assert.ok(intersection(sleeve, part(model.components, 'body')) > 0);
    near(intersection(sleeve, part(model.components, 'cartridge')), 0);
    assert.ok(model.notes.some(note => note.key === 'note.interference'));
    assert.equal(model.dimensions.ribs.fit, -0.2);
  });
}

test('visor: the rim, body stop and sleeve all have to clear each other', () => {
  const p = config('visor');
  assert.throws(() => validateConfig({ ...p, outerFit: 0.75 }), { code: 'error.bodyStopPlay' });
  assert.throws(() => validateConfig({ ...p, sleeveFrontGap: 0, innerFit: -1, interference: true }),
    { code: 'error.sleeveCartridgeContact' });
  const d = validateConfig({ ...p, sleeveFrontGap: 0, innerFit: 0, outerFit: 0 });
  assert.ok(d.pocketRadius < d.sleeveInnerEntrance / 2);
  near(d.gridStart, p.gridStandOff + p.cartridgeAxialPlay / 2);
});

test('changing attachment preserves the cartridge and separates sleeve and O-ring dimensions', () => {
  const drafts = createDrafts();
  const original = { ...config('visor'), cartridgeRim: 1.4, gridStandOff: 0.8, ribCount: 3, innerFit: 0.25 };
  const rings = drafts.change(original, 'retention', 'rings');
  assert.equal(rings.ribCount, 0);
  assert.equal(rings.oRingCount, 'one');
  assert.ok(validateConfig(rings).oRings);
  const next = drafts.change(rings, 'retention', 'sleeve');
  assert.equal(next.oRingCount, 'none'); assert.equal(next.ribCount, 3);
  const plug = drafts.change(next, 'construction', 'retainer');
  assert.equal(plug.innerFit, 0.25); assert.equal(plug.ribCount, 3);
  assert.equal(plug.gridStandOff, 0.8); assert.equal(plug.cartridgeRim, 1.4);
  const json = serializeConfig(validateConfig(plug).p);
  assert.equal(json.retention.interface, 'sleeve');
  assert.equal(json.construction.retainer, 'plug');
  assert.ok(!Object.hasOwn(json.fit, 'oRingCount'));
  assert.throws(() => toEditorConfig({ ...json, calculation: 'legacy' }), { code: 'error.adapterLegacy' });
});
