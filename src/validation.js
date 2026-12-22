import { outside } from './limits.js';

/** Language-neutral errors can cross the worker boundary with their values. */
export class ModelError extends Error {
  constructor(code, params = {}) {
    super(code);
    this.name = 'ModelError';
    this.code = code;
    this.params = params;
    this.fields = [];
  }
}
export class ParameterError extends ModelError {
  constructor(code, fields = [], params = {}) {
    super(code, params);
    this.name = 'ParameterError';
    this.fields = [...new Set(fields)];
  }
}

// A size is not a printing recommendation. Bounds involving other dimensions
// belong in the solver, where both sides of the comparison are available.
export function dimensions(p, keys, kind = 'positive') {
  for (const field of keys.split(' ')) {
    const n = p[field];
    if (!Number.isFinite(n)) throw new ParameterError('error.numeric', [field], { field });
    if ((kind === 'positive' && outside(field, n, '>', 0)) || (kind === 'nonnegative' && outside(field, n, '≥', 0)))
      throw new ParameterError('error.' + kind, [field], { field });
    if (kind !== 'angle' && (!Number.isFinite(Math.fround(n)) || (n !== 0 && Math.fround(n) === 0)))
      throw new ParameterError('error.coordinatePrecision', [field], { field });
  }
}
