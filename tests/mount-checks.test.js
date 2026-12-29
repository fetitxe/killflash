import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { matrixDefaults } from '../src/matrix.js';
import { validateConfig, serializeConfig } from '../src/io/config.js';
import { generateAssembly } from '../src/assembly.js';
import { summaryLines, packageNotes } from '../src/model-text.js';
import { FIELDS } from '../src/controls.js';
import { clampContact } from '../src/slotted.js';
import { validateMesh } from '../src/geometry.js';
import { rayX } from './ray.js';

const wasm = await Module(); wasm.setup();
const config = (axes, dimensions = {}) => ({ ...matrixDefaults(axes), ...dimensions });
const build = (axes, dimensions) => generateAssembly(wasm, config(axes, dimensions));
const near = (x, y) => assert.ok(Math.abs(x - y) < 0.00002, `${x} vs ${y}`);
const rejects = (axes, dimensions, code) =>
  assert.throws(() => validateConfig(config(axes, dimensions)), { code: 'error.' + code });

test('a rigid reverse taper must traverse the mouth even with slots, a bevel or a flexible liner', () => {
  for (const construction of ['integral', 'visor', 'retainer']) {
    const axes = { construction, shape: 'cone' };
    rejects(axes, { diameterEnd: 42 }, 'insertCartPath');
    for (const retention of ['direct', 'slotted', 'sleeve']) {
      const ext = { ...axes, position: 'external', retention };
      rejects(ext, { diameterEnd: 44, interference: true }, 'outerCartPath');
      assert.doesNotThrow(() => validateConfig(config(ext, { diameterEnd: 40.1 })));
    }
  }
});

test('the actual stop plane limits insertion travel and the bevel is included on both sides', () => {
  for (const position of ['internal', 'external']) {
    const axes = { position, shape: 'cone', stop: position === 'internal' ? 'flange' : 'shoulder' };
    const dims = { diameterEnd: 40.4, mountLength: 10, stopPosition: 5, chamferMode: 'custom', chamfer: .5 };
    const m = build(axes, dims);
    for (const c of [m.components[0], m.coupons[0]]) {
      const [inside, outside] = rayX(c, -9.5);
      if (position === 'internal') near(2 * outside, 40.18);
      else near(2 * inside * Math.cos(Math.PI / m.parameters.segments), 40.22);
    }
    rejects(axes, { ...dims, stopPosition: 4 }, position === 'internal' ? 'insertRingEntry' : 'ringEntry');
  }
});

test('flanges, shoulders and cartridge seats reach the optic, not just the printed wall', () => {
  rejects({ stop: 'flange' }, { flangeWidth: .01 }, 'ringFlangeReach');
  for (const retention of ['direct', 'slotted', 'sleeve']) {
    const axes = { position: 'external', stop: 'shoulder', retention };
    rejects(axes, { shoulderSizing: 'custom', stopOpening: 40 }, 'ringStopOpening');
    rejects(axes, { shoulderSizing: 'custom', stopOpening: 39.999 }, 'ringStopOpening');
    const m = build(axes, { clearance: 1.5 });
    const k = Math.cos(Math.PI / m.parameters.segments);
    for (const c of [m.components[0], m.coupons[0]]) {
      const bore = rayX(c, -1.5)[0];
      near(2 * bore * k, m.parameters.stopOpening);
      assert.ok(bore < 20);
    }
  }
  rejects({ position: 'external', construction: 'retainer' }, { clearance: 4 }, 'plugFace');
});

test('liner passage uses its actual front edge, even when the unused cone is narrower', () => {
  const axes = { position: 'external', retention: 'sleeve', shape: 'cone' };
  const m = build(axes, { sleeveFrontGap: 4 });
  const k = Math.cos(Math.PI / m.parameters.segments);
  near(m.dimensions.opticalFree, (38.2 + 8 / 14) * k);
  for (const pair of [m.components, m.coupons]) {
    const sleeve = pair[1];
    near(sleeve.bounds.max[2], -4);
    near(2 * rayX(sleeve, -4.00001)[0] * k, m.dimensions.sleeveInnerEnd);
  }
  const stopped = build({ ...axes, stop: 'shoulder' });
  assert.ok(stopped.parameters.stopOpening / k < 38 + 2 * stopped.parameters.stopPosition / 14);
});

test('flexible transit is explicit for all constructions and cannot override a blocked rigid bore', () => {
  for (const construction of ['integral', 'retainer', 'visor']) {
    const axes = { construction, position: 'external', shape: 'cone', retention: 'sleeve' };
    const dims = { diameterEnd: 41, ribCount: 2, sleeveLip: true };
    const p = config(axes, dims);
    assert.ok(FIELDS.find(f => f.key === 'interference').show(p));
    rejects(axes, dims, 'sleeveTransit');
    rejects(axes, { innerFit: -2.7, interference: true }, 'sleeveRigidBore');
    const m = build(axes, { ...dims, interference: true });
    const note = m.notes.find(x => x.key === 'note.sleeveTransit');
    assert.ok(note.params.amount > 0);
    assert.ok(!m.notes.some(n => n.key === 'note.outer'));
  }
  const axes = { retention: 'sleeve', position: 'external', shape: 'cone', stop: 'shoulder' };
  const d = validateConfig(config(axes, { diameterEnd: 41, interference: true, sleeveFrontGap: 6, stopPosition: 5, sleeveLip: true }));
  near(d.sleeveTransit, 9 / 14 - .2);
});

test('lens distances share the assembled Z datum for every insert and do not infer radial contact', () => {
  for (const retention of ['direct', 'rings', 'threaded']) {
    for (const construction of ['integral', 'retainer', 'visor']) {
      const axes = { construction, retention };
      const m = build(axes, { mountLength: 14, lensRecess: 10 });
      const { lens } = m.dimensions;
      const recessed = construction === 'visor';
      near(lens.tipGap, recessed ? 10 : -4);
      near(lens.gridGap, recessed ? 10.6 : construction === 'retainer' ? 11.6 : 10);
      assert.equal(m.notes.some(n => n.key === 'note.tipAtLens'), !recessed);
      const restored = validateConfig(serializeConfig(m.parameters));
      assert.deepEqual(restored.lens, lens);
      assert.equal(validateConfig(config(axes)).lens, null);
      for (const lang of ['es', 'en']) assert.doesNotMatch(summaryLines(m, lang).join(' '), /NaN|undefined/);
    }
  }
  const m = build({ stop: 'flange' }, { mountLength: 14, stopPosition: 3, lensRecess: 11 });
  near(m.dimensions.lens.tipGap, 0);
  near(m.dimensions.lens.gridGap, 14);
  assert.match(packageNotes(m, 'probeta', 'es'), /plano de la lente/);
  const external = build({ position: 'external', stop: 'shoulder' }, { lensRecess: 1 });
  assert.deepEqual(external.dimensions.lens, { gridGap: 3, tipGap: null });
  for (const position of ['internal', 'external']) {
    const atSeat = build({ position, construction: 'visor' }, { lensRecess: 0 });
    assert.ok(atSeat.notes.some(n => n.key === 'note.seatAtLens'));
    assert.ok(!atSeat.notes.some(n => n.key === 'note.tipAtLens'));
  }
});

test('the plug optical budget includes both radial plays without changing the printed grid', () => {
  for (const position of ['internal', 'external']) {
    const axes = { construction: 'retainer', position };
    const fixed = { cartSizing: 'fixed', cartDiameter: 34 };
    const a = validateConfig(config(axes, fixed));
    const b = validateConfig(config(axes, { ...fixed, clearance: .8 }));
    near(a.gridDiameter, b.gridDiameter);
    near(b.shift - a.shift, .3 / a.cos);
    near(a.shiftedOpticalFree - b.shiftedOpticalFree, .6 / a.cos);
  }
});

test('clamp reference matches the actual tapered recess on the full body and coupon', () => {
  for (const construction of ['integral', 'visor', 'retainer']) {
    const m = build({ position: 'external', retention: 'slotted', shape: 'cone', construction }, { clampRecess: .6 });
    const contact = clampContact(m.parameters, m.dimensions);
    assert.equal(contact.length, 4);
    for (const [r, z] of contact) for (const part of [m.components[0], m.coupons[0]])
      near(rayX(part, z, 0, Math.PI / m.parameters.slotCount)[1], r);
  }
});

test('positive features that collapse at the STL coordinate are rejected by field, zero play stays valid', () => {
  for (const [axes, field] of [
    [{ stop: 'shoulder' }, 'stopThickness'], [{ retention: 'slotted' }, 'clampRecess'],
    [{ construction: 'retainer' }, 'retainerInterference'], [{ construction: 'retainer' }, 'retainerThickness'],
    [{ construction: 'visor' }, 'cartridgeAxialPlay'], [{ construction: 'visor' }, 'cartridgeClearance'],
    [{}, 'frameDepth'], [{ retention: 'sleeve' }, 'lipThickness'],
  ]) {
    const p = config({ position: 'external', ...axes }, { [field]: 1e-10, sleeveLip: true });
    assert.throws(() => validateConfig(p), e => e.code === 'error.coordinatePrecision' && e.fields.includes(field), field);
  }
  assert.doesNotThrow(() => validateConfig(config({ position: 'external', construction: 'visor' },
    { cartridgeClearance: 0, cartridgeAxialPlay: 0 })));
});

test('two outward-oriented closed shells touching only at a vertex do not make a printable solid', () => {
  const v = new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,1, -1,0,0, 0,-1,0, 0,0,-1]);
  const a = [0,2,1, 0,1,3, 0,3,2, 1,2,3], b = [0,4,5, 0,6,4, 0,5,6, 4,6,5];
  near(validateMesh(v.slice(0,12), new Uint32Array(a)), 1/6);
  assert.throws(() => validateMesh(v, new Uint32Array([...a, ...b])), { code: 'error.meshConnected' });
  assert.throws(() => validateMesh(v, new Uint32Array([...a, ...a])), { code: 'error.meshClosed' });
});

test('complementary threads remain clear at intermediate rotation with screw advance in either hand', () => {
  for (const hand of ['left', 'right']) {
    const owned = [], keep = x => { owned.push(x); return x; };
    try {
      const sample = (position, diameter) => {
        const c = build({ position, retention: 'threaded' }, {
          diameter, threadStarts: 3, threadHand: hand, segments: 96, clearance: .1, mountLength: 6,
        }).coupons[0];
        return keep(new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: c.positions, triVerts: c.indices })));
      };
      const a = sample('internal', 40), b = sample('external', 40.7);
      for (const angle of [1.875, 3.75, 28]) {
        const dz = (hand === 'right' ? 1 : -1) * 3 * angle / 360;
        const moved = keep(keep(a.rotate([0,0,angle])).translate([0,0,dz]));
        const overlap = keep(moved.intersect(b));
        assert.equal(overlap.status(), 'NoError');
        assert.ok(Math.abs(overlap.volume()) < 1e-7);
      }
    } finally { owned.reverse().forEach(x => x.delete()); }
  }
});

test('zero thread clearance and faceting risks are warnings, not hidden sizing changes', () => {
  const axes = { retention: 'threaded' };
  const zero = build(axes, { clearance: 0 });
  assert.match(summaryLines(zero, 'es').join(' '), /holgura cero/);
  for (const position of ['internal','external']) {
    const fine = build({ ...axes, position }, { segments: 96, clearance: .69 });
    assert.match(summaryLines(fine, 'en').join(' '), /Faceting/);
    near(fine.parameters.clearance, .69);
  }
});
