/** A configuration constraint can involve several editable dimensions. */
export class ParameterError extends Error {
  constructor(message, fields) {
    super(message);
    this.name = 'ParameterError';
    this.fields = [...new Set(fields)];
  }
}
