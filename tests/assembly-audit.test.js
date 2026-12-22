import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { assemblyFit, auditAssembly, auditPairs, auditTravel } from '../src/assembly-audit.js';
import { assemblyItems, displacement } from '../src/assembly-view.js';
import { serializeConfig, validateConfig } from '../src/config.js';
import { matrixDefaults } from '../src/matrix.js';
import { sectionDimensions } from '../src/section-dimensions.js';
import { encodeSTL } from '../src/stl.js';

const wasm = await Module(); wasm.setup();
const preset = axes => matrixDefaults({ position: 'external', ...axes });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b);
const move = (piece, axis, distance) => ({
  ...piece, positions: piece.positions.map((n, i) => i % 3 === axis ? n + distance : n),
});
const rejects = (code, run) => assert.throws(run, e => e.code === 'error.' + code && e.fields.length > 0);

test('contact on the front plane is allowed, displaced or missing press fits fail', () => {
  const p = preset({ position: 'internal', construction: 'retainer' });
  const d = validateConfig(p), model = generateAssembly(wasm, p);
  const [body, cart, plug] = model.components;
  const fit = model.audit.components.find(pair => pair.kind === 'plug');
  assert.ok(fit.interference && fit.volume > 0);
  near(model.audit.plug.straight, p.retainerLength - p.retainerChamfer);
  rejects('plugZone', () => auditPairs(wasm, [body, move(plug, 2, -0.02)], d));
  rejects('plugZone', () => auditPairs(wasm, [body, move(plug, 0, 0.1)], d));
  rejects('plugMissing', () => auditPairs(wasm, [body, move(plug, 2, 10)], d));
  rejects('cartridgeCollision', () => auditPairs(wasm, [body, move(cart, 0, 0.5)], d));
  rejects('cartridgeCollision', () => auditPairs(wasm, [move(cart, 2, 0.4), plug], d));
  const [sample, ring, cap] = model.coupons;
  rejects('cartridgeCollision', () => auditAssembly(wasm, d,
    { ...model, coupons: [sample, move(ring, 0, 0.5), cap] }));
});

test('sleeve compression is confined to the specified band in model and samples', () => {
  const p = { ...preset({ retention: 'sleeve', shape: 'cone' }), interference: true, outerFit: -0.15 };
  const d = validateConfig(p), model = generateAssembly(wasm, p);
  for (const pieces of [model.components, model.coupons]) {
    const [body, sleeve] = pieces;
    const [pair] = auditPairs(wasm, pieces, d);
    assert.ok(pair.interference && pair.volume > 0);
    rejects('sleeveCollision', () => auditPairs(wasm, pieces, { ...d, p: { ...d.p, interference: false } }));
    rejects('sleeveCollision', () => auditPairs(wasm, [body, move(sleeve, 0, 0.2)], d));
  }
  near(model.audit.components[0].volume, model.audit.coupons[0].volume);
  const short = generateAssembly(wasm, { ...preset({ retention: 'sleeve' }), interference: true, outerFit: -0.15 });
  assert.ok(short.audit.components[0].volume > short.audit.coupons[0].volume);
});

test('nominal rib and liner interference remain distinct from rigid part overlap', () => {
  const p = { ...preset({ retention: 'sleeve', construction: 'retainer' }),
    interference: true, ribCount: 3, ribHeight: 0.2, innerFit: 0.1, outerFit: 0.2 };
  const model = generateAssembly(wasm, p);
  const fits = assemblyItems(model, sectionDimensions(model).items);
  near(fits.find(i => i.id === 'ribFit').value, -0.15);
  near(fits.find(i => i.id === 'innerFit').value, 0.05);
  near(fits.find(i => i.id === 'outerFit').value, 0.1);
  for (const group of [model.audit.components, model.audit.coupons]) {
    assert.equal(group.length, 6);
    assert.deepEqual(group.filter(pair => pair.interference).map(pair => pair.kind), ['plug']);
  }
});

test('clear loading path is independent of the final cartridge pocket and flexible parts', () => {
  const p = preset({ construction: 'visor', retention: 'rings' });
  const d = validateConfig({ ...p, oRingSection: 1.5, oRingSqueeze: 35 });
  assert.equal(d.assemblyFit.loading.first, 'rings');
  assert.ok(d.assemblyFit.loading.ringGap < 0 && d.assemblyFit.loading.radial > 0);
  const radius = d.cartridgeRadius / d.cos;
  near(assemblyFit({ ...d, innerAt: () => radius }).loading.radial, 0);
  rejects('loadingPath', () => assemblyFit({ ...d, innerAt: () => radius - 0.001 }));
  const liner = validateConfig({ ...preset({ construction: 'visor', retention: 'sleeve' }),
    interference: true, innerFit: -1.5 });
  assert.equal(liner.assemblyFit.loading.first, 'sleeve');
});

test('a restriction midway through loading or travel is found even between mesh vertices', () => {
  const p = preset({ construction: 'visor' }), d = validateConfig(p);
  const model = generateAssembly(wasm, p);
  const [body, cart] = model.components;
  // A thin annular obstruction with all outer corners outside the cartridge.
  const obstruction = (z, r) => {
    const raw = wasm.Manifold.cylinder(0.1, 25, 25, 8);
    const core = wasm.Manifold.cylinder(0.1, r, r, 8);
    const ring = raw.subtract(core);
    try {
      const mesh = ring.getMesh();
      return move({ ...body, positions: mesh.vertProperties, indices: mesh.triVerts }, 2, z);
    } finally { ring.delete(); core.delete(); raw.delete(); }
  };
  const throat = obstruction(-5, d.cartridgeRadius + 0.1);
  rejects('loadingPath', () => auditTravel([throat, cart], d));
  const narrow = obstruction(2, (d.cartridgeRadius + 0.05) / Math.cos(Math.PI / 8));
  assert.equal(auditPairs(wasm, [narrow, cart], d)[0].volume, 0);
  rejects('cartStroke', () => auditTravel([narrow, cart], d));
});

for (const construction of ['retainer', 'visor']) {
  test(construction + ' motion updates the two travel limits without modifying JSON or STL', () => {
    const p = { ...preset({ construction }), lensRecess: 4 };
    const m = generateAssembly(wasm, p);
    const cart = m.components[1], bytes = () => new Uint8Array(encodeSTL(cart.positions, cart.indices));
    const before = bytes(), json = serializeConfig(m.parameters);
    const { items } = sectionDimensions(m), travel = m.audit.travel;
    assert.ok(!JSON.stringify(json).includes('"audit"'));
    for (const sign of [-1, 1]) for (const percent of [construction === 'visor' ? -100 : 0, 50, 100]) {
      const offset = displacement(travel, sign * 100, percent);
      const fits = assemblyItems(m, items, offset);
      const value = id => fits.find(i => i.id === id).value;
      near(value('play'), 0);
      near(value('rearPlay') + value('frontPlay'), p.cartridgeAxialPlay);
      if (percent !== 50) near(value(percent === 100 ? 'frontPlay' : 'rearPlay'), 0);
      near(value('gridGap'), m.dimensions.gridStart + travel.low + m.parameters.lensDistance);
    }
    assert.deepEqual(bytes(), before);
    assert.deepEqual(serializeConfig(m.parameters), json);
    const zero = generateAssembly(wasm, { ...p, cartridgeAxialPlay: 0, cartridgeClearance: 0, lensRecess: null });
    assert.ok(!zero.dimensions.lens);
    assert.ok(assemblyItems(zero, sectionDimensions(zero).items).filter(i => i.moving).every(i => i.value === 0));
  });
}
