import test from 'node:test';
import assert from 'node:assert/strict';
import { AXES, matrixDefaults, resolveMatrix } from '../src/matrix.js';
import { validateConfig } from '../src/io/config.js';
import { FIELDS } from '../src/controls.js';
import { observeLimits, fieldLimits } from '../src/domain/resolution/limits.js';
import { describeConflict, hintText, numberText, classifyNotes } from '../src/diagnostics.js';

function assess(axes, change = {}) {
  const p = { ...matrixDefaults({ position: 'external', ...axes }), ...change };
  const draft = observeLimits(ctx => validateConfig(p, ctx));
  return { ...draft, p };
}

test('stop thickness can equal P, but P must leave usable length', () => {
  const axes = { stop: 'shoulder' };
  const good = assess(axes, { stopThickness: 2 });
  assert.ok(good.result);
  assert.match(hintText(good.limits, 'stopThickness'), /≤ 2 mm/);
  const a = assess(axes, { stopThickness: 2.4 });
  assert.equal(a.conflict.field, 'stopThickness');
  assert.match(describeConflict(a.error, a.conflict, a.p, FIELDS).message, /Exceso de 0,4 mm/);
  assert.match(describeConflict(a.error, a.conflict, a.p, FIELDS, 'en').message, /0\.4 mm/);
  const b = assess(axes, { stopPosition: 14 });
  assert.equal(b.conflict.op, '<');
  assert.equal(b.conflict.field, 'stopPosition');
  assert.match(describeConflict(b.error, b.conflict, b.p, FIELDS).message, /0 mm de encaje/);
  assert.deepEqual(observeLimits(ctx => validateConfig(good.p, ctx)).result.p, validateConfig(good.p).p);
});

test('each family reports the failed dimension in its own units', () => {
  for (const [axes, input, field, op, expected] of [
    [{ retention: 'slotted' }, { slotSizing: 'custom', slotLength: 10.1, bridge: 4 }, 'slotLength', '≤', 10],
    [{ retention: 'sleeve' }, { ribCount: 2, ribWidth: 10 }, 'ribWidth', '<', 6.3],
    [{ retention: 'rings', oRingCount: 'one' }, { oRingPosition: 0.41 }, 'oRingPosition', '>', 0.990395],
    [{ retention: 'threaded' }, { threadAngle: 180 }, 'threadAngle', '<', 180],
    [{ retention: 'threaded' }, { threadPitch: 0.75, threadDepth: 0.6 }, 'threadDepth', '<', 0.476314],
    [{ construction: 'visor' }, { cartridgeClearance: 4 }, 'cartridgeOverlap', '≤', 0],
    [{ construction: 'retainer' }, { retainerChamfer: 100 }, 'retainerChamfer', '<', 3],
    [{ position: 'internal', shape: 'cone' }, { diameterEnd: 42 }, 'diameterEnd', '≤', 40],
  ]) {
    const { error, conflict, p } = assess(axes, input);
    assert.equal(conflict?.field, field, error?.code);
    assert.equal(conflict.op, op);
    assert.ok(Math.abs(conflict.bound - expected) < 1e-6);
    for (const language of ['es', 'en']) {
      const diag = describeConflict(error, conflict, p, FIELDS, language);
      assert.match(diag.current, field === 'threadAngle' ? /°/ : /mm/);
      assert.ok(diag.difference && diag.name);
      assert.doesNotMatch(diag.message, /undefined|NaN|Infinity|\{\w+\}/);
    }
  }
});

test('no invented lens measurement, no rounding a nonzero gap to zero, no fake integer threshold', () => {
  const { limits } = assess({});
  assert.equal(fieldLimits(limits, 'lensRecess')[0].actual, null);
  assert.notEqual(numberText(1e-8), '0');
  assert.equal(numberText(-0), '0');
  const { error, conflict, p } = assess({ retention: 'sleeve' }, { ribCount: 1.5 });
  assert.equal(conflict, undefined);
  assert.match(describeConflict(error, conflict, p, FIELDS).message, /1,5.*entero/);
});

test('zero clearance and intentional interference are warnings, not blocking errors', () => {
  const { result } = assess({}, { clearance: 0 });
  assert.ok(result);
  const model = { parameters: result.p, notes: [{ key: 'note.nominal' }] };
  assert.equal(classifyNotes(model).warning.length, 1);
  assert.equal(classifyNotes(model).info.length, 1);
  const sleeve = assess({ retention: 'sleeve' }, { interference: true, ribCount: 2, ribHeight: 0.3 });
  assert.ok(sleeve.result);
  assert.equal(classifyNotes({ parameters: sleeve.result.p, notes: [], dimensions: { ribs: sleeve.result.ribs.dimensions } }).warning.length, 1);
});

test('90 presets keep their accepted dimensions and quantify rejected numeric edits', () => {
  const axes = Object.entries({ ...AXES, oRingCount: ['none', 'one', 'two'] })
    .reduce((rows, [key, choices]) => rows.flatMap(row => choices.map(value => ({ ...row, [key]: value }))), [{}]);
  let count = 0;
  for (const selection of axes) {
    try { resolveMatrix(selection); } catch { continue; }
    const { limits, p, result } = assess(selection);
    assert.ok(result);
    count++;
    for (const f of FIELDS) {
      if (!f.show(p) || f.options || f.checkbox || f.segmented || f.key === 'rotation') continue;
      const rules = fieldLimits(limits, f.key);
      assert.ok(rules.length, f.key);
      for (const { op, actual, bound } of rules) {
        if (actual === null) continue;
        const valid = { '>': actual > bound, '<': actual < bound, '≤': actual <= bound + 1e-8, '≥': actual >= bound - 1e-8 };
        assert.ok(valid[op], f.key);
      }
      for (const value of [0, 100]) {
        const { conflict, error } = observeLimits(ctx => validateConfig({ ...p, [f.key]: value }, ctx));
        if (error) assert.ok(conflict?.failed, f.key + ' ' + error.code);
      }
    }
  }
  assert.equal(count, 90);
});
