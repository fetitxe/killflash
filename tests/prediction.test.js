import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { AXES, matrixDefaults, resolveMatrix } from '../src/matrix.js';
import { FIELDS } from '../src/controls.js';
import { validateConfig, serializeConfig } from '../src/io/config.js';
import { assess, planCorrections, predictField } from '../src/prediction.js';
import { describeConflict, functionalSummary, hintText } from '../src/diagnostics.js';

const wasm = await Module(); wasm.setup();
const slotted = { retention: 'slotted' };
const manual = { slotSizing: 'custom', slotLength: 10 };
const make = (axes, values) => ({ ...matrixDefaults({ position: 'external', ...axes }), ...values });
const at = (p, key, value) => ({ ...p, [key]: value });
const valid = (p, key, value) => Boolean(assess(at(p, key, value)).result);

for (const [axes, input, field, op, bound, delta] of [
  [{ stop: 'shoulder' }, { chamferMode: 'custom', chamfer: 0.4 }, 'mountLength', '≥', 2.4, 0.01],
  [{ position: 'internal', stop: 'flange' }, { stopPosition: 2, chamferMode: 'custom', chamfer: 0.4 }, 'mountLength', '≥', 2.4, 0.01],
  [slotted, manual, 'bridge', '≤', 4, 0.01],
  [slotted, { clampSizing: 'custom', clampPosition: 3 }, 'clampWidth', '≤', 8.4, 0.01],
  [slotted, { ...manual, bridge: 4 }, 'slotLength', '≤', 10, 0.01],
  [{ retention: 'sleeve' }, { ribCount: 2 }, 'ribCount', '≤', 10, 1],
  [{ retention: 'sleeve' }, { ribCount: 10 }, 'ribWidth', '<', 1.26, 0.01],
  [{ retention: 'threaded' }, { threadDepth: 0.35 }, 'clearance', '<', 0.7, 0.01],
  [{ construction: 'retainer' }, { retainerChamfer: 0.25 }, 'retainerLength', '>', 0.25, 0.01],
]) {
  test((axes.position ?? 'external') + ' ' + field + ' ' + op + ' ' + bound + ' and both neighbours', () => {
    const p = make(axes, input), draft = assess(p);
    assert.ok(draft.result, draft.error?.code);
    const rules = predictField(draft, field);
    assert.ok(rules.some(r => r.op === op && r.bound === bound), JSON.stringify(rules));
    const direction = op === '≤' || op === '<' ? 1 : -1;
    const inside = bound - direction * delta, beyond = bound + direction * delta;
    const closed = op === '≥' || op === '≤';
    assert.equal(valid(p, field, inside), true);
    assert.equal(valid(p, field, bound), closed);
    assert.equal(valid(p, field, beyond), false);
    const model = generateAssembly(wasm, at(p, field, closed ? bound : inside));
    assert.ok(model.components.length && model.coupons.length);
    assert.throws(() => generateAssembly(wasm, at(p, field, beyond)));
    const invalid = assess(at(p, field, beyond));
    const plan = planCorrections(invalid, field, FIELDS, p);
    assert.equal(plan.conflict.field, field);
    assert.equal(plan.choices[0].field, field);
    assert.ok(valid(p, field, plan.choices[0].value));
    if (closed) assert.equal(plan.choices[0].value, bound);
    else assert.notEqual(plan.choices[0].value, bound);
  });
}

test('bridge edits offer three single-field solutions, each producing a solid and its coupon', () => {
  const p = make(slotted, manual), bad = at(p, 'bridge', 5);
  const snapshot = structuredClone(bad), draft = assess(bad);
  const { choices, conflict } = planCorrections(draft, 'bridge', FIELDS, p);
  assert.deepEqual(choices.map(c => [c.field, c.value]), [['bridge', 4], ['slotLength', 9], ['mountLength', 15]]);
  assert.equal(conflict.actual, 5);
  assert.equal(conflict.bound, 4);
  for (const language of ['es', 'en']) {
    const diag = describeConflict(draft.error, conflict, bad, FIELDS, language);
    assert.equal(diag.field, 'bridge');
    assert.match(diag.difference, /1 mm/);
    assert.equal(diag.limit, '≤ 4 mm');
  }
  for (const { field, value } of choices) {
    const next = at(bad, field, value);
    const model = generateAssembly(wasm, validateConfig(next).p);
    const dimensions = functionalSummary(model);
    assert.equal(dimensions.find(i => i.id === 'continuous').value, next.bridge);
    assert.ok(dimensions.find(i => i.id === 'bandSpace').value >= next.clampWidth);
    assert.equal(model.coupons.length, 1);
  }
  assert.deepEqual(bad, snapshot);
  assert.ok(assess(bad).error);
});

test('manual band, slot length and chamfer conditions are combined for all cartridge types', () => {
  for (const construction of AXES.construction) {
    const p = make({ ...slotted, construction }, { ...manual, clampSizing: 'custom', clampPosition: 2,
      clampWidth: 4, slotWidth: 2, bridge: 3, mountLength: 14 });
    const limits = key => predictField(assess(p), key).map(r => r.bound);
    assert.deepEqual(limits('slotLength'), [7, 11]);
    assert.deepEqual(limits('clampWidth'), [0, 7]);
    assert.deepEqual(limits('bridge'), [0, 4]);
    const shifted = make({ construction }, {});
    if (construction !== 'integral') {
      const model = generateAssembly(wasm, shifted);
      const item = functionalSummary(model).find(i => i.id === 'shifted');
      assert.equal(item.value, model.dimensions.shiftedOpticalFree);
      assert.ok(item.value <= model.dimensions.opticalFree);
    }
  }
});

test('automatic groove centres, interacting limits, strict inequalities and measured dimensions', () => {
  const p = make({ retention: 'rings', oRingCount: 'two' });
  assert.equal(p.oRingPosition, null);
  const bad = assess(at(p, 'oRingPosition', 0.4));
  const plan = planCorrections(bad, 'oRingPosition', FIELDS, p);
  assert.equal(plan.conflict.op, '>');
  assert.ok(plan.conflict.bound > 0.4);
  assert.ok(plan.choices[0].value > plan.conflict.bound);
  assert.ok(generateAssembly(wasm, at(p, 'oRingPosition', plan.choices[0].value)).components.length);
  const twoErrors = assess({ ...p, diameter: 0, height: 0 });
  assert.deepEqual(planCorrections(twoErrors, 'diameter', FIELDS, p).choices, []);
  const impossible = assess({ ...p, diameter: 0 });
  assert.ok(!planCorrections(impossible, 'diameter', FIELDS, p).choices.some(c => c.field === 'diameter'));
  const plug = make({ construction: 'retainer' });
  const conflict = planCorrections(assess(at(plug, 'retainerChamfer', 3)), 'retainerChamfer', FIELDS, plug).conflict;
  assert.ok(conflict.bound < 3 && conflict.reference);
  assert.ok(valid(plug, 'retainerChamfer', conflict.bound));
});

test('a cone with an automatic groove accepts the displayed six-decimal stop reference', () => {
  const p = make({ shape: 'cone', retention: 'rings', stop: 'shoulder', oRingCount: 'one' });
  const upper = predictField(assess(p), 'stopPosition').find(r => r.op === '≤');
  assert.ok(upper.reference);
  assert.ok(valid(p, 'stopPosition', Number(upper.bound.toFixed(6))));
  assert.equal(valid(p, 'stopPosition', 12.419194), false);
});

test('all 90 layouts offer live numeric guidance and revalidate every inclusive endpoint and proposed edit', () => {
  const combinations = Object.entries({ ...AXES, oRingCount: ['none', 'one', 'two'] })
    .reduce((rows, [key, choices]) => rows.flatMap(row => choices.map(value => ({ ...row, [key]: value }))), [{}]);
  let count = 0;
  for (const axes of combinations) {
    try { resolveMatrix(axes); } catch { continue; }
    count++;
    const p = matrixDefaults(axes), draft = assess(p);
    const original = serializeConfig(draft.result.p);
    for (const f of FIELDS) {
      if (!f.show(p) || !f.step || f.key === 'rotation') continue;
      const key = f.key, rules = predictField(draft, key);
      assert.ok(rules.length, JSON.stringify({ axes, key }));
      for (const lang of ['es', 'en']) assert.doesNotMatch(hintText(rules, key, lang), /undefined|NaN|Infinity/);
      for (const r of rules) {
        if (r.op === '≤' || r.op === '≥') {
          assert.ok(valid(p, key, r.bound), JSON.stringify({ axes, key, r }));
          if (Math.abs(r.bound) >= 1e-6)
            assert.ok(valid(p, key, Number(r.bound.toFixed(6))), JSON.stringify({ axes, key, r }));
        }
      }
      for (const value of [0, 100]) {
        const input = at(p, key, value), broken = assess(input);
        if (!broken.error) continue;
        const plan = planCorrections(broken, key, FIELDS, p);
        for (const c of plan.choices) {
          assert.ok(FIELDS.find(item => item.key === c.field)?.show(input));
          assert.ok(valid(input, c.field, c.value));
          assert.notEqual(c.value, input[c.field]);
          assert.ok(!['diameter', 'diameterEnd', 'visorRimOpening', 'visorRimOuter', 'lensRecess', 'interference'].includes(c.field));
        }
      }
    }
    assert.deepEqual(serializeConfig(validateConfig(p).p), original);
  }
  assert.equal(count, 90);
});
