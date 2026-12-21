import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import fs from 'node:fs';
import { DEFAULTS, generateMesh, createSection, minimumWidth, polygonArea, validateMesh } from '../src/geometry.js';
import { defaultsForMode, defaultsForDesign, serializeConfig, validateConfig, migrateConfig } from '../src/config.js';
import { localizeModel, packageNotes, summaryLines } from '../src/model-text.js';
import { generateAssembly } from '../src/assembly.js';
import { encodeSTL } from '../src/stl.js';
import { encodeZIP } from '../src/zip.js';
import { MANADA_OUTLINE, MANADA_ASPECT } from '../src/branding.js';
import { FIELDS } from '../src/controls.js';
const wasm = await Module(); wasm.setup();
const config = (mode, changes = {}) => ({ ...defaultsForMode(mode), ...changes });
const near = (actual, expected, tolerance = 3e-4) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
function allValid(model) {
  for (const c of [...model.components, ...model.coupons]) {
    assert.ok(validateMesh(c.positions, c.indices) > 0);
    assert.ok(c.plan.length && c.longitudinal.length);
    const data = new DataView(encodeSTL(c.positions, c.indices));
    assert.equal(data.getUint32(80, true), c.indices.length / 3);
    assert.equal(data.byteLength, 84 + 50 * c.triangles);
    for (let t = 0; t < c.triangles; t++) for (let k = 0; k < 9; k++) {
      assert.equal(data.getFloat32(84 + 50 * t + 12 + 4 * k, true), c.positions[c.indices[3 * t + Math.floor(k / 3)] * 3 + k % 3]);
    }
  }
}
/** Independent ray through the final float32 triangles, not parameter metadata. */
function rayX(piece, z, y = 0, angle = 0) {
  const hits = [];
  for (let t = 0; t < piece.indices.length; t += 3) {
    const v = [0, 1, 2].map(k => {
      const [x, y, z] = piece.positions.subarray(piece.indices[t + k] * 3, piece.indices[t + k] * 3 + 3);
      return [x * Math.cos(angle) + y * Math.sin(angle), -x * Math.sin(angle) + y * Math.cos(angle), z];
    });
    const a = v[1].map((n, k) => n - v[0][k]), b = v[2].map((n, k) => n - v[0][k]);
    const det = a[1] * b[2] - b[1] * a[2]; if (Math.abs(det) < 1e-10) continue;
    const u = ((y - v[0][1]) * b[2] - b[1] * (z - v[0][2])) / det;
    const w = (a[1] * (z - v[0][2]) - (y - v[0][1]) * a[2]) / det;
    if (u >= -1e-7 && w >= -1e-7 && u + w <= 1 + 1e-7) hits.push(v[0][0] + u * a[0] + w * b[0]);
  }
  return hits.filter(x => x > 0).sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 1e-4);
}

test('Manada engraving uses the exact approved SVG contour', () => {
  const svg = fs.readFileSync(new URL('../public/brand/manada.svg', import.meta.url), 'utf8');
  const points = [...svg.matchAll(/(?:M|L)\s*([\d.]+),([\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
  assert.deepEqual(MANADA_OUTLINE, points);
});

test('Manada is always engraved in the final body, including configurations that request mark:false', () => {
  for (const mode of ['insert', 'outer', 'sleeve', 'slotted']) for (const shape of ['cylinder', 'cone']) {
    const p = config(mode, shape === 'cone' ? { shape, diameterEnd: 38, mountLength: 14, opticalDiameter: 30 } : {});
    const original = generateAssembly(wasm, p);
    const marked = generateAssembly(wasm, { ...p, mark: false });
    allValid(marked);
    const before = original.components[0], after = marked.components[0];
    assert.equal(marked.parameters.mark, true);
    assert.deepEqual(after.positions, before.positions);
    assert.deepEqual(after.indices, before.indices);
    near(marked.stats.diameter, original.stats.diameter);
    near(marked.stats.totalLength, original.stats.totalLength);
    near(marked.dimensions.opticalFree, original.dimensions.opticalFree);
    assert.equal(marked.stats.cells, original.stats.cells);
    // Independent intersections with final triangles at the bottom of the muzzle.
    const q = marked.parameters;
    const z = p.height / 2 - q.markHeight / 4;
    const radius = validateConfig(p).outerAt(0);
    near(rayX(after, z, 0, -Math.PI / 2).at(-1), radius - q.markDepth);
    near(rayX(after, z, 0, Math.PI / 2).at(-1), radius);
    near(rayX(after, 0.25, 0, -Math.PI / 2).at(-1), rayX(before, 0.25, 0, -Math.PI / 2).at(-1));
    if (p.mountLength) assert.deepEqual(rayX(after, -1.3, 0, -Math.PI / 2), rayX(before, -1.3, 0, -Math.PI / 2));
    for (let i = 0; i < original.coupons.length; i++) {
      assert.deepEqual(marked.coupons[i].positions, original.coupons[i].positions);
      assert.deepEqual(marked.coupons[i].indices, original.coupons[i].indices);
    }
    if (mode === 'sleeve') {
      assert.deepEqual(marked.components[1].positions, original.components[1].positions);
      assert.deepEqual(marked.components[1].indices, original.components[1].indices);
    }
    assert.ok(marked.notes.some(note => note.key === 'note.mark'));
  }
  assert.ok(!FIELDS.some(field => ['mark', 'markHeight', 'markDepth'].includes(field.key)));
});

test('branding is derived from geometry and ignores all imported branding settings', () => {
  const p = config('outer', { mark: true, markHeight: 5, markDepth: 0.3 });
  const loaded = migrateConfig(JSON.parse(JSON.stringify(p))).config;
  assert.equal(loaded.mark, true);
  assert.ok(!Object.hasOwn(loaded, 'markHeight')); assert.ok(!Object.hasOwn(loaded, 'markDepth'));
  assert.equal(migrateConfig({ schemaVersion: 2, mode: 'insert' }).config.mark, true);
  assert.equal(migrateConfig({ ...p, mark: false }).config.mark, true);
  assert.equal(migrateConfig({ ...p, mark: false }).notice.key, 'migration.v3');
  const baseline = generateAssembly(wasm, config('outer'));
  const tampered = generateAssembly(wasm, { ...p, mark: false, markHeight: 'invalid', markDepth: -999 });
  assert.deepEqual(tampered.components[0].positions, baseline.components[0].positions);
  assert.deepEqual(tampered.components[0].indices, baseline.components[0].indices);
  const roundTrip = generateAssembly(wasm, JSON.parse(JSON.stringify(baseline.parameters)));
  assert.deepEqual(roundTrip.components[0].positions, baseline.components[0].positions);
  assert.deepEqual(roundTrip.components[0].indices, baseline.components[0].indices);
  assert.equal(validateConfig({ ...p, mark: false }).p.mark, true);
  assert.ok(validateConfig({ ...p, height: 2, mark: false }).p.markHeight < 2);
});

test('automatic engraving scales to short grids, small diameters and thin frames without changing product dimensions', () => {
  for (const changes of [
    { height: 0.5 }, { rim: 0.3 }, { height: 0.5, rim: 0.3 },
    { diameter: 5, hexSize: 0.5, wall: 0.2, rim: 0.3, height: 0.5 },
    { diameter: 5, hexSize: 0.5, wall: 0.2, rim: 0.3, height: 20 },
  ]) {
    const input = config('insert', changes), d = validateConfig(input), m = generateAssembly(wasm, input);
    allValid(m); const p = m.parameters, radius = d.outerAt(0);
    assert.ok(p.markHeight > 0 && p.markHeight <= p.height * 0.65 + 1e-9);
    assert.ok(p.markHeight * MANADA_ASPECT <= radius * 0.5 + 1e-9);
    assert.ok(p.markDepth > 0 && p.markDepth <= (radius * d.cos - d.openingRadius) * 0.25 + 1e-9);
    near(m.stats.height, input.height); near(m.stats.diameter, input.diameter - input.clearance);
    const z = p.height / 2 - p.markHeight / 4;
    near(rayX(m.components[0], z, 0, -Math.PI / 2).at(-1), radius - p.markDepth);
  }
});

test('v1 migration retains dimensions and adds the mandatory signature explicitly', () => {
  for (const raw of [DEFAULTS, { ...DEFAULTS, schemaVersion: 1 }]) {
    const { config: p, migrated, notice } = migrateConfig(raw); assert.ok(migrated); assert.equal(p.mode, 'insert'); assert.equal(p.mountLength, 0);
    assert.equal(p.mark, true); assert.equal(notice.key, 'migration.v1');
    for (const key of Object.keys(DEFAULTS)) assert.equal(p[key], raw[key]);
    const legacy = generateMesh(wasm, DEFAULTS), model = generateAssembly(wasm, p);
    assert.ok(model.components[0].volume < legacy.stats.volume);
    near(model.stats.diameter, legacy.stats.diameter);
    assert.equal(model.stats.cells, 121); near(model.stats.totalLength, 8); allValid(model);
  }
  assert.throws(() => migrateConfig({ schemaVersion: 5, mode: 'outer' }), { code: 'error.unsupportedVersion' });
});

for (const mode of ['insert', 'outer', 'sleeve', 'slotted']) for (const shape of ['cylinder', 'cone']) {
  test(`${mode} / ${shape}: all final components and coupons are closed, connected, oriented STL solids`, () => {
    const p = config(mode, { shape, diameterEnd: 38, ...(mode === 'insert' ? { mountLength: 12, opticalDiameter: 30, frameDepth: 1, chamfer: 0.4 } : {}) });
    const m = generateAssembly(wasm, p); allValid(m);
    assert.equal(m.components.length, mode === 'sleeve' ? 2 : 1); assert.equal(m.coupons.length, m.components.length);
    assert.ok(m.components.every(c => ['body', 'sleeve'].includes(c.id)));
    near(m.stats.totalLength, p.mountLength + p.height + p.frameDepth);
  });
}

test('clearance has opposite signs and the final shell bore/exterior matches derived dimensions', () => {
  for (const mode of ['insert', 'outer']) {
    const p = config(mode, { mountLength: 12, opticalDiameter: 30, clearance: 0.6 });
    const d = validateConfig(p), m = generateAssembly(wasm, p), ray = rayX(m.components[0], -6.3);
    near(d.fitEntrance, mode === 'insert' ? 39.4 : 40.6); assert.equal(ray.length, 2);
    near(ray[0], d.innerAt(-6.3)); near(ray[1], d.outerAt(-6.3));
    if (mode === 'outer') near(2 * ray[0] * d.cos, 40.6);
    else near(2 * ray[1], 39.4);
  }
});

test('cell depth and coupling length are independent; rear bore has no grid', () => {
  const a = generateAssembly(wasm, config('outer', { height: 5, mountLength: 10 }));
  const b = generateAssembly(wasm, config('outer', { height: 11, mountLength: 10 }));
  const c = generateAssembly(wasm, config('outer', { height: 5, mountLength: 18 }));
  assert.equal(a.stats.cells, b.stats.cells); near(b.stats.totalLength - a.stats.totalLength, 6); near(c.stats.totalLength - a.stats.totalLength, 8);
  for (const m of [a, b, c]) assert.equal(rayX(m.components[0], -4.3).length, 2);
  assert.deepEqual(rayX(a.components[0], -4.3), rayX(b.components[0], -4.3));
});

test('cone surface and minimum radial wall are measured from triangles throughout the coupling', () => {
  for (const mode of ['insert', 'outer', 'sleeve']) for (const end of [36, 44]) {
    const p = config(mode, { shape: 'cone', diameterEnd: end, mountLength: 14, opticalDiameter: 28, skirt: 1.8 });
    const d = validateConfig(p), m = generateAssembly(wasm, p);
    for (const z of [-12.5, -8.2, -3.7, -0.1]) {
      const ray = rayX(m.components[0], z); assert.equal(ray.length, 2); near(ray[0], d.innerAt(z)); near(ray[1], d.outerAt(z));
      assert.ok(ray[1] * d.cos - ray[0] >= p.skirt - 1e-4);
      const coupon = rayX(m.coupons[0], z); near(coupon[0], ray[0]); near(coupon[1], ray[1]);
    }
    near(m.coupons[0].bounds.min[2], -14); near(m.coupons[0].bounds.max[2], 0);
    assert.equal(m.couponDescription.key, 'coupon.full');
  }
});

test('axial shoulder and flange have the specified position, thickness and projection', () => {
  for (const mode of ['insert', 'outer']) {
    const p = config(mode, { mountLength: 12, opticalDiameter: 30, stop: mode === 'insert' ? 'flange' : 'shoulder', stopPosition: 3, stopThickness: 1, stopOpening: 32, flangeWidth: 2 });
    const d = validateConfig(p), m = generateAssembly(wasm, p); allValid(m);
    const a = rayX(m.components[0], -2.4), b = rayX(m.components[0], -3.1), c = rayX(m.components[0], -1.9);
    if (mode === 'outer') { near(a[0] * 2 * d.cos, 32); near(b[0], d.innerAt(-3.1)); near(c[0], d.innerAt(-1.9)); }
    else { near(a[1], d.outerAt(-2.4) + 2); near(b[1], d.outerAt(-3.1)); near(c[1], d.outerAt(-1.9)); }
  }
});

test('entry chamfer is on the functional entry, leaving nominal fit beyond its length', () => {
  for (const mode of ['insert', 'outer']) {
    const p = config(mode, { mountLength: 12, opticalDiameter: 30, chamfer: 0.6 });
    const d = validateConfig(p), m = generateAssembly(wasm, p);
    const tip = rayX(m.components[0], -11.8), nominal = rayX(m.components[0], -11.2);
    near(tip[mode === 'insert' ? 1 : 0], (mode === 'insert' ? d.outerAt(-11.8) - 0.4 : d.innerAt(-11.8) + 0.4));
    near(nominal[mode === 'insert' ? 1 : 0], mode === 'insert' ? d.outerAt(-11.2) : d.innerAt(-11.2));
    const coupon = rayX(m.coupons[0], -11.8); near(coupon[0], tip[0]); near(coupon[1], tip[1]);
  }
});

test('conical supports and frontal collars form one solid without coincident shell seams', () => {
  for (const mode of ['insert', 'outer', 'sleeve', 'slotted']) for (const stopPosition of [1, 3]) {
    const p = config(mode, { shape: 'cone', diameterEnd: 38, mountLength: 14, opticalDiameter: 30,
      stop: mode === 'insert' ? 'flange' : 'shoulder', stopPosition, stopOpening: 32, frameDepth: 1,
      ...(mode === 'sleeve' ? { sleeveFrontGap: 4, sleeveLip: true } : {}) });
    const m = generateAssembly(wasm, p); allValid(m);
    const d = validateConfig(p), at = -stopPosition + 0.5;
    const ray = rayX(m.components[0], at);
    if (mode === 'insert') near(ray[1], d.outerAt(at) + p.flangeWidth);
    else near(ray[0] * 2 * d.cos, 32);
  }
});

test('integral sleeve ribs have rounded flanks, equal lands and the same STL in the fit sample', () => {
  const p = { ...defaultsForDesign('sleeve'), ribCount: 2, ribHeight: 0.25, ribWidth: 1.2,
    interference: true, couponLength: 2 };
  const m = generateAssembly(wasm, p), c = Math.cos(Math.PI / p.segments);
  allValid(m);
  assert.deepEqual(m.components.map(piece => piece.id), ['body', 'sleeve']);
  assert.deepEqual(m.coupons.map(piece => piece.id), ['body', 'sleeve']);
  assert.equal(m.coupons[0].bounds.max[2], 0);
  assert.equal(m.coupons[0].bounds.min[2], -14);
  assert.equal(m.couponDescription.key, 'coupon.ribs');
  const sleeve = m.components[1], sample = m.coupons[1];
  assert.deepEqual(encodeSTL(sleeve.positions, sleeve.indices), encodeSTL(sample.positions, sample.indices));
  near(m.dimensions.ribs.gap, 3.4);
  near(m.dimensions.ribs.fit, -0.3);
  near(m.dimensions.opticalFree, 39.7 * c);
  for (const center of [4.4, 9]) {
    for (const [offset, height] of [[-0.6, 0], [-0.3, 0.125], [0, 0.25], [0.3, 0.125], [0.6, 0]]) {
      const [inside, outside] = rayX(sleeve, center + offset - 14);
      near(2 * inside * c, 40.2 - 2 * height);
      near(2 * outside * c, 42.6);
    }
  }
  near(rayX(m.components[0], -5)[0] * 2 * c, 42.8);
  assert.ok(m.notes.some(n => n.key === 'note.interference'));
  const json = JSON.parse(JSON.stringify(serializeConfig(m.parameters)));
  for (const key of ['ribCount', 'ribHeight', 'ribWidth']) assert.equal(json.body[key], p[key]);
  const restored = generateAssembly(wasm, json);
  assert.deepEqual(restored.components[1].positions, sleeve.positions);
  for (const lang of ['es', 'en']) {
    assert.match(packageNotes(m, 'probeta', lang), /0[.,]3 mm/);
    assert.match(summaryLines(localizeModel(m, lang), lang).join(' '), /39[.,]7 mm/);
  }
});

test('tapered ribs follow the local bore, clear the lip and chamfer and stop before the shoulder', () => {
  for (const end of [38, 42]) {
    const p = { ...defaultsForDesign('sleeve'), shape: 'cone', diameterEnd: end,
      ribCount: 3, ribHeight: 0.1, ribWidth: 2, sleeveFrontGap: 3, sleeveLip: true,
      lipThickness: 0.2, stop: 'shoulder', stopPosition: 2, couponLength: NaN };
    const m = generateAssembly(wasm, p), c = Math.cos(Math.PI / p.segments);
    const sleeve = m.coupons[1];
    near(sleeve.bounds.min[2], -14.2);
    near(sleeve.bounds.max[2], -3);
    near(m.dimensions.ribs.gap, 1.2);
    for (const x of [2.4, 5.6, 8.8]) {
      const [inside, outside] = rayX(sleeve, x - 14);
      const local = 40 + (end - 40) * x / 14;
      near(2 * inside * c, local);
      near(2 * outside * c, local + 2.6);
    }
    assert.equal(m.dimensions.ribs.fit, 0);
    assert.ok(m.dimensions.opticalFree <= m.dimensions.ribs.minimum * c);
  }
});

test('rib fit, optical clearance, spacing, precision and mesh budget errors identify the controlling fields', () => {
  const p = { ...defaultsForDesign('sleeve'), ribCount: 2 };
  for (const [change, code, field] of [
    [{ ribCount: -1 }, 'ribCount', 'ribCount'], [{ ribCount: 1.5 }, 'ribCount', 'ribCount'],
    [{ ribCount: 1e7 }, 'ribBudget', 'ribCount'], [{ ribWidth: 0 }, 'positive', 'ribWidth'],
    [{ ribHeight: NaN }, 'numeric', 'ribHeight'], [{ ribWidth: 6.3 }, 'ribSpace', 'ribWidth'],
    [{ ribHeight: 21 }, 'ribBore', 'ribHeight'], [{ ribHeight: 1e-10 }, 'ribPrecision', 'ribHeight'],
    [{ ribHeight: 0.15 }, 'ribInterference', 'interference'],
    [{ openingMode: 'custom', opticalDiameter: 40.1 }, 'ribOptical', 'opticalDiameter'],
  ]) assert.throws(() => validateConfig({ ...p, ...change }), e => e.code === 'error.' + code && e.fields.includes(field));
  assert.throws(() => validateConfig({ ...defaultsForDesign('outer'), ribCount: 1 }), { code: 'error.ribCount' });
  const d = validateConfig({ ...p, ribCount: 1, ribHeight: 0.05 });
  near(d.ribs.dimensions.fit, 0.1);
  near(d.ribs.dimensions.centers[0], 6.7);
  const visible = (key, params) => FIELDS.find(f => f.key === key).show(params);
  assert.equal(visible('interference', p), false);
  assert.equal(visible('interference', { ...p, ribHeight: 0.2 }), true);
  assert.equal(visible('couponLength', p), false);
});

test('smooth sleeve JSON keeps the short sample and ignores inactive rib dimensions', () => {
  const p = { ...defaultsForDesign('sleeve'), ribHeight: NaN, ribWidth: NaN };
  const json = serializeConfig(p);
  assert.ok(!Object.hasOwn(json.body, 'ribCount'));
  const m = generateAssembly(wasm, json);
  assert.equal(m.parameters.ribCount, 0);
  near(m.coupons[1].bounds.max[2], -9);
  assert.deepEqual(m.components[1].positions, generateAssembly(wasm, p).components[1].positions);
});

test('sleeve entry relief is present at its mouth, including a positioning lip', () => {
  for (const sleeveLip of [false, true]) {
    const p = config('sleeve', { sleeveLip }), d = validateConfig(p), m = generateAssembly(wasm, p);
    const z = -p.mountLength - (sleeveLip ? p.lipThickness : 0) + 0.1;
    const ray = rayX(m.components[1], z);
    near(ray[0], d.sleeveInnerEntrance / (2 * d.cos) + p.chamfer - 0.1);
    const coupon = rayX(m.coupons[1], z); near(coupon[0], ray[0]); near(coupon[1], ray[1]);
  }
});

test('lens references do not add printable components or change exported positions', () => {
  const a = generateAssembly(wasm, config('outer'));
  const b = generateAssembly(wasm, config('outer', { lensKnown: true, lensDistance: 20 }));
  assert.deepEqual(a.components.map(c => c.id), ['body']);
  assert.deepEqual(a.components[0].positions, b.components[0].positions); assert.deepEqual(a.components[0].indices, b.components[0].indices);
});

test('sleeve dimensions, explicit interference, lip and shoulder remain coherent and independent', () => {
  const p = config('sleeve', { sleeveThickness: 1.4, innerFit: -0.2, outerFit: 0.3, interference: true, sleeveLip: true, sleeveFrontGap: 4, stop: 'shoulder', stopPosition: 2, stopOpening: 32 });
  const d = validateConfig(p), m = generateAssembly(wasm, p); allValid(m);
  near(d.sleeveInnerEntrance, 39.8); near(d.sleeveOuterEntrance, 42.6); near(d.fitEntrance, 42.9);
  const body = rayX(m.components[0], -7.3), sleeve = rayX(m.components[1], -7.3);
  near(sleeve[0] * 2 * d.cos, 39.8); near(sleeve[1] * 2 * d.cos, 42.6); near((body[0] - sleeve[1]) * 2 * d.cos, 0.3);
  near(m.components[1].bounds.min[2], -15); near(m.components[1].bounds.max[2], -4); near(m.stats.totalLength, 24);
  assert.ok(m.notes.some(note => note.key === 'note.interference'));
  assert.throws(() => validateConfig({ ...p, interference: false }), { code: 'error.interferenceRequired' });
  assert.throws(() => validateConfig({ ...p, sleeveFrontGap: 1 }), { code: 'error.shoulderSleeve' });
});

const slottedRings = changes => ({ ...defaultsForDesign('slotted'), oRingCount: 'one', ...changes });

test('slotted skirt: one ring fits the original bridge without moving slots or clamp', () => {
  const plain = generateAssembly(wasm, defaultsForDesign('slotted'));
  const m = generateAssembly(wasm, slottedRings({ couponLength: 1 }));
  allValid(m);
  const r = m.dimensions.oRings;
  assert.equal(r.count, 1);
  near(r.lower, 12); near(r.span, 14); near(r.grooves[0].x, 13);
  near(r.lands[0], .409605); near(r.lands[1], r.lands[0]);
  near(r.wall, .85269);
  for (const key of ['slotCount','slotWidth','slotLength','bridge','clampPosition','clampWidth','chamfer'])
    assert.equal(m.parameters[key], plain.parameters[key]);
  assert.equal(m.stats.cells, plain.stats.cells);
  const area = 192 * Math.tan(Math.PI / 192) * (20.85 ** 2 - 20.1 ** 2);
  for (const key of ['components', 'coupons']) {
    assert.deepEqual(m[key].map(piece => piece.id), ['body']);
    near(plain[key][0].volume - m[key][0].volume, area * r.grooves[0].width, .003);
    const piece = m[key][0];
    near(piece.bounds.min[2], -14);
    assert.equal(rayX(piece, -2.02).length, 0);
    const k = Math.cos(Math.PI / 192);
    near(rayX(piece, -1.95)[0] * k, 20.1);
    near(rayX(piece, -1)[0] * k, 20.85);
    near(rayX(piece, -.1)[0] * k, 20.1);
  }
  near(m.coupons[0].bounds.max[2], 0);
  const old = serializeConfig(plain.parameters);
  assert.ok(!Object.hasOwn(old.fit, 'oRingCount'));
  assert.equal(validateConfig(old).oRings, null);
  const off = generateAssembly(wasm, { ...m.parameters, oRingCount: 'none' });
  assert.deepEqual(off.stats, plain.stats);
  assert.deepEqual(off.coupons[0].positions, plain.coupons[0].positions);
  for (const lang of ['es','en']) {
    assert.match(summaryLines(localizeModel(m, lang), lang).join(' '), /0[.,]41 mm/);
    assert.match(packageNotes(m, 'probeta', lang), /14 mm/);
  }
});

test('slotted skirt: two rings, clamp recess, rounded slots and shoulder share one body and one full coupon', () => {
  const p = slottedRings({ slotSizing: 'custom', slotLength: 9, bridge: 2, stop: 'shoulder',
    clampRecess: .5, clampSizing: 'custom', clampPosition: 2, oRingCount: 'two' });
  const m = generateAssembly(wasm, p), r = m.dimensions.oRings;
  allValid(m);
  near(r.lower, 9); near(r.span, 12);
  near(r.grooves[0].x, 9.75); near(r.grooves[1].x, 11.25);
  assert.ok(r.lands.every(gap => gap > 0));
  const d = validateConfig(p);
  for (const piece of [m.components[0], m.coupons[0]]) {
    assert.equal(rayX(piece, -5.05, .55).length, 2);
    assert.equal(rayX(piece, -5.55, .55).length, 0);
    const [inner, outer] = rayX(piece, -10, 0, Math.PI / p.slotCount);
    near(outer, d.outerAt(-10) - .5); near(inner, d.innerAt(-10));
    for (const g of r.grooves) {
      for (const sign of [-1, 1]) {
        near(rayX(piece, g.z + sign * (g.width / 2 - .01))[0] * d.cos, 20.85);
        near(rayX(piece, g.z + sign * (g.width / 2 + .01))[0] * d.cos, 20.1);
      }
    }
    near(rayX(piece, -1.5)[0] * 2 * d.cos, m.parameters.stopOpening);
  }
});

test('slotted cone: both grooves follow local diameters, JSON preserves reference-free STLs', () => {
  const p = slottedRings({ shape: 'cone', diameterEnd: 38, bridge: 5, stop: 'shoulder',
    clampRecess: .4, oRingCount: 'two', oRingID: 38.5, oRingSecondID: 38.3,
    oRingPosition: 9.8, oRingSecondPosition: 11.2 });
  const m = generateAssembly(wasm,p), r = m.dimensions.oRings;
  allValid(m);
  near(r.grooves[0].diameter, 38.6); near(r.grooves[1].diameter, 38.4);
  const saved = serializeConfig(m.parameters);
  assert.equal(saved.fit.oRingSecondID, 38.3);
  const again = generateAssembly(wasm, JSON.parse(JSON.stringify(saved)));
  const k = Math.cos(Math.PI / p.segments);
  for (const key of ['components','coupons']) {
    assert.equal(m[key].length, 1);
    const [piece] = m[key], [copy] = again[key];
    assert.deepEqual(encodeSTL(piece.positions, piece.indices), encodeSTL(copy.positions, copy.indices));
    for (const g of r.grooves) for (const z of [g.start + .01, g.end - .01])
      near(rayX(piece, z)[0] * k, 20 - (z + 14) / 14 + .85);
  }
});

test('slotted skirt: reject contact with slot tips, shoulder, honeycomb and neighbouring grooves', () => {
  const width = validateConfig(slottedRings()).oRings.grooves[0].width;
  const exact = { slotSizing: 'custom', slotLength: 9, stop: 'shoulder' };
  for (const [changes, code, field] of [
    [{ oRingCount: 'two' }, 'slotRingBridge', 'bridge'],
    [{ slotSizing: 'custom', slotLength: 12, oRingCount: 'two' }, 'slotRingLength', 'slotLength'],
    [{ oRingPosition: 11.9 }, 'ringCentre', 'oRingPosition'],
    [{ oRingPosition: 12 + width / 2 }, 'slotRingPosition', 'oRingPosition'],
    [{ oRingPosition: 13.8 }, 'slotRingPosition', 'oRingPosition'],
    [{ stop: 'shoulder' }, 'slotRingBlocked', 'bridge'],
    [{ ...exact, oRingPosition: 11.8 }, 'slotRingPosition', 'oRingPosition'],
    [{ ...exact, oRingCount: 'two', oRingPosition: 10, oRingSecondPosition: 10.9 }, 'ringSpacing', 'oRingSecondPosition'],
    [{ shape: 'cone', diameterEnd: 38 }, 'slotRingShoulder', 'stop'],
    [{ ...exact, shape: 'cone', diameterEnd: 42 }, 'ringEntry', 'diameterEnd'],
    [{ skirt: .6 }, 'ringWall', 'skirt'],
    [{ clampSizing: 'custom', clampPosition: 9 }, 'clampZone', 'clampPosition'],
  ]) assert.throws(() => validateConfig(slottedRings(changes)),
    e => e.code === 'error.' + code && e.fields[0] === field, JSON.stringify(changes));
  const tight = validateConfig(slottedRings({ bridge: 2.37, oRingCount: 'two' }));
  assert.ok(tight.oRings.lands.every(distance => distance > 0 && distance < .01));
});

test('slots are open at the mouth, round-ended and joined by an intact root; recess respects wall', () => {
  const p = config('slotted', { clampRecess: 0.5, stop: 'shoulder', stopPosition: 2, stopOpening: 32 });
  const d = validateConfig(p), m = generateAssembly(wasm, p); allValid(m);
  assert.equal(rayX(m.components[0], -10.3).length, 0); // through radial slot at angle 0
  assert.equal(rayX(m.components[0], -3.3).length, 2); // continuous root
  // Between slots, the clamp rebate removes the selected radial depth.
  const ray = rayX(m.components[0], -10.3, 0, Math.PI / p.slotCount);
  near(ray[1], d.outerAt(-10.3) - 0.5); near(ray[0], d.innerAt(-10.3));
  assert.ok(ray[1] * d.cos - ray[0] >= p.skirt - 0.5 - 1e-4);
  assert.equal(rayX(m.components[0], -5.05, 0.55).length, 2); // outside rounded cap
  assert.equal(rayX(m.components[0], -5.55, 0.55).length, 0); // inside rounded cap
  assert.equal(rayX(m.coupons[0], -10.3).length, 0); assert.equal(rayX(m.coupons[0], -3.3).length, 2);
  assert.throws(() => validateConfig({ ...p, slotLength: p.mountLength }), { code: 'error.slotBridge' });
  assert.throws(() => validateConfig({ ...p, stopPosition: 6 }), { code: 'error.stopSlots' });
  assert.throws(() => validateConfig({ ...p, clampRecess: p.skirt }), error => error.code === 'error.clampWall' && error.fields.includes('clampRecess'));
});

test('automatic optical opening respects skirt, cone, sleeve and additional frontal frame', () => {
  for (const mode of ['insert', 'outer', 'sleeve', 'slotted']) {
    const m = generateAssembly(wasm, config(mode, { mountLength: 14, opticalDiameter: 0, frameDepth: 2 }));
    allValid(m); assert.ok(m.dimensions.opticalFree > 30);
  }
  allValid(generateAssembly(wasm, config('insert', { frameDepth: 2 })));
});

test('perimeter suppression uses minimum width, fills partial holes and preserves complete cells', () => {
  const base = createSection(DEFAULTS), filtered = createSection({ ...DEFAULTS, perimeterPolicy: 'close', residualWidth: 0.8 });
  const fullArea = 3 * DEFAULTS.hexSize ** 2 / (2 * Math.sqrt(3));
  const full = s => s.holes.filter(h => Math.abs(polygonArea(h) - fullArea) < 1e-7).length;
  assert.ok(filtered.closedResiduals > 0); assert.equal(filtered.holes.length + filtered.closedResiduals, base.holes.length);
  assert.equal(full(base), full(filtered));
  assert.ok(filtered.holes.every(h => Math.abs(polygonArea(h) - fullArea) < 1e-7 || minimumWidth(h) >= 0.8));
  near(minimumWidth([[0, 0], [10, 0], [10, 0.1], [0, 0.1]]), 0.1);
  const m = generateAssembly(wasm, config('insert', { perimeterPolicy: 'close', residualWidth: 0.8 })); allValid(m);
  assert.equal(m.stats.cells, filtered.holes.length); assert.ok(m.stats.volume > generateAssembly(wasm, config('insert')).stats.volume);
});

test('incompatible dimensions, zero walls, misplaced supports, huge counts and malformed parameters are rejected', () => {
  const cases = [
    ['outer', { mountLength: 0 }], ['outer', { opticalDiameter: 44 }], ['outer', { chamfer: 1.6 }],
    ['outer', { stop: 'shoulder', stopPosition: 0.4, stopThickness: 1 }], ['outer', { stop: 'shoulder', stopOpening: 10 }],
    ['insert', { shape: 'cone' }], ['insert', { stop: 'shoulder' }], ['outer', { stop: 'flange' }],
    ['outer', { skirt: 0 }], ['sleeve', { innerFit: -0.2 }], ['sleeve', { outerFit: -3, interference: true }],
    ['slotted', { slotCount: 2.5 }], ['slotted', { slotLength: 14 }], ['slotted', { clampPosition: 9 }],
    ['outer', { height: NaN }], ['outer', { wall: Infinity }], ['outer', { segments: 97 }],
    ['outer', { diameter: 150, opticalDiameter: 140, hexSize: 0.5, wall: 0.2 }], ['outer', { lensKnown: true, lensDistance: 0 }],
    ['outer', { lensKnown: true, lensDistance: 1.5, stop: 'shoulder', stopOpening: 32 }],
  ];
  for (const [mode, changes] of cases) assert.throws(() => generateAssembly(wasm, config(mode, changes)), `${mode}: ${JSON.stringify(changes)}`);
  assert.throws(() => generateAssembly(wasm, config('outer', { diameter: 150, opticalDiameter: 140, hexSize: 2, wall: 0.2, segments: 96 })), { code: 'error.cellsLimit' });
});

test('ZIP contains exact independent STL bytes, UTF8 names, central directory and valid CRC32', () => {
  const model = generateAssembly(wasm, config('sleeve'));
  const files = model.components.map(c => ({ name: `${c.id}.stl`, data: encodeSTL(c.positions, c.indices) }));
  files.push({ name: 'configuración.json', data: JSON.stringify(model.parameters) });
  const zip = encodeZIP(files), view = new DataView(zip); const bytes = new Uint8Array(zip), decoder = new TextDecoder();
  let at = 0;
  for (const f of files) {
    assert.equal(view.getUint32(at, true), 0x04034b50);
    const n = view.getUint16(at + 26, true), size = view.getUint32(at + 18, true);
    assert.equal(decoder.decode(bytes.subarray(at + 30, at + 30 + n)), f.name);
    const raw = bytes.slice(at + 30 + n, at + 30 + n + size);
    const expected = typeof f.data === 'string' ? new TextEncoder().encode(f.data) : new Uint8Array(f.data);
    assert.deepEqual(raw, expected);
    // CRC known vector, separately from the writer loop.
    at += 30 + n + size;
  }
  assert.equal(view.getUint32(at, true), 0x02014b50); assert.equal(view.getUint32(zip.byteLength - 22, true), 0x06054b50);
  assert.equal(view.getUint16(zip.byteLength - 12, true), files.length);
  const vector = new DataView(encodeZIP([{ name: 'test', data: '123456789' }])); assert.equal(vector.getUint32(14, true), 0xcbf43926);
});

test('legacy STL fixtures retain their bounds and technical pieces; bodies now include the mandatory engraving', () => {
  let count = 0;
  for (const mode of ['insert', 'outer', 'sleeve', 'slotted']) for (const shape of ['cylinder', 'cone']) {
    const stem = `${mode}_${shape}`, p = JSON.parse(fs.readFileSync(`examples/v2/${stem}.json`, 'utf8'));
    const model = generateAssembly(wasm, p);
    for (const [kind, pieces] of [['completo', model.components], ['probeta', model.coupons]]) for (const c of pieces) {
      const bytes = fs.readFileSync(`tests/fixtures/v2/${stem}_${kind}_${c.id}_mm.stl`);
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), triangles = view.getUint32(80, true);
      assert.equal(bytes.length, 84 + 50 * triangles);
      // Recover implicit STL indices using exact coordinate identity only; no
      // tolerance, welding distance, mesh repair or modification of exported data.
      const vertices = [], indices = [], ids = new Map();
      for (let t = 0; t < triangles; t++) for (let k = 0; k < 3; k++) {
        const xyz = [0, 1, 2].map(a => view.getFloat32(84 + 50 * t + 12 + 12 * k + 4 * a, true)), key = xyz.join(',');
        if (!ids.has(key)) { ids.set(key, vertices.length / 3); vertices.push(...xyz); }
        indices.push(ids.get(key));
      }
      const volume = validateMesh(new Float32Array(vertices), new Uint32Array(indices));
      if (kind === 'completo' && c.id === 'body') {
        const q = model.parameters;
        const removed = volume - c.volume;
        // The entire cut is inside the logo's bounding rectangle and radial
        // shell; the width limit keeps projection stretch below 1.1.
        assert.ok(removed > 0.1 && removed < q.markHeight ** 2 * MANADA_ASPECT * q.markDepth * 1.2);
      } else near(volume, c.volume, 0.002);
      for (let axis = 0; axis < 3; axis++) {
        const coordinates = vertices.filter((_, i) => i % 3 === axis);
        near(Math.min(...coordinates), c.bounds.min[axis]); near(Math.max(...coordinates), c.bounds.max[axis]);
      }
      count++;
    }
  }
  assert.equal(count, 20);
});
