import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'manifold-3d';
import { matrixDefaults } from '../src/matrix.js';
import { generateAssembly } from '../src/assembly.js';
import { toEditorConfig as migrateConfig, serializeConfig, validateConfig } from '../src/io/config.js';
import { SCHEMA_VERSION } from '../src/domain/defaults.js';
import { METRIC_PITCHES, metricProfile, metricSelection, threadSection } from '../src/thread.js';
import { sectionDimensions } from '../src/ui/section.js';

const wasm = await Module(); wasm.setup();
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b);
const dimensions = model => Object.fromEntries(sectionDimensions(model).items.map(i => [i.id, i]));
const file = path => JSON.parse(fs.readFileSync(path, 'utf8'));

test('metric choices preserve measured A, hand and clearance, and keep the exact basic profile in JSON', () => {
  for (const pitch of METRIC_PITCHES) {
    const p = { ...matrixDefaults({ retention: 'threaded' }), diameter: 42, threadHand: 'left', ...metricProfile(pitch) };
    const q = migrateConfig(serializeConfig(validateConfig(p).p)).config;
    assert.equal(q.diameter, 42);
    assert.equal(q.threadHand, 'left');
    assert.equal(q.clearance, p.clearance);
    assert.equal(metricSelection(q), String(pitch));
    close(threadSection(q).lowFlat, pitch / 4);
    close(q.threadFlat, pitch / 8);
    assert.equal(metricSelection({ ...q, threadStarts: 2 }), '');
    assert.equal(metricSelection({ ...q, shape: 'cone' }), '');
    assert.equal(metricSelection({ ...q, threadDepth: q.threadDepth + 0.001 }), '');
  }
  assert.throws(() => metricProfile(0.777));
});

test('male and female dimensions follow the phase of the generated thread at positive X', () => {
  for (const position of ['internal', 'external']) {
    const model = generateAssembly(wasm, { ...matrixDefaults({ position, retention: 'threaded' }), ...metricProfile(0.75) });
    const m = dimensions(model);
    close(m.threadPitch.value, 0.75);
    close(m.threadFlat.value, 0.75 / 8);
    close(m.threadDepth.value, model.parameters.threadDepth);
    const crest = m.threadDepth.at / 0.75 - (position === 'internal' ? 0 : 0.5);
    close(crest, Math.round(crest));
    const radius = m.threadDepth.to / (position === 'internal' ? 1 : Math.cos(Math.PI / model.parameters.segments));
    const cut = model.components[0].longitudinal.flat();
    assert.ok(cut.some(([x, y]) => Math.abs(x - radius) < 1e-5 && Math.abs(y + m.threadDepth.at) < 0.75 / 6));
  }
});

test('the lens datum, travel and stand-off follow the cartridge and its actual axial seat', () => {
  for (const construction of ['retainer', 'visor']) {
    const model = generateAssembly(wasm, { ...matrixDefaults({ position: 'external', construction }),
      gridStandOff: 0.23, lensRecess: 4.2, cartridgeAxialPlay: 0.36 });
    const m = dimensions(model);
    close(m.gridStandOff.from, model.components[1].bounds.min[2]);
    close(m.gridStandOff.to, m.height.from);
    close(m.lensRecess.value, 4.2);
    close(m.gridGap.value, model.dimensions.lens.gridGap);
    close(m.cartridgeAxialPlay.value, construction === 'visor' ? 0.18 : 0.36);
    if (construction === 'visor') close(m.travel.value, 0.36);
    else close(m.retainerLength.from, model.components[2].bounds.min[2]);
  }
});

test('rib dimensions, signed fit, minimum groove walls and clamp recess refer to the selected part', () => {
  const sleeve = generateAssembly(wasm, { ...matrixDefaults({ position: 'external', retention: 'sleeve' }),
    ribCount: 2, ribWidth: 1, ribHeight: 0.2, innerFit: -0.1, interference: true, sleeveLip: true });
  const a = dimensions(sleeve);
  close(a.ribWidth.value, 1);
  close(a.ribHeight.value, 0.2);
  close(a.innerFit.value, -0.05);
  close(a.chamfer.from, sleeve.components[1].bounds.min[2]);
  const slotted = generateAssembly(wasm, { ...matrixDefaults({ position: 'external', retention: 'slotted', oRingCount: 'two' }), clampRecess: 0.3 });
  const b = dimensions(slotted);
  close(b.slotWidth.value, slotted.parameters.slotWidth);
  assert.ok(slotted.components[0].sectorCut.length > 0);
  const cut = slotted.components[0].slotCut.flat();
  for (const y of [b.slotWidth.from, b.slotWidth.to]) {
    const edge = cut.filter(([x, v]) => x > 0 && Math.abs(y - v) < 1e-5).map(([x]) => x);
    assert.ok(Math.min(...edge) < b.slotWidth.at && Math.max(...edge) > b.slotWidth.at);
  }
  close(b.clampRecess.value, 0.3);
  close(b.grooveWall1.value, slotted.dimensions.oRings.grooves[1].wall);
});

test('all supported public inputs converge on one stable grouped JSON version', () => {
  for (const raw of [{ diameter: 40 }, { schemaVersion: 1, diameter: 42 }, { schemaVersion: 2, mode: 'outer' },
    { schemaVersion: 3, mode: 'insert' }, file('tests/fixtures/v4/plug_resolved.json'), file('examples/v5/insert-cone-visor.json')]) {
    const { config, migrated } = migrateConfig(raw);
    assert.equal(config.schemaVersion, SCHEMA_VERSION);
    assert.equal(migrated, raw.schemaVersion !== SCHEMA_VERSION);
    const saved = serializeConfig(raw);
    assert.equal(saved.schemaVersion, SCHEMA_VERSION);
    assert.deepEqual(saved, serializeConfig(validateConfig(config).p));
    assert.deepEqual(saved, serializeConfig(JSON.parse(JSON.stringify(saved))));
    assert.ok(saved.mount && saved.grid && saved.body && !saved.design);
    assert.throws(() => migrateConfig({ ...saved, schemaVersion: undefined }));
    assert.throws(() => migrateConfig({ ...saved, schemaVersion: SCHEMA_VERSION + 1 }));
    assert.throws(() => migrateConfig({ ...saved, mode: 'outer' }));
  }
});
