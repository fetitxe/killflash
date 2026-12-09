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
