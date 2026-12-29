/** Language-neutral errors can cross the worker boundary with their values. */
export class ModelError extends Error {
  /** @param {string} code @param {Record<string, unknown>} [params] */
  constructor(code, params = {}) {
    super(code);
    this.name = 'ModelError';
    this.code = code;
    this.params = params;
    /** @type {string[]} */
    this.fields = [];
  }
}
export class ParameterError extends ModelError {
  /** @param {string} code @param {readonly string[]} [fields] @param {Record<string, unknown>} [params] */
  constructor(code, fields = [], params = {}) {
    super(code, params);
    this.name = 'ParameterError';
    this.fields = [...new Set(fields)];
  }
}

// Internal invariant: the caller has already selected this component.
// Missing computed geometry must not silently turn into zero or NaN.
/** @template T @param {T | undefined | null} value @returns {T} */
export function required(value) {
  if (value == null) throw new Error('Missing component dimension');
  return value;
}
