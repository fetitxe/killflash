import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'manifold-3d';
import { defaultsForMode } from '../src/io/legacy.js';
import { defaultsForDesign } from '../src/io/historical.js';
import { toEditorConfig as migrateConfig, serializeConfig, validateConfig, toEditorConfig } from '../src/io/config.js';
import { generateAssembly } from '../src/assembly.js';
import { validateMesh } from '../src/geometry.js';
import { encodeSTL } from '../src/io/stl.js';
import { encodeZIP } from '../src/zip.js';
import { setLanguage, errorMessage } from '../src/i18n.js';
import { localizeModel, summaryLines, packageNotes, formatRingID } from '../src/model-text.js';

const wasm = await Module(); wasm.setup();
const config = (construction, changes = {}) => ({ ...defaultsForMode('outer'), construction, height: 3, ...changes });
const near = (a, b, tol = 4e-4) => assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b}`);
function solid(piece) {
  return new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: piece.positions, triVerts: piece.indices }));
}
function pointInside(piece, [x, y, z]) {
  // Independent +X ray/triangle intersections through the final export coordinates.
  const hits = [];
  for (let t = 0; t < piece.indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => piece.positions.subarray(piece.indices[t + k] * 3, piece.indices[t + k] * 3 + 3));
    const by = b[1] - a[1], bz = b[2] - a[2], cy = c[1] - a[1], cz = c[2] - a[2];
    const det = by * cz - cy * bz;
    if (Math.abs(det) < 1e-10) continue;
    const u = ((y - a[1]) * cz - cy * (z - a[2])) / det;
    const v = (by * (z - a[2]) - (y - a[1]) * bz) / det;
    const hit = a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]);
    if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8 && hit > x) hits.push(hit);
  }
  const unique = hits.sort((a, b) => a - b).filter((h, i, a) => !i || h - a[i - 1] > 1e-4);
  return unique.length % 2 === 1;
}

for (const design of ['captured', 'plug', 'outer']) {
  test(`${design}: one or two internal grooves remove only skirt material in both body STLs`, () => {
    const base = defaultsForDesign(design);
    const plain = generateAssembly(wasm, { ...base, couponLength: base.mountLength });
    const old = serializeConfig(plain.parameters);
    assert.ok(!Object.hasOwn(old.fit, 'oRingCount'));
    assert.equal(validateConfig(old).oRings, null);
    for (const count of [1, 2]) {
      const p = { ...base, oRingCount: count === 1 ? 'one' : 'two' };
      const m = generateAssembly(wasm, p), g = m.dimensions.oRings;
      const c = Math.cos(Math.PI / p.segments);
      assert.equal(g.count, count);
      const { id, width } = g.grooves[0];
      near(id, 40); near(g.depth, .75); near(g.h, .85);
      near(g.wall, m.stats.diameter / 2 * c - 20.85);
      near(width * g.h * (40 + g.h), 41);
      near(g.passage, 39.7); assert.equal(g.cartridgeFirst, false);
      assert.deepEqual(g.grooves.map(x => x.x), count === 1 ? [7.2] : [p.chamfer + (14 - p.chamfer) / 3, p.chamfer + (14 - p.chamfer) * 2 / 3]);
      const saved = serializeConfig(m.parameters);
      assert.equal(saved.fit.oRingCount, p.oRingCount);
      const reload = generateAssembly(wasm, toEditorConfig(JSON.parse(JSON.stringify(saved))).config);
      assert.deepEqual(reload.dimensions, m.dimensions);
      for (const kind of ['components', 'coupons']) {
        const [body] = m[kind];
        assert.deepEqual(m[kind].map(x => x.id), plain[kind].map(x => x.id));
        assert.ok(validateMesh(body.positions, body.indices) > 0);
        const area = p.segments * Math.tan(Math.PI / p.segments) * (20.85 ** 2 - 20.1 ** 2);
        near(plain[kind][0].volume - body.volume, count * area * width, .002);
        for (const { z } of g.grooves) {
          assert.ok(!pointInside(body, [20.4, .037, z]));
          assert.ok(pointInside(body, [21, .037, z]));
          for (const sign of [-1, 1]) {
            assert.ok(!pointInside(body, [20.4, .037, z + sign * (width / 2 - .01)]));
            assert.ok(pointInside(body, [20.4, .037, z + sign * (width / 2 + .01)]));
          }
        }
        for (const [i, piece] of m[kind].entries()) {
          const other = i === 0 ? reload[kind][i] : plain[kind][i];
          assert.deepEqual(encodeSTL(piece.positions, piece.indices), encodeSTL(other.positions, other.indices));
        }
      }
      for (const lang of ['es', 'en']) {
        const text = summaryLines(localizeModel(m, lang), lang).join(' ');
        assert.match(text, /0[,.]75 mm/);
        assert.match(packageNotes(m, 'probeta', lang), /0[,.]75 mm/);
      }
    }
  });
}

test('integrated skirt: rings extend the coupon to the full skirt but keep the plain band setting', () => {
  const p = defaultsForDesign('outer');
  const plain = generateAssembly(wasm, p);
  const active = generateAssembly(wasm, { ...p, oRingCount: 'one' });
  const saved = serializeConfig(active.parameters);
  near(plain.coupons[0].bounds.max[2], -9);
  near(active.coupons[0].bounds.max[2], 0);
  near(active.coupons[0].bounds.min[2], -14);
  assert.equal(active.couponDescription.key, 'coupon.rings');
  assert.equal(active.stats.cells, plain.stats.cells);
  assert.equal(saved.printing.couponLength, 5);
  delete saved.fit.oRingCount;
  assert.throws(() => generateAssembly(wasm, saved), { code: 'error.invalidConfig' });
  saved.retention.interface = 'direct';
  const off = generateAssembly(wasm, saved);
  for (const kind of ['components', 'coupons']) {
    const [a] = plain[kind], [b] = off[kind];
    assert.deepEqual(encodeSTL(a.positions, a.indices), encodeSTL(b.positions, b.indices));
  }
});

test('integrated cylinder: automatic grooves use only the space between chamfer and shoulder', () => {
  const p = { ...defaultsForDesign('outer'), stop: 'shoulder', stopPosition: 4, oRingCount: 'two' };
  const r = validateConfig(p).oRings;
  near(r.span, 10); near(r.grooves[0].x, 3.6); near(r.grooves[1].x, 6.8);
  const single = validateConfig({ ...p, oRingCount: 'one' }).oRings;
  near(single.grooves[0].x, 5.2);
  for (const [changes, code] of [
    [{ oRingSecondPosition: 9.8 }, 'ringPosition'], [{ oRingSecondPosition: 10.1 }, 'ringCentre'],
    [{ shape: 'cone', stop: 'none' }, 'ringShoulder'],
    [{ shape: 'cone', diameterEnd: 42 }, 'ringEntry'],
    [{ shoulderSizing: 'custom', stopOpening: 40.1 }, 'ringStopOpening'],
  ]) assert.throws(() => validateConfig({ ...p, ...changes }), e => e.code === 'error.' + code);
});

test('integrated cone: measure both edges of each tapered groove and the stop on final printable meshes', () => {
  const p = { ...defaultsForDesign('outer'), shape: 'cone', diameterEnd: 38, stop: 'shoulder',
    oRingCount: 'two', oRingPosition: 3.5, oRingSecondPosition: 10.5, oRingID: 39.3, oRingSecondID: 38.4 };
  const m = generateAssembly(wasm, p), r = m.dimensions.oRings;
  const automatic = validateConfig({ ...p, oRingID: null, oRingSecondID: null }).oRings;
  near(automatic.grooves[0].id, 39.5); near(automatic.grooves[1].id, 38.5);
  near(r.grooves[0].id, 39.3); near(r.grooves[1].id, 38.4);
  assert.throws(() => validateConfig({ ...p, oRingSecondID: 39.3 }),
    e => e.code === 'error.ringDiameter' && e.fields[0] === 'oRingSecondID');
  const saved = serializeConfig(m.parameters);
  assert.equal(saved.fit.oRingSecondID, 38.4);
  const again = generateAssembly(wasm, toEditorConfig(saved).config);
  for (const lang of ['es', 'en']) {
    const notes = packageNotes(m, 'probeta', lang);
    assert.match(notes, /39[.,]5 mm/); assert.match(notes, /38[.,]4 mm/);
    assert.ok(!notes.includes('NaN'));
  }
  for (const kind of ['components', 'coupons']) {
    const [piece] = m[kind], [reloaded] = again[kind];
    assert.equal(m[kind].length, 1);
    assert.ok(validateMesh(piece.positions, piece.indices) > 0);
    assert.deepEqual(encodeSTL(piece.positions, piece.indices), encodeSTL(reloaded.positions, reloaded.indices));
    const k = Math.cos(Math.PI / p.segments);
    for (const g of r.grooves) {
      const width = (g.id + 1) / (.85 * (g.diameter + .85));
      for (const z of [g.z - width / 2, g.z + width / 2]) {
        const radii = [];
        for (let i = 0; i < piece.positions.length; i += 3) {
          const [x, y, at] = piece.positions.subarray(i, i + 3);
          if (Math.abs(at - z) < 1e-5) radii.push(k * Math.hypot(x, y));
        }
        assert.ok(radii.length >= 2 * p.segments);
        const local = 20 - (z + 14) / 14;
        near(Math.min(...radii), local + .1);
        near(Math.max(...radii), local + .85);
      }
    }
    assert.ok(pointInside(piece, [m.parameters.stopOpening / (2 * k) + .05, .037, -1.6]));
    assert.ok(!pointInside(piece, [m.parameters.stopOpening / (2 * k) + .05, .037, -2.1]));
  }
});

const insertWithRings = changes => ({ ...defaultsForDesign('insert'), oRingCount: 'two', ...changes });

for (const options of [{}, { frameDepth: 1.2 }, { mountLength: 10 }, { mountLength: 10, stop: 'flange' }]) {
  test(`insert: external grooves on the rim or extension ${JSON.stringify(options)}`, () => {
    const base = insertWithRings(options);
    const plain = generateAssembly(wasm, { ...base, oRingCount: 'none' });
    const span = base.mountLength || base.height;
    for (const count of [1, 2]) {
      const m = generateAssembly(wasm, { ...base, oRingCount: count === 1 ? 'one' : 'two' });
      const r = m.dimensions.oRings;
      assert.equal(r.external, true);
      assert.equal(r.onRim, !base.mountLength);
      assert.equal(r.grooves.length, count);
      assert.equal(m.stats.cells, plain.stats.cells);
      assert.equal(m.dimensions.opticalFree, plain.dimensions.opticalFree);
      assert.equal(m.stats.totalLength, plain.stats.totalLength);
      near(m.dimensions.fitEntrance, 39.8);
      near(m.coupons[0].bounds.min[2], -base.mountLength);
      near(m.coupons[0].bounds.max[2], span - base.mountLength);
      const saved = serializeConfig(m.parameters);
      const reload = generateAssembly(wasm, JSON.parse(JSON.stringify(saved)));
      const derived = validateConfig(saved);
      assert.equal(saved.derived.markHeight, derived.p.markHeight);
      assert.ok(derived.p.markDepth > 0);
      for (const g of r.grooves) {
        near(g.seat, 38.3); near(g.stretch, 0); near(g.depth, .75);
        near(g.meanDiameter + g.h, 40);
        near(g.wall, r.onRim ? .4501 : .85255);
        assert.ok(g.end < -base.mountLength + r.span);
        if (r.onRim) assert.ok(Math.abs(derived.markZ - g.z) > (g.width + derived.p.markHeight) / 2);
      }
      for (const key of ['components', 'coupons']) {
        assert.equal(m[key].length, 1);
        const [piece] = m[key], [copy] = reload[key];
        assert.ok(validateMesh(piece.positions, piece.indices) > 0);
        assert.deepEqual(encodeSTL(piece.positions, piece.indices), encodeSTL(copy.positions, copy.indices));
        for (const { z, width } of r.grooves) {
          assert.ok(pointInside(piece, [19, .037, z]));
          assert.ok(!pointInside(piece, [19.5, .037, z]));
          for (const sign of [-1, 1]) {
            assert.ok(pointInside(piece, [19.5, .037, z + sign * (width / 2 + .01)]));
            assert.ok(!pointInside(piece, [19.5, .037, z + sign * (width / 2 - .01)]));
          }
        }
      }
      if (r.onRim) {
        assert.equal(m.stats.cells, 121);
        const area = base.segments * Math.sin(2 * Math.PI / base.segments) / 2;
        const volume = area * ((19.9 ** 2 - derived.openingRadius ** 2) * span
          - count * (19.9 ** 2 - 19.15 ** 2) * r.grooves[0].width);
        near(m.coupons[0].volume, volume, .002);
      }
      const disabled = generateAssembly(wasm, { ...m.parameters, oRingCount: 'none' });
      assert.deepEqual(disabled.stats, plain.stats);
      assert.deepEqual(disabled.coupons[0].bounds, plain.coupons[0].bounds);
      assert.ok(!Object.hasOwn(serializeConfig(disabled.parameters).fit, 'oRingCount'));
    }
  });
}

test('external O-rings: cord thinning and squeeze conserve volume before and after insertion', () => {
  const p = insertWithRings({ oRingID: 38, height: 2.4 });
  const m = generateAssembly(wasm, p);
  const [a,b] = m.dimensions.oRings.grooves;
  near(a.x, .6); near(b.x, 1.8);
  near(a.stretch, .806735); near(a.seat, 38.306559);
  assert.ok(a.cord < 1 && a.depth < .75 && a.end < b.start);
  near(a.h / a.cord, .85);
  near(a.cord ** 2 * (a.seat + a.cord), 39, 1e-8);
  near(a.width * a.h * a.meanDiameter, 39, 1e-8);
  for (const lang of ['es','en']) {
    assert.match(packageNotes(m, 'probeta', lang), /0[.,]807/);
    assert.match(localizeModel(m, lang).couponDescription, /2[.,]4 mm/);
  }
});

test('tapered insert: A2 at the tip, A1 at the grid, both seats follow the same cone on both solids', () => {
  const p = insertWithRings({ shape: 'cone', diameterEnd: 38, mountLength: 12, stop: 'flange',
    oRingPosition: 2.4, oRingSecondPosition: 7.2, oRingID: 36.5, oRingSecondID: 37.4 });
  const m = generateAssembly(wasm, p), r = m.dimensions.oRings;
  near(r.span, 10); near(r.grooves[0].diameter, 38.4); near(r.grooves[1].diameter, 39.2);
  assert.notEqual(r.grooves[0].h, r.grooves[1].h);
  assert.deepEqual(validateConfig(serializeConfig(m.parameters)).oRings, r);
  for (const piece of [m.components[0], m.coupons[0]]) {
    assert.ok(pointInside(piece, [20.4, .037, -1.5]));
    assert.ok(!pointInside(piece, [20.4, .037, -2.1]));
    for (const g of r.grooves) for (const z of [g.start, g.end]) {
      const radii = [];
      for (let i = 0; i < piece.positions.length; i += 3) {
        const [x,y,at] = piece.positions.subarray(i,i+3);
        if (Math.abs(at - z) < 1e-5) radii.push(Math.hypot(x,y));
      }
      assert.ok(radii.length >= 2 * p.segments);
      near(Math.max(...radii), 20 + z / 12 - .1);
      near(Math.min(...radii), 20 + z / 12 - g.h);
    }
  }
});

test('displayed automatic IDs can be entered as catalogue values on both tapered profiles', () => {
  for (const design of ['insert', 'outer']) {
    const p = { ...defaultsForDesign(design), shape: 'cone', diameterEnd: 38, mountLength: 12,
      stop: design === 'insert' ? 'flange' : 'shoulder', oRingCount: 'two' };
    const r = validateConfig(p).oRings;
    for (const lang of ['es', 'en']) {
      const [oRingID, oRingSecondID] = r.grooves.map(g => Number(formatRingID(g, lang).replace(',', '.')));
      assert.doesNotThrow(() => validateConfig({ ...p, oRingID, oRingSecondID }));
      if (design === 'insert') {
        assert.equal(oRingID, 36.766666);
        assert.throws(() => validateConfig({ ...p, oRingID: 36.767 }), e => e.params.max === oRingID);
      }
    }
  }
});

test('insert: reject missing support, blocked insertion, thin walls and misplaced exterior grooves', () => {
  const cone = { mountLength: 12, shape: 'cone', stop: 'flange', diameterEnd: 38 };
  for (const [changes, code, field] of [
    [{ ...cone, stop: 'none' }, 'ringFlange', 'stop'],
    [{ ...cone, diameterEnd: 42 }, 'insertRingEntry', 'diameterEnd'],
    [{ ...cone, flangeWidth: .05 }, 'ringFlangeReach', 'flangeWidth'],
    [{ ...cone, oRingSecondID: 39 }, 'insertRingLoose', 'oRingSecondID'],
    [{ ...cone, oRingSecondPosition: 9.9 }, 'insertRingPosition', 'oRingSecondPosition'],
    [{ ...cone, oRingPosition: .1 }, 'insertRingCentre', 'oRingPosition'],
    [{ mountLength: 10, skirt: .5 }, 'insertRingWall', 'skirt'],
    [{ rim: .65 }, 'ringRim', 'rim'],
    [{ oRingID: 40 }, 'insertRingLoose', 'oRingID'],
    [{ oRingSection: .1 }, 'ringDepth', 'oRingSection'],
    [{ oRingPosition: 4, oRingSecondPosition: 5 }, 'ringSpacing', 'oRingSecondPosition'],
    [{ height: 2 }, 'insertRingPosition', 'height'],
  ]) assert.throws(() => validateConfig(insertWithRings(changes)), e => e.code === 'error.' + code && e.fields.includes(field));
});

test('O-ring positions follow the rear entry, including the legacy origin and manual dimensions', () => {
  const p = { ...defaultsForDesign('captured'), calculation: 'legacy', oRingCount: 'two',
    oRingID: 39.8, oRingPosition: 3, oRingSecondPosition: 10, oRingSqueeze: 20 };
  const m = generateAssembly(wasm, p), r = m.dimensions.oRings;
  near(r.depth, .7); near(r.grooves[0].id, 39.8);
  near(r.grooves[0].z, m.stats.minZ + 3); near(r.grooves[1].z, m.stats.minZ + 10);
  assert.deepEqual(validateConfig(serializeConfig(m.parameters)).oRings, r);
  const tight = generateAssembly(wasm, { ...defaultsForDesign('captured'), oRingCount: 'one',
    oRingSection: 1.5, oRingSqueeze: 35 });
  assert.ok(tight.dimensions.oRings.cartridgeFirst);
  assert.ok(tight.notes.some(n => n.key === 'note.ringBlocked'));
});

test('O-ring fit rejects missing contact, lost walls, overlapping grooves and invalid entries', () => {
  const p = { ...defaultsForDesign('plug'), oRingCount: 'one' };
  for (const [params, code, field] of [
    [{ oRingID: 39 }, 'ringDiameter', 'oRingID'], [{ oRingID: 40.1 }, 'ringDiameter', 'oRingID'],
    [{ oRingSqueeze: 100 }, 'ringSqueeze', 'oRingSqueeze'], [{ oRingSqueeze: 0 }, 'positive', 'oRingSqueeze'],
    [{ oRingSection: 0 }, 'positive', 'oRingSection'], [{ oRingSection: NaN }, 'numeric', 'oRingSection'],
    [{ oRingSection: .1 }, 'ringDepth', 'oRingSection'], [{ skirt: .6 }, 'ringWall', 'skirt'],
    [{ oRingSection: 22, oRingSqueeze: 96 }, 'ringPassage', 'oRingSection'],
    [{ oRingPosition: .8 }, 'ringPosition', 'oRingPosition'], [{ oRingPosition: 13.9 }, 'ringPosition', 'oRingPosition'],
    [{ oRingCount: 'two', oRingPosition: 6, oRingSecondPosition: 6.5 }, 'ringSpacing', 'oRingSecondPosition'],
    [{ oRingCount: 'two', oRingPosition: 9, oRingSecondPosition: 4 }, 'ringSpacing', 'oRingSecondPosition'],
    [{ oRingCount: 'three' }, 'choice', 'oRingCount'],
    [{ design: 'sleeve' }, 'choice', 'oRingCount'],
  ]) assert.throws(() => validateConfig({ ...p, ...params }), e => e.code === 'error.' + code && e.fields.includes(field));
  assert.equal(validateConfig({ ...p, oRingCount: 'none', oRingSqueeze: NaN }).oRings, null);
  assert.equal(validateConfig({ ...p, oRingSecondPosition: -2 }).oRings.count, 1);
});

for (const construction of ['visor', 'retainer']) {
  test(`${construction}: separate connected watertight solids, exact STL coordinates and ZIP entries`, () => {
    const m = generateAssembly(wasm, config(construction));
    const ids = construction === 'visor' ? ['body', 'cartridge'] : ['body', 'cartridge', 'retainer'];
    assert.deepEqual(m.components.map(c => c.id), ids); assert.deepEqual(m.coupons.map(c => c.id), ids);
    for (const c of [...m.components, ...m.coupons]) {
      assert.ok(validateMesh(c.positions, c.indices) > 0);
      const bytes = encodeSTL(c.positions, c.indices), view = new DataView(bytes);
      assert.equal(bytes.byteLength, 84 + 50 * c.triangles);
      for (let i = 0; i < c.indices.length; i++) for (let k = 0; k < 3; k++) {
        near(view.getFloat32(84 + Math.floor(i / 3) * 50 + 12 + i % 3 * 12 + k * 4, true), c.positions[c.indices[i] * 3 + k], 1e-10);
      }
    }
    near(m.components[1].bounds.min[2], 0); near(m.components[1].bounds.max[2], 3);
    const files = m.components.map(c => ({ name: c.id + '.stl', data: encodeSTL(c.positions, c.indices) }));
    const zip = new Uint8Array(encodeZIP(files));
    // End-of-central-directory entry count: no optic, lens, screw or helper mesh.
    assert.equal(new DataView(zip.buffer).getUint16(zip.length - 12, true), ids.length);
    assert.equal(m.reference !== null, construction === 'visor');
    assert.equal(m.parameters.schemaVersion, 3);
  });

  test(`${construction}: positive diametral clearance, independent coupling length and grid depth`, () => {
    const a = generateAssembly(wasm, config(construction)), b = generateAssembly(wasm, config(construction, { height: 5 }));
    const c = generateAssembly(wasm, config(construction, { mountLength: 20, clearance: 0.6 }));
    near(a.dimensions.pocketDiameter - a.dimensions.cartridgeDiameter, 0.2);
    near(c.dimensions.fitEntrance, 40.6); near(b.stats.totalLength - a.stats.totalLength, 2);
    near(c.stats.totalLength - a.stats.totalLength, 6);
    assert.equal(a.stats.cells, b.stats.cells);
    const d = validateConfig(config(construction)), body = a.components[0];
    assert.ok(pointInside(body, [d.outerAt(0) - 0.2, 0.037, d.minZ + 3]));
    assert.ok(!pointInside(body, [d.innerAt(0) - 0.2, 0.037, d.minZ + 3]));
    assert.ok(!pointInside(body, [d.innerAt(0) + 0.15, 0.037, d.minZ + 0.1]));
    assert.ok(pointInside(body, [d.innerAt(0) + 0.15, 0.037, d.minZ + 0.8]));
    assert.ok(!pointInside(body, [d.pocketRadius - 0.05, 0.037, 1.3]));
    assert.ok(pointInside(body, [d.pocketRadius + 0.05, 0.037, 1.3]));
    assert.ok(d.cartridgeRadius * d.cos - d.supportRadius - d.drift >= d.p.cartridgeOverlap);
  });

  test(`${construction}: no part intersections throughout radial/axial play and arbitrary cartridge rotation`, () => {
    const input = config(construction), d = validateConfig(input), m = generateAssembly(wasm, input);
    const fixed = m.components.filter(c => c.id !== 'cartridge').map(solid), cart = solid(m.components[1]);
    const radialTravel = d.pocketRadius * d.cos - d.cartridgeRadius;
    try {
      for (const angle of [0, 0.57, 1.23]) for (const z of construction === 'visor' ? [-input.cartridgeAxialPlay / 2, input.cartridgeAxialPlay / 2] : [0, input.cartridgeAxialPlay]) {
        const rotated = cart.rotate([0, 0, angle]), moved = rotated.translate([radialTravel, 0, z]);
        try { for (const body of fixed) {
          const intersection = body.intersect(moved);
          try { assert.ok(intersection.volume() < 1e-6); } finally { intersection.delete(); }
        } } finally { moved.delete(); rotated.delete(); }
      }
    } finally { cart.delete(); fixed.forEach(s => s.delete()); }
  });

  test(`${construction}: functional coupons reproduce body surfaces without grid or engraving`, () => {
    const p = config(construction), m = generateAssembly(wasm, p);
    const cart = m.components[1], ring = m.coupons[1], body = m.components[0], coupon = m.coupons[0];
    assert.ok(ring.volume < cart.volume); assert.deepEqual(ring.bounds, cart.bounds);
    assert.ok(coupon.volume > body.volume); assert.deepEqual(coupon.bounds, body.bounds);
    assert.equal(m.couponDescription.key, 'coupon.cartridge');
    const different = generateAssembly(wasm, { ...p, couponLength: 1 });
    for (let i = 0; i < m.coupons.length; i++) assert.deepEqual(m.coupons[i].positions, different.coupons[i].positions);
  });

  test(`${construction}: ES/EN export geometry and versioned configuration round-trip are identical`, () => {
    const input = config(construction);
    setLanguage('es'); const es = generateAssembly(wasm, input);
    setLanguage('en'); const en = generateAssembly(wasm, JSON.parse(JSON.stringify(es.parameters)));
    try {
      assert.deepEqual(es.parameters, en.parameters);
      for (const kind of ['components', 'coupons']) for (let i = 0; i < es[kind].length; i++) {
        assert.deepEqual(encodeSTL(es[kind][i].positions, es[kind][i].indices), encodeSTL(en[kind][i].positions, en[kind][i].indices));
      }
      const a = localizeModel(es, 'es'), b = localizeModel(en, 'en');
      assert.notEqual(a.components[1].label, b.components[1].label);
      assert.match(summaryLines(b, 'en').join(' '), /axial play/);
      assert.match(packageNotes(en, 'probeta', 'en'), /open ring/);
    } finally { setLanguage('es'); }
  });
}

test('visor capture has a separate body stop, measured annular bearing and no lens inference', () => {
  const input = config('visor'), d = validateConfig(input), m = generateAssembly(wasm, input), body = m.components[0];
  near(m.reference.z, -0.1); near(m.reference.innerRadius, 16.5); near(m.reference.outerRadius, 20);
  assert.ok(d.cartridgeRadius * d.cos - 16.5 - d.drift >= input.cartridgeOverlap);
  assert.ok(pointInside(body, [19, 0.037, -0.05])); // own body stop on outer optic rim
  assert.ok(!pointInside(body, [19, 0.037, -0.3]));
  assert.ok(pointInside(body, [17, 0.037, 3.5])); // front lip bears only on frame
  assert.ok(!pointInside(body, [16, 0.037, 3.5]));
  assert.ok(!m.parameters.lensKnown); assert.ok(m.notes.some(n => n.key === 'note.lensUnknown'));
  const lens = generateAssembly(wasm, { ...input, lensKnown: true, lensDistance: 15 });
  for (let i = 0; i < m.components.length; i++) assert.deepEqual(m.components[i].positions, lens.components[i].positions);
});

test('three-part annular plug has a press-fit shank, entry chamfer and flush-diameter head stop', () => {
  const input = config('retainer'), d = validateConfig(input), m = generateAssembly(wasm, input), [body, , retainer] = m.components;
  near(retainer.bounds.min[2], input.height + input.cartridgeAxialPlay);
  near(retainer.bounds.max[2] - retainer.bounds.min[2], input.retainerLength + input.retainerThickness);
  near(m.dimensions.plugDiameter - m.dimensions.pocketDiameter, input.retainerInterference);
  near(m.stats.diameter, m.dimensions.skirtOuterEntrance);
  assert.ok(!Object.hasOwn(m.dimensions, 'boltCircle'));
  assert.ok(pointInside(retainer, [d.plugRadius - 0.05, 0.037, d.retainerZ + input.retainerChamfer + 0.2]));
  assert.ok(!pointInside(retainer, [d.plugRadius - 0.05, 0.037, d.retainerZ + 0.02]));
  assert.ok(pointInside(retainer, [d.bodyRadius - 0.1, 0.037, d.bodyFront + 0.2]));
  assert.ok(!pointInside(retainer, [d.bodyRadius - 0.1, 0.037, d.bodyFront - 0.2]));
  near(body.bounds.max[2], d.bodyFront);
  const a = solid(body), b = solid(retainer), overlap = a.intersect(b);
  try {
    assert.ok(overlap.volume() > 0); // intentional undeformed press-fit overlap
    const box = overlap.boundingBox();
    assert.ok(box.min[2] > input.height + input.cartridgeAxialPlay - 1e-5);
    assert.ok(box.max[2] <= d.bodyFront + 1e-5);
  } finally { overlap.delete(); b.delete(); a.delete(); }
});

test('unsupported combinations, interference, insufficient bearings and lens conflicts identify editable fields', () => {
  const cases = [
    ['visor', { mode: 'insert' }, 'error.cartridgeMode', 'construction'],
    ['retainer', { mode: 'slotted' }, 'error.cartridgeMode', 'construction'],
    ['retainer', { shape: 'cone' }, 'error.cartridgeMode', 'shape'],
    ['visor', { stop: 'shoulder' }, 'error.cartridgeMode', 'stop'],
    ['visor', { cartridgeClearance: -0.01 }, 'error.nonnegative', 'cartridgeClearance'],
    ['retainer', { cartridgeAxialPlay: -0.1 }, 'error.nonnegative', 'cartridgeAxialPlay'],
    ['retainer', { retainerInterference: 0 }, 'error.positive', 'retainerInterference'],
    ['retainer', { retainerLength: 0 }, 'error.positive', 'retainerLength'],
    ['retainer', { retainerChamfer: 3 }, 'error.retainerChamfer', 'retainerChamfer'],
    ['retainer', { retainerChamfer: 0.05 }, 'error.retainerWall', 'retainerChamfer'],
    ['visor', { frameDepth: 0 }, 'error.positive', 'frameDepth'],
    ['visor', { visorRimOpening: 30 }, 'error.cartridgeSpace', 'visorRimOpening'],
    ['visor', { visorRimOpening: 35 }, 'error.cartridgeBearing', 'visorRimOpening'],
    ['retainer', { cartridgeRim: 0.6, cartridgeClearance: 1 }, 'error.cartridgeBearing', 'cartridgeRim'],
    ['retainer', { lensKnown: true, lensDistance: 0.5 }, 'error.cartridgeLens', 'lensDistance'],
    ['visor', { lensKnown: true, lensDistance: 0.2, cartridgeAxialPlay: 0.5 }, 'error.cartridgeLens', 'lensDistance'],
  ];
  for (const [mode, change, code, field] of cases) assert.throws(() => generateAssembly(wasm, config(mode, change)), e => {
    assert.equal(e.code, code); assert.ok(e.fields.includes(field));
    assert.ok(!errorMessage(e, 'en').includes('error.')); return true;
  });
});

test('two-part cartridge is centered in its actual axial play and has no coplanar contact in nominal assembly', () => {
  const p = config('visor'), d = validateConfig(p), m = generateAssembly(wasm, p);
  near(-d.supportZ, p.cartridgeAxialPlay / 2); near(d.lipZ - p.height, p.cartridgeAxialPlay / 2);
  const [body, cart] = m.components.map(solid), intersection = body.intersect(cart);
  try { assert.ok(intersection.isEmpty()); } finally { intersection.delete(); cart.delete(); body.delete(); }
  // Verify the visible gap from final triangles, not just dimensional metadata.
  assert.ok(!pointInside(m.components[0], [17, 0.037, p.height + p.cartridgeAxialPlay / 4]));
  assert.ok(pointInside(m.components[0], [17, 0.037, p.height + p.cartridgeAxialPlay * 3 / 4]));
});

test('old bolted review JSON is rejected rather than silently converted to a press-fit closure', () => {
  const old = config('retainer'); delete old.retainerInterference;
  old.retainerHole = 2.4; old.retainerCount = 3;
  assert.throws(() => migrateConfig(old), { code: 'error.retainerLegacy' });
});

test('obsolete rim confirmation flags are ignored on import and never re-exported', () => {
  const baseline = generateAssembly(wasm, config('visor'));
  for (const visorRimKnown of [false, true, null, 'obsolete']) {
    const model = generateAssembly(wasm, { ...config('visor'), visorRimKnown });
    assert.ok(!Object.hasOwn(model.parameters, 'visorRimKnown'));
    for (let i = 0; i < model.components.length; i++) {
      assert.deepEqual(encodeSTL(model.components[i].positions, model.components[i].indices), encodeSTL(baseline.components[i].positions, baseline.components[i].indices));
    }
  }
});

test('legacy configurations migrate explicitly to integral and cannot acquire a new construction by accident', () => {
  for (const schemaVersion of [1, 2]) {
    const old = { ...config('visor'), schemaVersion };
    const result = migrateConfig(old);
    assert.equal(result.config.construction, 'integral'); assert.equal(result.config.schemaVersion, 5);
    assert.ok(result.migrated); assert.equal(result.notice.key, 'migration.v' + schemaVersion);
    if (schemaVersion === 2) {
      const a = generateAssembly(wasm, old), b = generateAssembly(wasm, { ...old, schemaVersion: 3, construction: 'integral' });
      assert.deepEqual(a.components[0].positions, b.components[0].positions);
    }
  }
});

test('thin perimeter openings can still be filled in the detachable cartridge', () => {
  const p = config('retainer');
  const a = generateAssembly(wasm, p), b = generateAssembly(wasm, { ...p, perimeterPolicy: 'close', residualWidth: 1.5 });
  assert.ok(b.stats.closedResiduals > 0); assert.equal(a.stats.cells - b.stats.cells, b.stats.closedResiduals);
  assert.ok(b.components[1].volume > a.components[1].volume);
  assert.deepEqual(a.components[0].positions, b.components[0].positions);
});

test('reproducible removable examples remain valid', () => {
  for (const name of ['visor', 'retainer']) {
    const p = JSON.parse(fs.readFileSync(new URL(`../examples/v3/cartridge_${name}.json`, import.meta.url)));
    const m = generateAssembly(wasm, p);
    assert.equal(m.parameters.construction, name);
    for (const c of [...m.components, ...m.coupons]) assert.ok(validateMesh(c.positions, c.indices) > 0);
  }
});

test('automatic openings and automatic body engraving remain valid at all supported contour resolutions', () => {
  for (const construction of ['visor', 'retainer']) for (const segments of [96, 192, 384]) {
    const p = config(construction, { segments, opticalDiameter: 0, height: 0.5 });
    const m = generateAssembly(wasm, p), d = validateConfig(p);
    assert.ok(m.dimensions.opticalFree > 30);
    assert.ok(m.parameters.markHeight <= 0.325 && m.parameters.markDepth > 0);
    for (const c of [...m.components, ...m.coupons]) assert.ok(validateMesh(c.positions, c.indices) > 0);
    assert.ok(d.pocketRadius + p.cartridgeBodyWall <= d.bodyRadius * d.cos);
  }
});
