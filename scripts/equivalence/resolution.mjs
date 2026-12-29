import { strict as assert } from 'node:assert';

export const seed = 360040;

// Take one binary64 step, including the two sides of zero.
export function adjacent(x, direction) {
  if (!Number.isFinite(x) || ![-1, 1].includes(direction)) throw new RangeError('adjacent');
  if (x === 0) return direction * Number.MIN_VALUE;
  const bits = new DataView(new ArrayBuffer(8));
  bits.setFloat64(0, x);
  bits.setBigUint64(0, bits.getBigUint64(0) + ((x > 0) === (direction > 0) ? 1n : -1n));
  return bits.getFloat64(0);
}

// Functions disappear during JSON encoding. Sample the actual meridians,
// including both sides of the engagement and the bearing plane.
export function profile(d) {
  const { mountLength: length, stopPosition } = d.p;
  return [-length, -0.75 * length, -length / 2, -stopPosition, 0].map(z =>
    [z, d.fitAt(z), d.innerAt(z), d.outerAt(z)]);
}

export function exerciseResolution(inputs, fields, assess, digest, problem) {
  let state = seed;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const byKey = new Map(fields.map(f => [f.key, f]));
  const cases = {}, statsByField = {};
  const stats = { seed, strategies: {}, limits: 0, boundary: 0, special: 0, generated: 0, accepted: 0, rejected: 0 };
  function sample(input, group) {
    stats[group]++;
    const { result, error, limits, conflict } = assess(input);
    if (error) {
      stats.rejected++;
      return digest([problem(error), limits, conflict]);
    }
    stats.accepted++;
    return digest([result, profile(result), limits]);
  }

  for (const [id, input] of inputs) {
    const { result, error, limits } = assess(input);
    if (error) throw error;
    const strategy = input.calculation;
    stats.strategies[strategy] = (stats.strategies[strategy] ?? 0) + 1;
    const trials = {};
    cases[id] = { strategy, plan: digest([result, profile(result)]), limits: digest(limits), trials };
    // These are probes of the input, not assumptions that a computed bound
    // remains fixed when the input changes. Include inactive and derived fields.
    for (const [i, { field, op, bound }] of limits.entries()) {
      const step = byKey.get(field)?.step ?? 1;
      const values = [bound, adjacent(bound, -1), adjacent(bound, 1), bound - step, bound + step, Math.fround(bound)];
      trials[i + '/' + field + '/' + op] = digest(values.map(value =>
        [value, sample({ ...input, [field]: value }, 'boundary')]));
      stats.limits++;
    }
    const editable = fields.filter(f => f.step && f.show(input));
    // Exercise every control over the matrix without repeating identical
    // missing/inactive checks for every assembly.
    for (const f of fields) {
      const name = f.key + (f.show(input) ? '/active' : '/inactive');
      if (Object.hasOwn(statsByField, name)) continue;
      statsByField[name] = id;
      const missing = { ...input };
      delete missing[f.key];
      trials[name] = digest([missing, ...[null, 0, NaN, Infinity, -Infinity, 1e-48].map(value =>
        ({ ...input, [f.key]: value }))].map(p => sample(p, 'special')));
    }
    for (let i = 0; i < 12; i++) {
      const p = { ...input };
      const edits = [];
      for (let j = 0; j < 3; j++) {
        const f = editable[Math.floor(random() * editable.length)];
        const change = (random() * 4 - 2) * f.step;
        p[f.key] = (p[f.key] ?? 0) + change;
        edits.push([f.key, p[f.key]]);
      }
      trials['seed/' + i] = digest([edits, sample(p, 'generated')]);
    }
  }
  assert.deepEqual(Object.keys(stats.strategies).sort(), ['extendedRing', 'housing', 'legacy', 'resolved']);
  assert.ok(stats.rejected && stats.accepted);
  return { cases, stats };
}
