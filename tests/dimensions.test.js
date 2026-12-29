import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { defaultsForDesign } from '../src/io/historical.js';
import { serializeConfig, validateConfig } from '../src/io/config.js';
import { createSection, validateMesh } from '../src/geometry.js';
import { localizeModel, summaryLines } from '../src/model-text.js';
import { encodeSTL } from '../src/io/stl.js';

const wasm = await Module(); wasm.setup();
const config = (design, changes) => ({ ...defaultsForDesign(design), ...changes });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b);
function build(design, changes) {
  const model = generateAssembly(wasm, config(design, changes));
  for (const piece of [...model.components, ...model.coupons]) {
    assert.ok(validateMesh(piece.positions, piece.indices) > 0);
    assert.equal(encodeSTL(piece.positions, piece.indices).byteLength, 84 + piece.indices.length / 3 * 50);
  }
  const reloaded = validateConfig(serializeConfig(model.parameters));
  near(reloaded.openingRadius, validateConfig(config(design, changes)).openingRadius);
  return model;
}

test('flush, hundredths and long extensions preserve the bore and the bearing plane', () => {
  for (const gridStandOff of [0, 0.01, 0.05, 0.2, 0.39, 31]) {
    const m = build('captured', { gridStandOff });
    const [body, cart] = m.components;
    let back = Infinity;
    for (let i = 0; i < cart.positions.length; i += 3) {
      if (Math.hypot(cart.positions[i], cart.positions[i+1]) < 15) back = Math.min(back, cart.positions[i+2]);
    }
    near(back - cart.bounds.min[2], gridStandOff);
    near(body.bounds.max[2], 9.2 + gridStandOff);
    near(m.dimensions.frameActual, 1.2);
    assert.equal(m.stats.cells, 109);
    assert.equal(m.dimensions.flushContact, !gridStandOff);
    for (const lang of ['es', 'en']) {
      const lines = summaryLines(localizeModel(m, lang), lang);
      assert.equal(lines.some(s => /enrasado|frame flush/.test(s)), !gridStandOff);
    }
  }
  assert.equal(build('captured', { gridStandOff: 0, visorRimOpening: 37.5 }).dimensions.flushContact, false);
});

test('the perforated area sets the work budget; a large coupon is not cut off at 400 mm', () => {
  const m = build('outer', { diameter: 450, openingMode: 'custom', opticalDiameter: 32, mountLength: 65,
    skirt: 9, chamferMode: 'custom', chamfer: 4, clearance: 4, couponLength: 17 });
  near(m.coupons[0].bounds.max[0], m.components[0].bounds.max[0]);
  near(m.coupons[0].bounds.min[0], m.components[0].bounds.min[0]);
  near(m.coupons[0].bounds.max[2] - m.coupons[0].bounds.min[2], 17);
  assert.ok(m.coupons[0].bounds.max[0] > 225);
  const { gridInput } = validateConfig(config('outer', { diameter: 150, openingMode: 'custom', opticalDiameter: 32, hexSize: .5, wall: .2 }));
  assert.ok(createSection(gridInput).holes.length < 2000);
});

test('geometric dimensions below and above the former form presets generate valid parts', () => {
  build('insert', { diameter: 4, clearance: .01, hexSize: .4, wall: .15, height: .35, rim: .2, rotation: 375, couponLength: .2 });
  build('insert', { diameter: 180, hexSize: 28, height: 51, rim: 12, wall: 6, frameDepth: 11, lensRecess: 250 });
  build('outer', { shape: 'cone', diameterEnd: 40.1, mountLength: .9, skirt: .7, chamferMode: 'custom', chamfer: .55 });
  build('outer', { stop: 'shoulder', stopPosition: .3, stopThickness: .1, shoulderSizing: 'custom', stopOpening: 39.99 });
  build('sleeve', { sleeveThickness: .25, sleeveFrontGap: 0, chamferMode: 'custom', chamfer: .1, innerFit: 3.2,
    sleeveLip: true, lipWidth: .25, lipThickness: .2 });
  build('slotted', { slotCount: 18, slotWidth: .3, bridge: .5, clampRecess: 1.3, clampWidth: .35 });
  build('slotted', { slotCount: 1, mountLength: 65, bridge: 6, clampWidth: 17 });
  build('captured', { cartridgeRim: .45, cartridgeOverlap: .1, clearance: .1, cartridgeClearance: .01, cartridgeAxialPlay: .01,
    cartridgeBodyWall: .4, frameDepth: .25, gridStandOff: .03 });
  build('captured', { openingMode: 'custom', opticalDiameter: 20, cartridgeClearance: 0, cartridgeAxialPlay: 0 });
  build('plug', { cartridgeSeat: .25, retainerLength: .45, retainerChamfer: .3, retainerThickness: .35,
    retainerInterference: .01, gridStandOff: .15 });
});

test('negative, empty or colliding geometry still fails before export', () => {
  for (const [design, change, key] of [
    ['captured', { gridStandOff: -.001 }, 'gridStandOff'],
    ['captured', { gridStandOff: 0, lensRecess: 0 }, 'lensRecess'],
    ['plug', { retainerLength: .3, retainerChamfer: .3 }, 'retainerChamfer'],
    ['sleeve', { sleeveFrontGap: 14 }, 'sleeveFrontGap'],
    ['slotted', { slotCount: 40, slotWidth: 4 }, 'slotCount'],
    ['slotted', { slotCount: 1000, slotWidth: .01 }, 'slotCount'],
    ['slotted', { clampRecess: 1.6 }, 'clampRecess'],
    ['outer', { chamferMode: 'custom', chamfer: 1.6 }, 'chamfer'],
    ['outer', { stop: 'shoulder', stopPosition: 14 }, 'stopPosition'],
    ['insert', { height: 1e100 }, 'height'],
    ['insert', { height: 0 }, 'height'],
  ]) assert.throws(() => validateConfig(config(design, change)), e => e.fields.includes(key), design + ' ' + key);
});
