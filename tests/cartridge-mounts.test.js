import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { matrixDefaults, createDrafts } from '../src/matrix.js';
import { serializeConfig, validateConfig, toEditorConfig } from '../src/io/config.js';
import { generateAssembly } from '../src/assembly.js';
import { localizeModel, summaryLines } from '../src/model-text.js';
import { measurementGuideData, fieldPresentation } from '../src/field-text.js';
import { FIELDS } from '../src/controls.js';
import { rayX } from './ray.js';

const wasm = await Module(); wasm.setup();
const near = (a, b) => assert.ok(Math.abs(a - b) < 3e-4, a + ' != ' + b);
const preset = (position, construction, retention = 'direct', shape = 'cone') =>
  matrixDefaults({ position, construction, retention, shape });
const field = key => FIELDS.find(f => f.key === key);

for (const shape of ['cylinder', 'cone']) {
  test(shape + ': rear-loaded insert seats on a real shoulder, with grid inside the engagement length', () => {
    const p = { ...preset('internal', 'visor', 'rings', shape), frontFace: 'measured', visorRimOuter: 37.5,
      visorRimOpening: 32, lensRecess: 2, oRingCount: 'two' };
    const m = generateAssembly(wasm, p), d = validateConfig(p);
    assert.deepEqual(m.reference, { z: -14, innerRadius: 16, outerRadius: 18.75 });
    near(d.p.lensDistance, 16);
    near(m.stats.minZ, -14); near(m.stats.maxZ, 0); near(m.stats.totalLength, 14);
    near(m.dimensions.gridStart, -13.3);
    assert.ok(m.dimensions.oRings.external);
    assert.ok(m.components[0].volume < m.coupons[0].volume);
    for (const [body, cart] of [m.components, m.coupons]) {
      near(cart.bounds.min[2], -13.9); near(cart.bounds.max[2], -5.3);
      near(rayX(body, -5.7)[0], d.pocketRadius);
      near(rayX(body, -4.7)[0], d.supportRadius);
      near(rayX(body, -1)[0], d.pocketRadius);
      near(d.pocketRadius * 2 * d.cos - 2 * cart.bounds.max[0], p.cartridgeClearance);
      near(rayX(body, -13.8).at(-1), d.outerAt(-13.8) - 0.2);
      for (const g of d.oRings.grooves) {
        const [inner, outer] = rayX(body, g.z);
        near(inner, d.pocketRadius);
        near(outer, d.outerAt(g.z) - g.depth);
        near(g.diameter, 2 * d.outerAt(g.z) + p.clearance);
        const walls = [g.start + 0.0005, g.end - 0.0005].map(z => (rayX(body, z).at(-1) - inner) * d.cos);
        near(g.wall, Math.min(...walls));
      }
    }
    const short = generateAssembly(wasm, { ...p, mountLength: 6, oRingCount: 'none', retention: 'direct' });
    near(short.stats.maxZ, 3.8); near(short.stats.totalLength, 9.8);
    near(short.components[1].bounds.min[2], -5.9);
  });

  test(shape + ': front-loaded insert has a stepped flange, external grooves and a free tube', () => {
    const p = { ...preset('internal', 'retainer', 'rings', shape), lensRecess: 18, flangeWidth: 2.4 };
    const m = generateAssembly(wasm, p), d = validateConfig(p);
    near(d.supportZ, 0); near(d.gridStart, 1.6);
    near(m.dimensions.fitEntrance, 39.8);
    near(m.dimensions.fitEnd, shape === 'cone' ? 37.8 : 39.8);
    near(m.stats.diameter, 44.6);
    assert.equal(m.reference, null);
    for (const [body, cart, plug] of [m.components, m.coupons]) {
      near(body.bounds.min[2], -14);
      near(cart.bounds.min[2], p.cartridgeSeat);
      near(plug.bounds.min[2] - cart.bounds.max[2], p.cartridgeAxialPlay);
      near(rayX(body, -0.01).at(-1), d.outerAt(-0.01));
      near(rayX(body, 0.01).at(-1), 22.3);
      near(rayX(body, 0.01)[0], d.supportRadius);
      for (const z of [-12, -9, -4, -1]) {
        const [inner, outer] = rayX(body, z);
        near(outer * d.cos - inner, 1.6);
        near(2 * outer, 39.8 + (shape === 'cone' ? 2 * z / 14 : 0));
      }
    }
  });
}

for (const construction of ['visor', 'retainer']) {
  test(construction + ': taper follows actual skirt, bevel and internal grooves in both exports', () => {
    const p = { ...preset('external', construction, 'rings'), oRingCount: 'two' };
    const m = generateAssembly(wasm, p), d = validateConfig(p);
    near(m.dimensions.fitEntrance, 40.2); near(m.dimensions.fitEnd, 38.2);
    near(m.dimensions.taperDegrees, Math.atan(-1 / 14) * 180 / Math.PI);
    if (construction === 'visor') {
      near(m.reference.outerRadius, 19); near(m.reference.z, 0);
      near(m.dimensions.pocketDiameter / d.cos, 38 - 2 * p.cartridgeOverlap);
    }
    for (const [body] of [m.components, m.coupons]) {
      for (const z of [-13.9, -12, -7, -1]) {
        const [inner, outer] = rayX(body, z);
        const bevel = Math.max(0, -13.6 - z);
        near((inner - bevel) * 2 * d.cos, 38.2 - z * 2 / 14);
        near(outer * d.cos - inner + bevel, p.skirt);
      }
      for (const g of d.oRings.grooves) {
        near(g.diameter, 40 - 2 * g.x / 14);
        near(rayX(body, g.z)[0], d.innerAt(g.z) + g.depth / d.cos);
      }
    }
    const slots = generateAssembly(wasm, { ...preset('external', construction, 'slotted'), clampRecess: 0.35 });
    const mid = slots.parameters.clampPosition + slots.parameters.clampWidth / 2 - 14;
    for (const [body] of [slots.components, slots.coupons]) {
      near(rayX(body, mid, 0, Math.PI / 6).at(-1), d.outerAt(mid) - 0.35);
      assert.equal(rayX(body, mid).length, 0);
    }
    const sleeve = generateAssembly(wasm, { ...preset('external', construction, 'sleeve'), ribCount: 3, sleeveLip: true });
    near(sleeve.dimensions.sleeveInnerEnd, 38.2 + 2 / 14);
    for (const pieces of [sleeve.components, sleeve.coupons]) {
      const liner = pieces.at(-1);
      const rib = sleeve.dimensions.ribs.centers[0];
      near(2 * d.cos * rayX(liner, rib - 14)[0], 40 - 2 * rib / 14);
      near(liner.bounds.max[2], -1);
      near(liner.bounds.min[2], -15);
    }
  });
}

test('reject blocked insertion paths even when the final diameters fit', () => {
  for (const construction of ['visor', 'retainer']) {
    for (const position of ['internal', 'external']) {
      const p = preset(position, construction);
      assert.throws(() => validateConfig({ ...p, diameterEnd: 41 }),
        { code: position === 'internal' ? 'error.insertCartPath' : 'error.outerCartPath' });
      validateConfig({ ...p, diameterEnd: 40.1 });
    }
  }
  const p = { ...preset('external', 'retainer', 'sleeve'), diameterEnd: 41 };
  assert.throws(() => validateConfig(p), { code: 'error.sleeveTransit' });
  assert.ok(generateAssembly(wasm, { ...p, interference: true }).notes.some(n => n.key === 'note.sleeveTransit'));
});

test('reject loss of bearing, insufficient passage, or a cartridge too large for the bore', () => {
  for (const [position, construction, extra, code] of [
    ['internal', 'visor', { visorRimOpening: 35 }, 'error.cartridgeBearingWidth'],
    ['internal', 'visor', { cartSizing: 'fixed', cartDiameter: 37 }, 'error.recessWall'],
    ['internal', 'visor', { mountLength: 0 }, 'error.positive'],
    ['internal', 'retainer', { flangeWidth: 0.01 }, 'error.ringFlangeReach'],
    ['internal', 'retainer', { cartSizing: 'fixed', cartDiameter: 39 }, 'error.cartPassage'],
    ['external', 'visor', { visorRimOpening: 38 }, 'error.cartConeFace'],
    ['external', 'visor', { frontFace: 'measured', visorRimOuter: 39 }, 'error.cartConeFace'],
  ]) assert.throws(() => validateConfig({ ...preset(position, construction), ...extra }), { code });
});

test('the diagrams, fields and JSON distinguish the bore shoulder from the outer face', () => {
  const bank = createDrafts();
  const inside = bank.change(matrixDefaults(), 'construction', 'visor');
  assert.equal(inside.mountLength, 14);
  assert.equal(bank.change(inside, 'position', 'external').construction, 'integral');
  for (const position of ['internal','external']) {
    const p = { ...preset(position, 'visor'), frontFace: 'measured', visorRimOuter: 37.5 };
    const m = generateAssembly(wasm, p);
    const raw = serializeConfig(m.parameters);
    assert.equal(toEditorConfig(raw).config.position, position);
    assert.throws(() => toEditorConfig({ ...raw, calculation: 'legacy' }), { code: 'error.surfaceLegacy' });
    for (const lang of ['es', 'en']) {
      const guide = measurementGuideData(p, lang);
      assert.deepEqual(guide.measurements.map(x => x.symbol), ['A1', 'A2', 'L', 'B', 'C']);
      for (const x of guide.measurements) assert.equal(x.label, fieldPresentation(field(x.field), p, lang).label);
      assert.equal(field('cartridgeBodyWall').show(p), position === 'external');
      assert.doesNotMatch(summaryLines(localizeModel(m, lang), lang).join(' '), /NaN|undefined|\{\w+\}/);
    }
  }
});

test('shoulder depth and plug engagement are distinct measurements when restoring drafts', () => {
  const bank = createDrafts();
  const initial = matrixDefaults();
  const captured = { ...bank.change(initial, 'construction', 'visor'), mountLength: 11 };
  const plug = { ...bank.change(captured, 'construction', 'retainer'), mountLength: 8, lensRecess: 7 };
  assert.ok(generateAssembly(wasm, plug).notes.some(n => n.key === 'note.tipAtLens'));
  const restored = bank.change(plug, 'construction', 'visor');
  assert.equal(restored.mountLength, 11);
  assert.equal(bank.change(restored, 'construction', 'integral').mountLength, 0);
});

test('recessed taper with one ring keeps the engraved body valid at all resolutions', () => {
  for (const segments of [96, 192, 384]) {
    const m = generateAssembly(wasm, { ...preset('internal', 'visor', 'rings'), segments });
    assert.ok(m.components[0].volume < m.coupons[0].volume);
    near(m.coupons[0].bounds.min[2], -14);
  }
});
