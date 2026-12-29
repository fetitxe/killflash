import { ParameterError } from '../domain/resolution/validation.js';

/** @typedef {Record<string, unknown>} RecordData */
/** @returns {never} */
export function invalid() {
  throw new ParameterError('error.invalidConfig');
}

/** @param {unknown} value @returns {RecordData} */
export function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return /** @type {RecordData} */ (value);
}

/**
 * Never spread an input group onto a draft. Read only the fields belonging
 * to this format and distinguish a missing field from an explicit null.
 * @param {object} target @param {RecordData} source @param {readonly string[]} keys
 * @param {boolean} [required]
 */
export function copyKeys(target, source, keys, required = true) {
  for (const key of keys) {
    if (Object.hasOwn(source, key)) Object.assign(target, { [key]: source[key] });
    else if (required) invalid();
  }
}
