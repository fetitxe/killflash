import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'manifold-3d';
import { AXES, createDrafts, matrixDefaults, resolveMatrix } from '../src/matrix.js';
import { serializeConfig, validateConfig, toEditorConfig } from '../src/config.js';
import { generateAssembly } from '../src/assembly.js';
import { encodeSTL } from '../src/stl.js';
import { validateMesh } from '../src/geometry.js';
import { localizeModel, packageNotes, summaryLines } from '../src/model-text.js';
import { setLanguage } from '../src/i18n.js';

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
    const plain = retention === (rings ? 'rings' : 'direct');
    const integral = (stop === 'none' || stop === (outer ? 'shoulder' : 'flange')) &&
      (!rings || shape === 'cylinder' || stop !== 'none') &&
      (plain || (outer && (retention === 'slotted' || (retention === 'sleeve' && !rings))));
    const removable = plain && outer && shape === 'cylinder' && stop === 'none';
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
  assert.equal(valid, 40);
});

test('v5: malformed or incompatible files cannot silently select another assembly', () => {
  for (const change of [
    f => { delete f.mount; }, f => { delete f.grid; }, f => { delete f.optic.diameter; },
    f => { f.fit.interference = 'false'; }, f => { f.body.ribCount = 1; },
    f => { f.mount.surface = 'cone'; }, f => { f.mount.position = 'internal'; },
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
