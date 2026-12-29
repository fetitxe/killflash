import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AXES, matrixDefaults, resolveMatrix } from '../src/matrix.js';
import { validateConfig, toEditorConfig } from '../src/io/config.js';
import { FIELDS, groupsFor } from '../src/controls.js';
import { fieldPresentation, groupLabel, groupSummary } from '../src/field-text.js';

const axes = Object.entries({ ...AXES, oRingCount: ['none', 'one', 'two'] })
  .reduce((a, [k, values]) => a.flatMap(row => values.map(v => ({ ...row, [k]: v }))), [{}]);
const visible = p => groupsFor(p).map(([name, fields, advanced]) =>
  [name, fields.filter(f => f.show(p)), advanced]).filter(([, fields]) => fields.length);
const fieldNames = (p, section) => visible(p).find(([name]) => name === section)?.[1].map(f => f.key) ?? [];

test('all 90 layouts preserve every field exactly once, including optional and manual controls', () => {
  const keys = FIELDS.map(f => f.key).sort();
  assert.equal(new Set(keys).size, 81);
  const reached = new Set();
  let count = 0;
  for (const row of axes) {
    try { resolveMatrix(row); } catch (e) { if (!e.code) throw e; continue; }
    count++;
    const p = matrixDefaults(row);
    const custom = { ...p, openingMode: 'custom', cartSizing: 'fixed', frontFace: 'measured',
      chamferMode: 'custom', shoulderSizing: 'custom', slotSizing: 'custom', clampSizing: 'custom',
      perimeterPolicy: 'close', ...(p.mode === 'sleeve' ? { ribCount: 1, sleeveLip: true, interference: true } : {}) };
    for (const draft of [p, custom]) {
      const arranged = groupsFor(draft).flatMap(([, fields]) => fields.map(f => f.key)).sort();
      assert.deepEqual(arranged, keys);
      const basic = visible(draft).filter(([, , advanced]) => !advanced);
      assert.deepEqual(basic.map(([name]) => name), ['group.mode', 'group.diameter', 'group.hexSize']);
      assert.ok(basic.slice(1).flatMap(([, fields]) => fields).length <= 9);
      for (const [name, fields, advanced] of visible(draft)) {
        for (const f of fields) reached.add(f.key);
        for (const lang of ['es', 'en']) {
          assert.ok(groupLabel(name, draft, lang).trim());
          if (advanced) {
            const summary = groupSummary(name, draft, lang);
            assert.ok(summary.trim() && !/undefined|NaN|\{/.test(summary), name);
          }
          for (const f of fields) assert.ok(fieldPresentation(f, draft, lang).label.trim());
        }
      }
    }
  }
  assert.equal(count, 90);
  assert.deepEqual([...reached].sort(), keys);
});

test('sizing options and measurements follow the printed component and thread', () => {
  const p = matrixDefaults({ position: 'external', construction: 'retainer', retention: 'sleeve' });
  assert.deepEqual(fieldNames(p, 'group.cartridge').slice(0, 3), ['openingMode', 'cartridgeRim', 'gridStandOff']);
  assert.deepEqual(fieldNames({ ...p, openingMode: 'custom' }, 'group.cartridge').slice(0, 3),
    ['openingMode', 'opticalDiameter', 'gridStandOff']);
  assert.deepEqual(fieldNames(p, 'group.reference'), ['lensRecess']);
  assert.ok(fieldNames(p, 'group.plugMount').includes('retainerInterference'));
  assert.ok(fieldNames(p, 'group.sleeve').includes('sleeveThickness'));
  assert.ok(!fieldNames(p, 'group.fits').includes('clearance'));
  const threaded = matrixDefaults({ retention: 'threaded' });
  assert.ok(fieldNames(threaded, 'group.thread').includes('clearance'));
  assert.ok(!fieldNames(threaded, 'group.fits').includes('clearance'));
  for (const name of ['captured_housing', 'captured_resolved', 'plug_resolved']) {
    const file = new URL('./fixtures/v4/' + name + '.json', import.meta.url);
    const { config } = toEditorConfig(JSON.parse(readFileSync(file, 'utf8')));
    assert.ok(fieldNames(config, 'group.reference').includes('openingMode'));
    assert.ok(!fieldNames(config, 'group.cartridge').includes('openingMode'));
  }
});

test('only editable sample lengths can invalidate the draft after changing mount or stop', () => {
  const p = { ...matrixDefaults({ position: 'external' }), couponLength: NaN };
  const editable = draft => fieldNames(draft, 'group.perimeterPolicy').includes('couponLength');
  assert.ok(editable(p));
  assert.throws(() => validateConfig(p), e => e.fields.includes('couponLength'));
  for (const axes of [{ shape: 'cone' }, { stop: 'shoulder' }, { retention: 'slotted' }, { retention: 'threaded' },
    { retention: 'rings' }, { retention: 'sleeve', ribCount: 2 }]) {
    const draft = { ...matrixDefaults({ position: 'external', ...axes }), ...axes, couponLength: NaN };
    assert.ok(!editable(draft));
    assert.equal(validateConfig(draft).p.couponLength, draft.mountLength);
  }
  assert.ok(editable(matrixDefaults({ position: 'external', retention: 'sleeve' })));
  assert.ok(!editable(matrixDefaults({ construction: 'visor' })));
});

test('summaries follow the current input and language, even with partial or invalid data', () => {
  const p = { ...matrixDefaults(), clearance: 0.175 };
  assert.match(groupSummary('group.fits', p, 'es'), /0,175 mm/);
  assert.match(groupSummary('group.fits', p, 'en'), /0\.175 mm/);
  assert.doesNotMatch(groupSummary('group.fits', { ...p, clearance: NaN }), /NaN|0,175/);
  assert.equal(groupSummary('group.perimeterPolicy', { ...p, segments: 0 }, 'es'), 'Revisar');
  const liner = { ...matrixDefaults({ position: 'external', retention: 'sleeve' }), interference: true };
  assert.match(groupSummary('group.sleeve', liner, 'es'), /Interferencia intencionada/);
});
