import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory, shortcut } from '../src/history.js';
import { AXES, createDrafts, choiceConflict, matrixDefaults } from '../src/matrix.js';
import { FIELDS } from '../src/controls.js';
import { references } from '../scripts/reference.mjs';
import { serializeConfig, validateConfig } from '../src/io/config.js';
import { automaticMark } from '../src/domain/resolution/mark.js';

test('100 actions, one step per numeric edit, redo branch and invalid drafts', () => {
  const h = createHistory();
  let current = 0;
  for (let i = 1; i <= 105; i++) {
    h.record(current, { field: 'height' }, 'height');
    h.record(NaN, { field: 'height' }, 'height');
    h.finish();
    current = i;
  }
  for (let i = 104; i >= 5; i--) {
    current = h.move('undo', current);
    assert.equal(current, i);
  }
  assert.equal(h.undo, undefined);
  for (let i = 6; i <= 105; i++) {
    current = h.move('redo', current);
    assert.equal(current, i);
  }
  assert.equal(h.redo, undefined);
  h.record(current, { field: 'height' }, 'height');
  h.record(NaN, { field: 'height', kind: 'correction' });
  assert.ok(Number.isNaN(h.move('undo', 8)));
  h.record(NaN, { field: 'height' }, 'height');
  assert.equal(h.redo, undefined);
  assert.ok(Number.isNaN(h.move('undo', 7)));
  assert.equal(h.move('undo', NaN), 105);
});

test('native text editing, composition and other keyboard commands stay native', () => {
  const e = { key: 'z', ctrlKey: true, target: {} };
  assert.equal(shortcut(e), 'undo');
  assert.equal(shortcut({ ...e, ctrlKey: false, metaKey: true }), 'undo');
  assert.equal(shortcut({ ...e, key: 'Y' }), 'redo');
  assert.equal(shortcut({ ...e, key: 'Z', shiftKey: true }), 'redo');
  for (const extra of [{ defaultPrevented: true }, { isComposing: true }, { altKey: true }, { key: 'a' },
    { target: { isContentEditable: true } }, { target: { matches: () => true } }])
    assert.equal(shortcut({ ...e, ...extra }), undefined);
});

test('undo and redo restore the draft banks for 691 transitions from valid examples', () => {
  let total = 0;
  const encode = input => serializeConfig(validateConfig(input).p);
  for (const { config } of references()) {
    for (const [field, values] of Object.entries({ ...AXES, oRingCount: ['none','one','two'] })) {
      if (!FIELDS.find(f => f.key === field).show(config)) continue;
      for (const value of values) {
        if (value === config[field] || (field === 'oRingCount' && value === 'none' && config.retention === 'rings')
          || choiceConflict(config, field, value)) continue;
        const h = createHistory(), bank = createDrafts();
        const capture = p => ({ p, bank: bank.snapshot() });
        const before = capture(config);
        h.record(before, { field });
        const after = capture(bank.change(config, field, value));
        const start = h.move('undo', after);
        bank.restore(start.bank);
        assert.deepEqual(bank.snapshot(), before.bank);
        assert.deepEqual(encode(start.p), encode(config));
        bank.protect(config);
        bank.reset(after.p);
        const end = h.move('redo', start);
        bank.restore(end.bank);
        assert.deepEqual(bank.snapshot(), after.bank);
        assert.deepEqual(encode(end.p), encode(after.p));
        total++;
      }
    }
  }
  assert.equal(total, 691);
});

test('restoring explicit bridge sizing protects a value equal to the original example', () => {
  const bank = createDrafts(), config = matrixDefaults({ position: 'external', retention: 'slotted' });
  const unedited = bank.snapshot();
  bank.protect(config);
  const explicit = bank.snapshot();
  bank.restore(unedited);
  assert.notEqual(bank.change(config, 'oRingCount', 'two').bridge, config.bridge);
  bank.restore(explicit);
  assert.equal(bank.change(config, 'oRingCount', 'two').bridge, config.bridge);
});

test('engraving scales with available wall, including below the depth target', () => {
  const depth = (wall, height) => automaticMark({ height, radius: 20, cos: 1, openingRadius: 20 - wall }).markDepth;
  assert.equal(depth(3, 8), 0.6);
  assert.equal(depth(3, 0.5), 0.2);
  for (const w of [0.01, 0.1, 0.3, 0.4999, 0.5, 0.5001, 1.2, 1.4999, 1.5, 1.5001, 3]) {
    assert.ok(Math.abs(depth(w, 8) - Math.min(0.6, 0.4 * w)) < 1e-12);
    assert.ok(Math.abs(depth(w, 0.5) - Math.min(0.2, 0.4 * w)) < 1e-12);
  }
});
