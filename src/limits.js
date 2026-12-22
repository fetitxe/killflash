// Observe one synchronous validation pass. Only the editor collects the
// comparisons. Nothing is stored on the parameters or sent to the worker.
let collect;
export function observeLimits(validate) {
  const limits = [];
  const previous = collect;
  collect = rule => limits.push(rule);
  try {
    return { result: validate(), limits };
  } catch (error) {
    return { error, limits, conflict: limits.findLast(rule => rule.failed) };
  } finally {
    collect = previous;
  }
}

// op describes the permitted side. For polygon, taper and float comparisons
// the original predicate remains authoritative, even at the last decimal.
export function outside(field, actual, op, bound, failed, quantity) {
  if (failed === undefined) {
    switch (op) {
      case '<': failed = actual >= bound; break;
      case '≤': failed = actual > bound; break;
      case '>': failed = actual <= bound; break;
      case '≥': failed = actual < bound; break;
      default: throw new Error('Unsupported dimension operator');
    }
  }
  if (collect && Number.isFinite(actual) && Number.isFinite(bound))
    collect({ field, actual, op, bound, failed, quantity });
  return failed;
}

// Other dimensions of the same relation, useful when editing its other side.
// These never decide validity.
export function guide(field, actual, op, bound) {
  if (actual === null) {
    if (collect && Number.isFinite(bound)) collect({ field, actual, op, bound, failed: false });
    return;
  }
  outside(field, actual, op, bound, false);
}

export function fieldLimits(limits, field) {
  const lower = [], upper = [];
  for (const rule of limits) {
    if (rule.field !== field || rule.quantity) continue;
    (['>', '≥'].includes(rule.op) ? lower : upper).push(rule);
  }
  const strict = rule => Number(rule.op === '>' || rule.op === '<');
  const strongest = (list, sign) => list.sort((a, b) =>
    sign * (a.bound - b.bound) || strict(b) - strict(a))[0];
  return [strongest(lower, -1), strongest(upper, 1)].filter(Boolean);
}
