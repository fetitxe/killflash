/** @import { Limit } from '../contracts.js' */
import { ParameterError } from './validation.js';

// A validation call owns its trace. Unobserved passes share only pure functions.
/** @param {Limit[]} [trace] */
function checks(trace) {
  // op describes the permitted side. For polygon, taper and float comparisons
  // the original predicate remains authoritative, even at the last decimal.
  /** @param {Limit['field']} field @param {number} actual @param {Limit['op']} op @param {number} bound @param {boolean} [failed] @param {string} [quantity] */
  function outside(field, actual, op, bound, failed, quantity) {
    if (failed === undefined) {
      switch (op) {
        case '<': failed = actual >= bound; break;
        case '≤': failed = actual > bound; break;
        case '>': failed = actual <= bound; break;
        case '≥': failed = actual < bound; break;
        default: throw new Error('Unsupported dimension operator');
      }
    }
    if (trace && Number.isFinite(actual) && Number.isFinite(bound))
      trace.push({ field, actual, op, bound, failed, quantity });
    return failed;
  }

  // Other dimensions of the same relation, useful when editing its other side.
  // These never decide validity.
  /** @param {Limit['field']} field @param {number | null} actual @param {Limit['op']} op @param {number} bound */
  function guide(field, actual, op, bound) {
    if (actual === null) {
      if (trace && Number.isFinite(bound)) trace.push({ field, actual, op, bound, failed: false });
      return;
    }
    outside(field, actual, op, bound, false);
  }

  // A size is not a printing recommendation. Bounds involving other dimensions
  // belong in the solver, where both sides of the comparison are available.
  /** @param {object} p @param {string} keys @param {string} [kind] */
  function dimensions(p, keys, kind = 'positive') {
    for (const field of /** @type {Limit['field'][]} */ (keys.split(' '))) {
      const n = /** @type {Record<string, unknown>} */ (p)[field];
      if (typeof n !== 'number' || !Number.isFinite(n)) throw new ParameterError('error.numeric', [field], { field });
      if ((kind === 'positive' && outside(field, n, '>', 0)) || (kind === 'nonnegative' && outside(field, n, '≥', 0)))
        throw new ParameterError('error.' + kind, [field], { field });
      if (kind !== 'angle' && (!Number.isFinite(Math.fround(n)) || (n !== 0 && Math.fround(n) === 0)))
        throw new ParameterError('error.coordinatePrecision', [field], { field });
    }
  }
  return Object.freeze({ outside, guide, dimensions });
}
export const quiet = checks();

/** @template T @param {(ctx: typeof quiet) => T} validate */
export function observeLimits(validate) {
  /** @type {Limit[]} */
  const limits = [];
  try {
    return { result: validate(checks(limits)), limits };
  } catch (error) {
    return { error, limits, conflict: limits.findLast(rule => rule.failed) };
  }
}

/** @param {readonly Limit[]} limits @param {string} field */
export function fieldLimits(limits, field) {
  /** @type {Limit[]} */
  const lower = [];
  /** @type {Limit[]} */
  const upper = [];
  for (const rule of limits) {
    if (rule.field !== field || rule.quantity) continue;
    (['>', '≥'].includes(rule.op) ? lower : upper).push(rule);
  }
  /** @param {Limit} rule */
  const strict = rule => Number(rule.op === '>' || rule.op === '<');
  /** @param {Limit[]} list @param {number} sign */
  const strongest = (list, sign) => list.sort((a, b) =>
    sign * (a.bound - b.bound) || strict(b) - strict(a))[0];
  return [strongest(lower, -1), strongest(upper, 1)].filter(Boolean);
}
