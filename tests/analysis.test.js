import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { matrixDefaults } from '../src/matrix.js';
import { defaultsForDesign } from '../src/io/historical.js';
import { defaultsForMode } from '../src/io/legacy.js';
import { validateConfig } from '../src/io/config.js';
import { couponPlan } from '../src/domain/resolution/coupon.js';
import { generateAssembly } from '../src/assembly.js';
import { auditAssembly } from '../src/assembly-audit.js';
import { checkPairs } from '../src/analysis/pairs.js';
import { displacement } from '../src/assembly-view.js';
import { createOpticalAudit, opticalInput, opticalOffset } from '../src/optics.js';
import { trackNative } from '../scripts/track-native.mjs';

const wasm = await Module();
wasm.setup();
const design = axes => matrixDefaults({ position: 'external', ...axes });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b);
const rejects = (code, run) => assert.throws(run, { code: 'error.' + code });

test('sample planes include the sleeve lip and a nominal section after the chamfer', () => {
  const p = { ...design({ retention: 'sleeve' }), sleeveLip: true, couponLength: 0.2 };
  const sample = couponPlan(validateConfig(p));
  const [body, sleeve] = generateAssembly(wasm, p).coupons;
  assert.equal(sample.kind, 'clip');
  near(body.bounds.min[2], -p.mountLength);
  near(sleeve.bounds.min[2], -p.mountLength - p.lipThickness);
  near(body.bounds.max[2], (p.chamfer - p.mountLength) / 2);
  near(sleeve.bounds.max[2], body.bounds.max[2]);
  near(sample.start, sleeve.bounds.min[2]);
  near(sample.end, body.bounds.max[2]);
});

test('each functional sampling strategy retains its axial datums', () => {
  for (const [axes, kind] of [
    [{ position: 'internal' }, 'rim'], [{ retention: 'rings' }, 'mount'],
    [{ retention: 'threaded' }, 'mount'], [{ shape: 'cone' }, 'clip'],
    [{ retention: 'slotted' }, 'clip'], [{ construction: 'visor' }, 'cartridge'],
    [{ construction: 'retainer', retention: 'sleeve' }, 'cartridge'],
  ]) {
    const p = design(axes);
    const plan = couponPlan(validateConfig(p));
    const { components, coupons } = generateAssembly(wasm, p);
    assert.equal(plan.kind, kind);
    assert.deepEqual(coupons.map(c => c.id), components.map(c => c.id));
    if (kind === 'cartridge') {
      const [body, ring] = coupons;
      near(body.bounds.min[2], components[0].bounds.min[2]);
      near(ring.bounds.min[2], plan.ringStart);
      near(ring.bounds.max[2] - ring.bounds.min[2], p.height + p.gridStandOff);
      near(ring.bounds.max[2], components[1].bounds.max[2]);
      assert.ok(ring.volume < components[1].volume);
    } else {
      const { min, max } = coupons[0].bounds;
      near(min[2], -p.mountLength);
      near(max[2] - min[2], kind === 'rim' ? Math.min(p.height, p.couponLength) : p.mountLength);
    }
  }
});

test('direct legacy sleeve calculations and v5 designs require the same component inventory', () => {
  for (const p of [defaultsForMode('sleeve'), defaultsForDesign('sleeve'), design({ retention: 'sleeve' })]) {
    const model = generateAssembly(wasm, p);
    for (const key of ['components', 'coupons']) {
      assert.deepEqual(model[key].map(c => c.id), ['body', 'sleeve']);
      rejects('auditMesh', () => auditAssembly(wasm, validateConfig(p), { ...model, [key]: [model[key][0]] }));
    }
  }
});

test('an incomplete or duplicated part invalidates the assembly before any pair is accepted', () => {
  const p = design({ construction: 'retainer', retention: 'sleeve' });
  const d = validateConfig(p), model = generateAssembly(wasm, p);
  for (const key of ['components', 'coupons']) {
    const pieces = model[key];
    for (const list of [pieces.slice(1), [...pieces.slice(0, -1), pieces[0]], [...pieces, pieces[0]]])
      rejects('auditMesh', () => auditAssembly(wasm, d, { ...model, [key]: list }));
  }
});

test('the collision threshold applies separately to every unordered pair, with no blanket interference', () => {
  const d = validateConfig(design({ construction: 'retainer', retention: 'sleeve' }));
  const probe = (ids, volume) => checkPairs((_, visit) => visit(ids, { volume,
    mesh: () => assert.fail('an unpermitted pair cannot request a band'),
  }), [], d);
  for (const [ids, code] of [
    [['sleeve', 'retainer'], 'adapterCollision'], [['cartridge', 'sleeve'], 'cartridgeCollision'],
    [['sleeve', 'body'], 'sleeveCollision'],
  ]) {
    assert.equal(probe(ids, 1e-6)[0].volume, 0);
    rejects(code, () => probe(ids, 1.000001e-6));
    rejects(code, () => probe([...ids].reverse(), 1));
  }
});

test('a displaced contact face on a coupon rejects the whole job and releases the reconstructed solids', () => {
  const p = design({ construction: 'retainer', retention: 'sleeve' });
  const d = validateConfig(p), model = generateAssembly(wasm, p);
  const tracker = trackNative(wasm);
  for (const key of ['components', 'coupons']) {
    const pieces = model[key].map(piece => piece.id !== 'retainer' ? piece : {
      ...piece, positions: piece.positions.map((x, i) => i % 3 === 0 ? x + 0.1 : x),
    });
    rejects('plugZone', () => auditAssembly(tracker.wasm, d, { ...model, [key]: pieces }));
    tracker.balanced(key);
  }
});

test('section and rays agree over the entire signed stroke including zero clearance', () => {
  for (const construction of ['retainer', 'visor']) for (const zero of [true, false]) {
    const p = design({ construction });
    if (zero) Object.assign(p, { cartridgeAxialPlay: 0, cartridgeClearance: 0 });
    const m = generateAssembly(wasm, p);
    const travel = m.audit.travel;
    const min = travel.low < 0 ? -100 : 0;
    for (let axial = min; axial <= 100; axial++) for (const lateral of [-100, 0, 100]) {
      const section = displacement(travel, lateral, axial);
      const ray = opticalOffset(travel, { radial: Math.abs(lateral), direction: lateral < 0 ? 180 : 0, axial });
      near(section.x, ray.x);
      near(ray.y, 0);
      near(section.z, ray.z);
      near(ray.z, axial < 0 ? travel.low * -axial / 100 : travel.high * axial / 100);
    }
    for (const options of [{ axial: min - 1 }, { axial: 101 }, { radial: -1 }, { radial: 101 }, { direction: NaN }])
      assert.throws(() => opticalOffset(travel, options), RangeError);
  }
});

test('the angle cutoff, detailed losses and chart share the same inspection and leave no live projections', () => {
  const model = generateAssembly(wasm, design({ construction: 'visor', retention: 'slotted' }));
  const tracker = trackNative(wasm);
  const a = createOpticalAudit(tracker.wasm, opticalInput(model));
  try {
    for (const axial of [-100, 100]) {
      const options = { radial: 100, axial, direction: 47, azimuth: 30 };
      const curve = a.curve(options);
      for (const { angle, net, angular } of curve) {
        const map = a.measure({ ...options, angle });
        assert.equal(map.net, net);
        assert.equal(map.angular, angular);
        near(map.extra, map.losses.reduce((sum, loss) => sum + loss.area, 0));
        assert.equal(tracker.live, model.components.length);
      }
      assert.equal(a.measure({ ...options, angle: a.cutoff }).net, 0);
      assert.throws(() => a.measure({ angle: 90 }), RangeError);
    }
  } finally { a.dispose(); }
  assert.throws(() => a.measure(), /Closed optical inspection/);
  tracker.balanced('inspection');
});
