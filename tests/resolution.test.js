import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { references } from '../scripts/reference.mjs';
import { adjacent, profile } from '../scripts/equivalence/resolution.mjs';
import { toEditorConfig, serializeConfig, validateConfig } from '../src/io/config.js';
import { matrixDefaults } from '../src/matrix.js';
import { assess } from '../src/prediction.js';
import { resolveDesign } from '../src/domain/resolution/resolve.js';
import { observeLimits, quiet } from '../src/domain/resolution/limits.js';
import { ParameterError } from '../src/domain/resolution/validation.js';

const plain = value => JSON.parse(JSON.stringify(value));

test('each of the 90 decoded designs resolves privately with identical profiles, diagnostics and files', () => {
  let n = 0;
  for (const { id, config } of references()) {
    const input = Object.freeze({ ...config });
    const direct = observeLimits(ctx => resolveDesign(input, ctx));
    const { result, limits } = assess(input);
    assert.ok(direct.result, id + ' ' + direct.error?.message);
    assert.notEqual(direct.result.p, input);
    assert.deepEqual(direct.limits, limits, id);
    assert.deepEqual(profile(direct.result), profile(result), id);
    assert.deepEqual(plain(direct.result), plain(result), id);
    assert.deepEqual(serializeConfig(direct.result.p), serializeConfig(result.p), id);
    assert.deepEqual(input, config, id);
    n++;
  }
  assert.equal(n, 90);
});

test('one visor housing retains four distinct historical sizing and axial conventions', () => {
  const raw = JSON.parse(readFileSync('tests/fixtures/v4/captured_housing.json'));
  // Frozen v3.6.0 values from the same input. A shared pocket or grid alone
  // is insufficient to identify the strategy.
  const expected = {
    legacy: [-0.1, 17.7, 16.393080279592027],
    resolved: [0, 17.7, 16.393080279592027],
    housing: [0, 19.1, 16.394900196608337],
    extendedRing: [0, 19.1, 17.79490019660834],
  };
  for (const [calculation, values] of Object.entries(expected)) {
    const older = { ...raw, calculation };
    const input = toEditorConfig(older).config;
    const d = resolveDesign(input);
    const file = serializeConfig(d.p);
    assert.equal(file.calculation, calculation);
    for (const plan of [d, validateConfig(older), validateConfig(file)]) {
      assert.deepEqual([plan.supportZ, plan.pocketRadius, plan.openingRadius], values, calculation);
    }
  }
  const insert = matrixDefaults();
  assert.throws(() => resolveDesign({ ...insert, calculation: 'extendedRing' }),
    e => e.code === 'error.choice' && e.fields[0] === 'calculation');
});

test('nested and unobserved solves cannot append to the caller’s limit trace', () => {
  const p = matrixDefaults({ position: 'external', retention: 'threaded' });
  const a = assess(p);
  assert.ok(a.result);
  const outer = observeLimits(ctx => {
    resolveDesign(p, ctx);
    const nested = observeLimits(other => resolveDesign({ ...p, threadPitch: 0 }, other));
    assert.ok(nested.error instanceof ParameterError);
    assert.equal(nested.conflict.field, 'threadPitch');
    assert.throws(() => resolveDesign({ ...p, threadPitch: 0 }), ParameterError);
    return resolveDesign(p, ctx);
  });
  assert.deepEqual(outer.limits, [...a.limits, ...a.limits]);
  assert.deepEqual(profile(outer.result), profile(a.result));
  assert.deepEqual(assess(p).limits, a.limits);
  assert.ok(!Object.hasOwn(outer.result.p, 'limits'));
});

test('strict and inclusive bounds remain distinct on either side of one binary64 step', () => {
  for (const bound of [-5, 0, 0.1, 39.8]) {
    const below = adjacent(bound, -1), above = adjacent(bound, 1);
    assert.ok(below < bound && above > bound);
    for (const [op, allowed] of Object.entries({
      '<': [true, false, false], '≤': [true, true, false],
      '>': [false, false, true], '≥': [false, true, true],
    })) {
      assert.deepEqual([below, bound, above].map(x => !quiet.outside('wall', x, op, bound)), allowed);
    }
  }
  const input = { ...matrixDefaults(), clearance: 0 };
  assert.ok(resolveDesign(input));
  assert.throws(() => resolveDesign({ ...input, clearance: adjacent(0, -1) }),
    e => e.code === 'error.nonnegative' && e.fields[0] === 'clearance');
});

test('the profile signs and direction of the tapered adjustment survive a change of position', () => {
  for (const position of ['internal', 'external']) {
    const p = matrixDefaults({ position, shape: 'cone' });
    const d = resolveDesign(p);
    const sign = position === 'internal' ? -1 : 1;
    assert.equal(d.fitEntrance, p.diameter + sign * p.clearance);
    assert.equal(d.fitEnd, p.diameterEnd + sign * p.clearance);
    assert.equal(d.fitAt(-p.mountLength), position === 'internal' ? d.fitEnd : d.fitEntrance);
    assert.equal(d.fitAt(0), position === 'internal' ? d.fitEntrance : d.fitEnd);
  }
});
