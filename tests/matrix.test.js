import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'manifold-3d';
import { AXES, conflict, createDrafts, matrixDefaults, resolveMatrix } from '../src/matrix.js';
import { serializeConfig, validateConfig, toEditorConfig } from '../src/config.js';
import { generateAssembly } from '../src/assembly.js';
import { encodeSTL } from '../src/stl.js';
import { validateMesh, polygonArea } from '../src/geometry.js';
import { opticalInput, createOpticalAudit } from '../src/optics.js';
import { localizeModel, packageNotes, summaryLines } from '../src/model-text.js';
import { setLanguage } from '../src/i18n.js';
import { measurementPlanes } from '../src/measurement-guide.js';
import { sectionDimensions } from '../src/section-dimensions.js';
import { assemblyItems, pairResult } from '../src/assembly-view.js';
import { FIELDS } from '../src/controls.js';
import { dictionaries } from '../src/i18n.js';
import { classifyNotes, functionalSummary } from '../src/diagnostics.js';

const wasm = await Module(); wasm.setup();
const file = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const roundTrip = p => JSON.parse(JSON.stringify(serializeConfig(p)));
const combinations = Object.entries({ ...AXES, oRingCount: ['none', 'one', 'two'] })
  .reduce((rows, [key, choices]) => rows.flatMap(row => choices.map(value => ({ ...row, [key]: value }))), [{}]);

test('v5: accept exactly the supported assemblies, surfaces, stops and ring counts', () => {
  let valid = 0;
  for (const axes of combinations) {
    const { position, shape, construction, retention, stop, oRingCount } = axes;
    const outer = position === 'external', rings = oRingCount !== 'none';
    const plain = retention === (rings ? 'rings' : 'direct') || (!rings && retention === 'threaded');
    const integral = (stop === 'none' || stop === (outer ? 'shoulder' : 'flange')) &&
      (!rings || shape === 'cylinder' || stop !== 'none') &&
      (plain || (outer && (retention === 'slotted' || (retention === 'sleeve' && !rings))));
    const removable = stop === 'none' && (plain || (outer && ((retention === 'sleeve' && !rings) || retention === 'slotted')));
    if (!(construction === 'integral' ? integral : removable)) {
      assert.throws(() => resolveMatrix(axes), e => e.code?.startsWith('error.'), JSON.stringify(axes));
      continue;
    }
    valid++;
    const p = validateConfig(matrixDefaults(axes)).p;
    const json = roundTrip(p);
    assert.equal(json.schemaVersion, 5);
    assert.ok(!('mode' in json || 'design' in json || 'shape' in json.optic || 'stop' in json.body));
    const loaded = toEditorConfig(json).config;
    for (const [k, v] of Object.entries(axes)) assert.equal(loaded[k], v);
    assert.deepEqual(roundTrip(validateConfig(loaded).p), json);
  }
  assert.equal(valid, 90);
});

// Cross-check the analytical limits against the exact triangles sent to STL.
// Align the touching planes in Float32, as in the actual mesh.
function checkTravel(model, axes) {
  const { audit: { travel }, parameters: p, dimensions: d } = model;
  const allocated = [];
  function own(s) { allocated.push(s); return s; }
  try {
    const [body, cart, ...others] = model.components.map(piece =>
      own(new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: piece.positions, triVerts: piece.indices }))));
    const tip = d.gridStart + p.height, a = Math.PI / p.segments;
    const rotated = own(cart.rotate([0, 0, 180 / p.segments]));
    for (const [sign, plane, limit] of [[-1, d.ringStart, travel.low], [1, tip, travel.high]]) {
      const z = Math.fround(plane + limit) - Math.fround(plane);
      const r = sign * travel.radial;
      const moved = own(rotated.translate([r * Math.cos(a), r * Math.sin(a), z]));
      for (const part of [body, ...others]) {
        const hit = own(part.intersect(moved));
        assert.equal(hit.status(), 'NoError');
        assert.ok(Math.abs(hit.volume()) < 1e-6, JSON.stringify({ axes, z, r, volume: hit.volume() }));
      }
    }
  } finally { for (const s of allocated.reverse()) s.delete(); }
}

// Independent axial check using the model's original solid projections.
function checkOptics(model, axes) {
  const audit = createOpticalAudit(wasm, opticalInput(model));
  const handles = [], own = obj => { handles.push(obj); return obj; };
  const n = model.parameters.segments;
  const close = (a, b) => assert.ok(Math.abs(a - b) < 0.002, JSON.stringify({ axes, a, b }));
  try {
    let hole = own(wasm.CrossSection.circle(model.grid.radius, n));
    for (const piece of model.components) {
      const projection = own(new wasm.CrossSection(piece.plan, 'Positive'));
      hole = own(hole.subtract(projection));
    }
    if (model.reference) hole = own(hole.intersect(own(wasm.CrossSection.circle(model.reference.innerRadius, 8192))));
    const normal = audit.measure();
    close(normal.net, hole.area());
    close(normal.open, normal.angular);
    assert.equal(normal.total, model.stats.cells);
    assert.ok(normal.open > 0 && normal.open <= normal.aperture);
    const oblique = audit.measure({ angle: 9, azimuth: 37, radial: 100, axial: 100, direction: 121 });
    const fast = audit.measure({ angle: 9, azimuth: 37, radial: 100, axial: 100, direction: 121 }, true, false);
    assert.deepEqual(fast, { ...oblique, losses: [] });
    for (const r of [normal, oblique]) {
      assert.ok(r.hidden >= 0 && r.hidden <= r.total && r.hidden >= r.gridHidden);
      assert.ok(r.net >= 0 && r.net <= r.angular && r.angular <= r.open);
      close(r.net, r.visible.reduce((s, poly) => s + polygonArea(poly), 0));
      close(r.angular, r.cells.reduce((s, poly) => s + polygonArea(poly), 0));
      close(r.extra, r.losses.reduce((s, loss) => s + loss.area, 0));
      for (const { key } of r.losses) for (const lang of ['es', 'en']) assert.ok(dictionaries[lang]['opt.' + key], key);
    }
  } finally { audit.dispose(); for (const h of handles.reverse()) h.delete(); }
}

test('all supported presets produce the expected printable solids and fit samples after JSON import', () => {
  let presets = 0, files = 0, pairs = 0, press = 0, moving = 0;
  for (const axes of combinations) {
    let resolved;
    try { resolved = resolveMatrix(axes); }
    catch (error) {
      if (!error.code?.startsWith('error.')) throw error;
      continue;
    }
    const example = roundTrip(matrixDefaults(resolved));
    const model = generateAssembly(wasm, toEditorConfig(example).config);
    checkOptics(model, axes);
    const p = model.parameters, planes = measurementPlanes(p);
    const { items } = sectionDimensions(model);
    for (const lang of ['es', 'en']) {
      const fits = assemblyItems(model, items, undefined, lang);
      assert.ok(fits.length);
      const has = id => fits.some(item => item.id === id);
      assert.equal(has('threadSpan'), axes.retention === 'threaded');
      assert.equal(has('outerFit') && has('innerFit'), p.mode === 'sleeve');
      assert.equal(has('clampWidth'), p.mode === 'slotted');
      assert.equal(has('grooveWall0'), axes.oRingCount !== 'none');
      assert.equal(has('grooveWall1'), axes.oRingCount === 'two');
      assert.equal(has('plugFit'), axes.construction === 'retainer');
      assert.equal(has('engaged'), p.stop !== 'none');
      if (p.stop === 'shoulder') assert.ok(has('stopOpening') && model.audit.shoulder > 0);
      if (p.stop === 'flange' || (p.mode === 'insert' && axes.construction === 'retainer'))
        assert.ok(has('flangeWidth') && model.audit.flange > 0);
      if (model.audit.entry !== undefined) assert.ok(model.audit.entry >= -1e-8);
      if (model.audit.land !== undefined) assert.ok(model.audit.land > 0);
      if (model.audit.bandMargin !== undefined) assert.ok(model.audit.bandMargin >= 0);
      for (const i of fits) {
        assert.ok(i.detail && !/undefined|NaN|Infinity|\{/.test(i.detail), i.detail);
        assert.ok([i.value, i.at, i.from, i.to].every(Number.isFinite));
        if (i.title) assert.ok(dictionaries[lang]['inspect.' + i.title], i.title);
      }
    }
    if (p.construction !== 'integral') { checkTravel(model, axes); moving++; }
    const summary = functionalSummary(model);
    const value = id => summary.find(entry => entry.id === id)?.value;
    for (const entry of summary) {
      assert.equal(entry.value, items.find(i => i.id === entry.id).value);
      for (const lang of ['es', 'en']) assert.ok(dictionaries[lang][entry.key]);
    }
    for (const lang of ['es', 'en']) assert.ok(classifyNotes(model, lang).info.length);
    assert.ok(Math.abs(value(p.mode === 'sleeve' ? 'innerFit' : 'fitGap') -
      (p.mode === 'sleeve' ? p.innerFit : p.clearance) / 2) < 1e-8);
    if (p.construction !== 'integral') {
      assert.equal(value(p.construction === 'visor' ? 'travel' : 'cartridgeAxialPlay'), p.cartridgeAxialPlay);
      for (const key of p.construction === 'visor' ? ['rearBearing', 'frontBearing'] : ['seatBearing', 'tipBearing'])
        assert.ok(value(key) >= p.cartridgeOverlap - 1e-8, key);
    }
    if (model.dimensions.thread) assert.ok(value('threadSpan') > 0);
    if (model.dimensions.oRings) assert.equal(value('grooveWall0') ?? value('grooveWall1'), model.dimensions.oRings.wall);
    if (p.mode === 'slotted') assert.ok(value('continuous') >= p.bridge - 1e-8);
    if (p.mode === 'slotted') assert.ok(items.some(i => i.id === 'slotWidth'));
    assert.equal(new Set(items.map(i => i.id)).size, items.length);
    for (const item of items) {
      const debug = JSON.stringify({ axes, item });
      assert.ok([item.from, item.to, item.at, item.value].every(Number.isFinite), debug);
      assert.ok(Math.abs(Math.abs(item.value) - Math.abs(item.to - item.from)) < 1e-6, debug);
      if (item.field) assert.ok(FIELDS.find(f => f.key === item.field)?.show(p), debug);
      if (item.title) for (const lang of ['es', 'en']) assert.ok(dictionaries[lang]['inspect.' + item.title], debug);
    }
    const gridPiece = model.components.find(c => c.id === 'cartridge') ?? model.components[0];
    const height = items.find(i => i.id === 'height');
    assert.ok(height.from >= gridPiece.bounds.min[2] - 1e-5 && height.to <= gridPiece.bounds.max[2] + 1e-5);
    assert.equal(items.find(i => i.id === 'total').value, model.stats.totalLength);
    if (p.construction !== 'integral') {
      const gap = items.find(i => i.id === 'play');
      assert.ok(Math.abs(2 * gap.value - p.cartridgeClearance) < 1e-6);
      assert.ok(Math.abs(items.find(i => i.id === 'cartridgeAxialPlay').value -
        p.cartridgeAxialPlay / (p.construction === 'visor' ? 2 : 1)) < 1e-6);
    }
    const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, JSON.stringify({ axes, a, b }));
    assert.ok(planes.valid);
    close(planes.rear.z, model.components[0].bounds.min[2]);
    close(planes.front.z - planes.rear.z, p.mountLength);
    const shift = p.mode === 'sleeve' ? p.innerFit + 2 * p.sleeveThickness + p.outerFit
      : p.mode === 'insert' ? -p.clearance : p.clearance;
    const [first, last] = p.mode === 'insert' ? [planes.front, planes.rear] : [planes.rear, planes.front];
    close(first.diameter + shift, model.dimensions.fitEntrance);
    close(last.diameter + shift, model.dimensions.fitEnd);
    if (axes.construction === 'visor') {
      assert.ok(planes.face.valid);
      close(planes.face.z, model.reference.z);
      close(planes.face.outer, model.reference.outerRadius * 2);
      close(planes.face.inner, model.reference.innerRadius * 2);
    } else assert.equal(planes.face, null);
    const ids = ['body'];
    if (axes.construction !== 'integral') ids.push('cartridge');
    if (axes.construction === 'retainer') ids.push('retainer');
    if (axes.retention === 'sleeve') ids.push('sleeve');
    for (const group of ['components', 'coupons']) {
      const expected = ids.flatMap((id, i) => ids.slice(i + 1).map(next => [id, next]));
      assert.deepEqual(model.audit[group].map(pair => pair.ids), expected);
      for (const pair of model.audit[group]) {
        pairs++;
        const intentional = pair.ids.join('/') === 'body/retainer';
        assert.equal(pair.interference, intentional);
        assert.equal(pair.volume > 0, intentional);
        if (intentional) press++;
        for (const lang of ['es', 'en']) assert.ok(pairResult(pair, lang).length > 0);
      }
    }
    for (const pieces of [model.components, model.coupons]) {
      assert.deepEqual(pieces.map(piece => piece.id), ids, JSON.stringify(axes));
      for (const piece of pieces) {
        assert.ok(piece.volume > 0);
        const binary = encodeSTL(piece.positions, piece.indices);
        assert.equal(binary.byteLength, 84 + piece.triangles * 50);
        files++;
      }
    }
    presets++;
  }
  assert.equal(presets, 90);
  assert.equal(files, 340);
  assert.deepEqual({ pairs, press, moving }, { pairs: 220, press: 48, moving: 48 });
});

test('every selectable single change from an example produces a valid starting point', () => {
  for (const axes of combinations) {
    let p;
    try { p = matrixDefaults(axes); } catch { continue; }
    for (const [field, values] of Object.entries({ ...AXES, oRingCount: ['none', 'one', 'two'] })) {
      for (const value of values) {
        if (p[field] === value) continue;
        if (field === 'stop' && (!p.mountLength || p.construction !== 'integral')) continue;
        if (field === 'oRingCount' && p.retention !== 'slotted' && !(p.retention === 'rings' && value !== 'none')) continue;
        const candidate = { ...p, [field]: value };
        if (field === 'construction' && p.construction === 'integral') candidate.calculation = 'extendedRing';
        if (field === 'retention' && value === 'slotted') candidate.oRingCount = 'none';
        if (field !== 'position' && conflict(candidate)) continue;
        const next = createDrafts().change(p, field, value);
        assert.equal(next[field], value);
        assert.doesNotThrow(() => validateConfig(next), JSON.stringify({ axes, field, value }));
      }
    }
  }
});

test('returning to a saved shoulder reserves space for the adapter unless explicitly edited', () => {
  for (const retention of ['slotted', 'sleeve']) {
    const key = retention === 'slotted' ? 'bridge' : 'sleeveFrontGap';
    const original = matrixDefaults({ position: 'external', retention, stop: 'shoulder' });
    for (const custom of [true, false]) {
      const bank = createDrafts();
      const direct = bank.change(original, 'retention', 'direct');
      const cart = bank.change(bank.change(direct, 'stop', 'none'), 'construction', 'visor');
      const adapter = bank.change(cart, 'retention', retention);
      if (custom) bank.protect(adapter);
      const restored = bank.change(adapter, 'construction', 'integral');
      assert.equal(restored.stop, 'shoulder');
      assert.equal(restored[key], custom ? adapter[key] : original[key]);
      if (!custom) validateConfig(restored);
    }
  }
});

test('a detour via direct fit keeps auxiliary and rigid groove positions separate', () => {
  for (const construction of ['integral', 'visor', 'retainer']) {
    const bank = createDrafts();
    const rigid = { ...matrixDefaults({ position: 'external', construction, retention: 'rings' }), oRingPosition: 7 };
    const slots = { ...bank.change(rigid, 'retention', 'slotted'), oRingCount: 'one', oRingPosition: 13 };
    const direct = bank.change(slots, 'retention', 'direct');
    const restored = bank.change(direct, 'retention', 'rings');
    assert.equal(restored.oRingPosition, 7);
    assert.equal(bank.change(restored, 'retention', 'slotted').oRingPosition, 13);
    validateConfig(restored);
    validateConfig(slots);
  }
});

test('explicit and imported sizes stay fixed until reset, even when equal to an example', () => {
  for (const retention of ['sleeve', 'slotted']) {
    const p = matrixDefaults({ position: 'external', retention });
    const drafts = createDrafts(), key = retention === 'slotted' ? 'bridge' : 'sleeveFrontGap';
    drafts.protect(p);
    const next = drafts.change(p, 'stop', 'shoulder');
    assert.equal(next[key], p[key]);
    assert.ok(drafts.change(drafts.reset(p), 'stop', 'shoulder')[key] > p[key]);
    const custom = drafts.change({ ...p, [key]: 3.2 }, 'stop', 'shoulder');
    assert.equal(custom[key], 3.2);
  }
});

test('v5: malformed or incompatible files cannot silently select another assembly', () => {
  for (const change of [
    f => { delete f.mount; }, f => { delete f.grid; }, f => { delete f.optic.diameter; },
    f => { f.fit.interference = 'false'; }, f => { f.body.ribCount = 1; },
    f => { f.mount.surface = 'invalid'; }, f => { f.mount.position = 'invalid'; },
    f => { f.mount.surface = 'cone'; delete f.fit.oRingSecondID; },
    f => { f.construction.type = 'integral'; }, f => { f.retention.body = 'slotted'; },
    f => { f.retention.interface = 'threaded'; }, f => { f.support.type = 'shoulder'; },
    f => { f.retention.interface = 'direct'; }, f => { delete f.fit.oRingSection; },
    f => { delete f.fit.oRingCount; }, f => { f.fit.oRingCount = 'three'; },
  ]) {
    const input = file('examples/v5/plug.json'); change(input);
    assert.throws(() => toEditorConfig(input), e => e.code?.startsWith('error.'), String(change));
  }
  const slotted = file('examples/v5/slotted.json');
  slotted.retention.interface = 'sleeve'; delete slotted.fit.oRingCount;
  assert.throws(() => validateConfig(slotted), { code: 'error.invalidConfig' });
  const sleeve = file('examples/v5/sleeve.json'); delete sleeve.body.ribHeight;
  assert.throws(() => toEditorConfig(sleeve), { code: 'error.invalidConfig' });
});

test('v5: drafts keep bore and outside measurements separate and preserve custom cartridge settings', () => {
  const drafts = createDrafts();
  const inside = { ...matrixDefaults(), diameter: 31, height: 6 };
  const outside = drafts.change(inside, 'position', 'external');
  assert.equal(outside.diameter, 40);
  const measured = { ...outside, diameter: 44, height: 3, clearance: 0.3 };
  const cone = drafts.change(measured, 'shape', 'cone');
  assert.equal(cone.diameter, 44);
  assert.deepEqual(drafts.change({ ...cone, diameterEnd: 42 }, 'shape', 'cylinder'), measured);
  const cart = { ...drafts.change(measured, 'construction', 'visor'), cartridgeRim: 1.8, gridStandOff: 1 };
  const rings = drafts.change(cart, 'retention', 'rings');
  assert.equal(rings.diameter, 44); assert.equal(rings.clearance, 0.3);
  assert.equal(rings.height, 3); assert.equal(rings.cartridgeRim, 1.8);
  assert.equal(rings.oRingCount, 'one');
  const plug = drafts.change({ ...rings, oRingSection: 1.15 }, 'construction', 'retainer');
  assert.equal(plug.oRingSection, 1.15);
  assert.equal(plug.cartridgeRim, 1.8);
  assert.equal(plug.gridStandOff, 1);
  assert.equal(drafts.change(plug, 'construction', 'visor').gridStandOff, 1);
  assert.deepEqual(drafts.change(rings, 'position', 'internal'), inside);
  assert.deepEqual(drafts.change(inside, 'position', 'external'), rings);
  assert.equal(drafts.reset(rings).diameter, 40);
});

test('v5: the integrated grid and its axial datum survive a change of attachment', () => {
  const drafts = createDrafts();
  const p = { ...matrixDefaults({ position: 'external', stop: 'shoulder' }), rim: 1.8, lensRecess: 2,
    openingMode: 'custom', opticalDiameter: 31, stopPosition: 1.5 };
  const sleeve = drafts.change(p, 'retention', 'sleeve');
  const slotted = drafts.change({ ...sleeve, ribCount: 3 }, 'retention', 'slotted');
  assert.equal(slotted.ribCount, 0);
  assert.equal(validateConfig(slotted).p.rim, 1.8);
  assert.equal(slotted.lensRecess, 2);
  assert.equal(slotted.stopPosition, 1.5);
  assert.equal(slotted.opticalDiameter, 31);
  assert.equal(drafts.change(slotted, 'retention', 'sleeve').ribCount, 3);
});

function compareSolids(a, b) {
  for (const kind of ['components', 'coupons']) {
    assert.deepEqual(a[kind].map(c => c.id), b[kind].map(c => c.id));
    for (const [i, x] of a[kind].entries()) {
      const y = b[kind][i];
      assert.ok(validateMesh(y.positions, y.indices) > 0);
      assert.deepEqual(encodeSTL(x.positions, x.indices), encodeSTL(y.positions, y.indices));
    }
  }
}
test('v4 to v5 preserves the STL bytes for every example, including coupons', () => {
  for (const name of fs.readdirSync('examples/v4').filter(name => name.endsWith('.json'))) {
    const input = file('examples/v4/' + name);
    const result = toEditorConfig(input);
    assert.ok(result.migrated); assert.equal(result.config.schemaVersion, 5);
    compareSolids(generateAssembly(wasm, input), generateAssembly(wasm, roundTrip(result.config)));
  }
});
for (const [name, printed, hardware] of [['slotted', 1, 2], ['insert-cone', 1, 2], ['plug', 3, 2],
  ['cartridge-sleeve-visor', 3, 0], ['cartridge-sleeve-retainer', 4, 0],
  ['cartridge-slotted-visor', 2, 2], ['cartridge-slotted-retainer', 3, 3],
  ['insert-visor', 2, 0], ['insert-plug', 3, 1],
  ['insert-cone-visor', 2, 2], ['insert-cone-plug', 3, 2],
  ['outer-cone-visor', 3, 0], ['outer-cone-plug', 3, 3],
  ['thread-insert', 1, 0], ['thread-cone-visor', 2, 0], ['thread-insert-plug', 3, 0],
  ['captured', 2, 1], ['sleeve', 2, 0]]) {
  test('v5: ' + name + ' parts, hardware, ES/EN and regenerated STL', () => {
    const input = file('examples/v5/' + name + '.json');
    setLanguage('es'); const a = generateAssembly(wasm, input);
    setLanguage('en'); const b = generateAssembly(wasm, toEditorConfig(roundTrip(a.parameters)).config);
    setLanguage('es');
    compareSolids(a, b);
    assert.equal(a.components.length, printed);
    const summary = summaryLines(localizeModel(a, 'es'), 'es').join('\n');
    assert.ok(summary.includes('Para imprimir (' + printed + ')'));
    assert.equal(summary.includes('Componentes comerciales'), hardware > 0);
    if (hardware) assert.ok(summary.includes('× ' + (hardware + printed)));
    for (const lang of ['es', 'en']) for (const kind of ['conjunto', 'probeta']) {
      const notes = packageNotes(a, kind, lang);
      assert.match(notes, /JSON v5/);
      assert.doesNotMatch(notes, /NaN|undefined|summary\.|\{\w+\}/);
    }
  });
}
