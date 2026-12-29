import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  FIELDS, GROUPS, affectedBy, automatic, detailFields, editableField, errorSources,
  exampleSize, fieldFor, guideFields, isMeasurement, minimum, optionsFor, parseValue, ringDisabled,
} from '../src/domain/catalog.js';
import { AXES, VALUES, choiceConflict, componentIds, modeFor } from '../src/domain/options.js';
import { toEditorConfig, validateConfig, serializeConfig } from '../src/io/config.js';
import { createDrafts, matrixDefaults } from '../src/matrix.js';
import { references } from '../scripts/reference.mjs';

const cases = [...references()];
const manual = p => ({ ...p, chamferMode: 'custom', openingMode: 'custom', cartSizing: 'fixed',
  shoulderSizing: 'custom', slotSizing: 'custom', clampSizing: 'custom', frontFace: 'measured',
  sleeveLip: true, ribCount: 1, innerFit: -0.1, perimeterPolicy: 'close' });

test('the catalogue covers all five axes, typed choices, symbols and printable roles', () => {
  assert.equal(FIELDS.length, 81);
  assert.deepEqual(FIELDS.filter(f => f.options).map(f => f.key).sort(), Object.keys(VALUES).sort());
  assert.deepEqual(GROUPS[0][1].map(f => f.key), Object.keys(AXES));
  for (const f of FIELDS) {
    assert.equal(fieldFor(f.key), f);
    assert.ok(Object.isFrozen(f) && Object.isFrozen(f.paths) && Object.isFrozen(f.dependencies));
    assert.equal(Number(!!f.step) + Number(!!f.options) + Number(!!f.checkbox), 1);
    assert.equal(f.numeric, !!f.unit, f.key);
    if (f.options) assert.deepEqual(f.options.map(([v]) => v), VALUES[f.key]);
    if (f.nullable) assert.ok(f.numeric);
    assert.ok(f.paths.length > 0);
  }
  for (const { config: p } of cases) {
    assert.equal(modeFor(p), p.mode);
    assert.equal(componentIds(p).length, 1 + Number(p.retention === 'sleeve') +
      Number(p.construction !== 'integral') + Number(p.construction === 'retainer'));
    for (const f of FIELDS) if (f.show(p)) {
      assert.ok(Object.hasOwn(p, f.key), f.key);
      if (f.options) assert.ok(optionsFor(f, p).some(([v]) => v === p[f.key]), f.key);
    }
  }
});

test('applicability, controls, diagnostics and persistence read only declared inputs', () => {
  const reached = new Set(), derived = new Set();
  for (const { config } of cases) for (const p of [config, manual(config)]) {
    const read = new Set();
    const draft = new Proxy(p, { get(obj, key) { read.add(key); return obj[key]; } });
    for (const f of FIELDS) {
      read.clear();
      const shown = f.show(draft), calculated = automatic(f.key, draft);
      f.persist(draft);
      errorSources(f.key, draft);
      minimum(f, draft);
      for (const [value] of optionsFor(f, draft)) {
        if (Object.hasOwn(AXES, f.key)) choiceConflict(draft, f.key, value);
        if (f.key === 'oRingCount') ringDisabled(value, draft);
      }
      for (const key of read) {
        assert.ok(f.dependencies.includes(key), f.key + ' reads ' + key);
        assert.ok(affectedBy(key).includes(f.key));
      }
      if (shown) reached.add(f.key);
      if (calculated) {
        derived.add(f.key);
        assert.ok(!shown, f.key);
        assert.ok(fieldFor(editableField(f.key, p)).show(p), f.key);
        assert.ok(errorSources(f.key, p).some(k => fieldFor(k).show(p)), f.key);
      }
    }
    const guides = [...guideFields(p), ...Object.values(detailFields(p)).flat().map(fieldFor)];
    for (const f of guides) assert.ok(f.symbol && f.show(p), f.key);
  }
  assert.equal(reached.size, FIELDS.length);
  assert.equal(derived.size, FIELDS.filter(f => f.automatic).length);
  assert.ok(affectedBy('position').includes('cartridgeBodyWall'));
  assert.ok(affectedBy('retention').includes('sleeveThickness'));
  assert.ok(affectedBy('calculation').includes('cartridgeRim'));
});

test('every storage path matches JSON v5, including hidden fields and conditional blocks', () => {
  const inputs = cases.map(c => c.config);
  for (const file of readdirSync('examples', { recursive: true }).filter(x => x.endsWith('.json'))) {
    inputs.push(toEditorConfig(JSON.parse(readFileSync('examples/' + file))).config);
  }
  const touched = new Set();
  for (const input of inputs) {
    const { p } = validateConfig(input);
    const file = JSON.parse(JSON.stringify(serializeConfig(p)));
    const mapped = new Set();
    for (const f of FIELDS) for (const path of f.paths) {
      const [group, key] = path.split('.');
      const stored = Object.hasOwn(file[group] ?? {}, key);
      assert.equal(stored, f.persist(p), path);
      if (!stored) continue;
      touched.add(f.key);
      mapped.add(path);
      if (key === f.key) assert.equal(file[group][key], p[f.key], path);
    }
    for (const [group, values] of Object.entries(file)) {
      if (group === 'derived' || typeof values !== 'object') continue;
      for (const name of Object.keys(values)) assert.ok(mapped.has(group + '.' + name), group + '.' + name);
    }
  }
  assert.equal(touched.size, FIELDS.length);
  const hidden = fieldFor('cartDiameter'), p = matrixDefaults();
  assert.ok(!hidden.show(p) && hidden.persist(p));
  assert.ok(!fieldFor('oRingCount').persist(p));
});

test('empty controls, signed adjustments and measured values keep their semantics', () => {
  const p = matrixDefaults();
  for (const f of FIELDS.filter(f => f.numeric)) {
    assert.equal(parseValue(f, '', false), f.nullable ? null : NaN);
    assert.ok(Number.isNaN(parseValue(f, '', true)));
    assert.equal(parseValue(f, '0', false), 0);
  }
  assert.equal(parseValue(fieldFor('segments'), '384', false), 384);
  assert.equal(parseValue(fieldFor('oRingCount'), 'two', false), 'two');
  assert.equal(minimum(fieldFor('innerFit'), p), null);
  assert.equal(minimum(fieldFor('lensRecess'), p), 0);
  assert.equal(minimum(fieldFor('lensRecess'), { ...p, calculation: 'legacy' }), null);
  assert.deepEqual(FIELDS.filter(f => isMeasurement(f.key)).map(f => f.key),
    ['diameter', 'diameterEnd', 'visorRimOuter', 'visorRimOpening', 'lensRecess']);
});

test('an explicit size equal to the example survives changing the stop and restoring the bank', () => {
  for (const retention of ['slotted', 'sleeve']) {
    const bank = createDrafts(), p = matrixDefaults({ position: 'external', retention });
    const key = exampleSize(p);
    assert.ok(fieldFor(key).protectsSize);
    const untouched = bank.snapshot();
    bank.protect(p);
    const explicit = bank.snapshot();
    bank.restore(untouched);
    assert.notEqual(bank.change(p, 'stop', 'shoulder')[key], p[key]);
    bank.restore(explicit);
    const next = bank.change(p, 'stop', 'shoulder');
    assert.equal(next[key], p[key]);
    assert.notEqual(bank.reset(next)[key], p[key]);
  }
});

test('opening and ring sizing keep a single editable target in either direction', () => {
  for (const construction of ['visor', 'retainer']) {
    const p = matrixDefaults({ position: 'external', construction });
    assert.equal(editableField('opticalDiameter', p), 'openingMode');
    assert.equal(editableField('cartridgeRim', p), 'cartridgeRim');
    assert.equal(editableField('cartridgeRim', manual(p)), 'opticalDiameter');
    assert.equal(editableField('cartridgeRim', { ...manual(p), calculation: 'housing' }), 'cartridgeRim');
  }
});
