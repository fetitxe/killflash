/** @import { Work, Checks } from '../domain/resolution/types.js' */
/** @import { Design } from '../domain/contracts.js' */
import { DEFAULTS, SCHEMA_VERSION } from '../domain/defaults.js';
import { matrixDefaults } from '../domain/resolution/selection.js';
import { quiet } from '../domain/resolution/limits.js';
import { resolveDesign, resolveV4, finishHistorical } from '../domain/resolution/resolve.js';
import { ParameterError } from '../domain/resolution/validation.js';
import { record, invalid } from './records.js';
import { validateLegacy } from './legacy.js';
import { readV4, upgradeHistorical } from './historical.js';
import { grouped, readV5, writeV5 } from './v5.js';

/** Public input must be a file. Flat v5 working copies belong to the solver.
 * @param {unknown} input
 */
export function toEditorConfig(input) {
  const raw = record(input);
  const version = raw.schemaVersion;
  if (version === undefined && !Object.keys(DEFAULTS).some(key => Object.hasOwn(raw, key))) invalid();
  if ((version == null || (typeof version === 'number' && version < 4)) && grouped(raw)) invalid();
  const result = version === SCHEMA_VERSION
    ? { config: readV5(raw), migrated: false, notice: { key: 'migration.v5' } }
    : upgradeHistorical(raw);
  const defaults = matrixDefaults(result.config);
  for (const [key, value] of Object.entries(result.config)) {
    const seed = defaults[/** @type {keyof Work} */ (key)];
    if (value === null && (seed === null || typeof seed === 'number')) continue;
    const type = seed === null ? 'number' : typeof seed;
    // Keep an incomplete draft editable. The solver handles active dimensions.
    if (type !== 'undefined' && (typeof value !== type || (typeof value === 'number' && Math.abs(value) === Infinity)))
      throw new ParameterError('error.invalidConfig', [key]);
  }
  return result;
}

/** @param {unknown} input @param {Checks} [ctx] */
export function validateConfig(input, ctx = quiet) {
  const raw = record(input);
  if (raw.schemaVersion === SCHEMA_VERSION) {
    const design = grouped(raw) ? readV5(raw) : raw;
    return resolveDesign(/** @type {Design} */ (design), ctx);
  }
  if (raw.schemaVersion === 4) return resolveV4(readV4(raw), ctx);
  return finishHistorical(validateLegacy(raw, {}, ctx), ctx);
}

/** @param {unknown} input */
export function serializeConfig(input) {
  const raw = record(input);
  const p = raw.schemaVersion === SCHEMA_VERSION && !raw.mount
    ? /** @type {Work} */ (raw) : validateConfig(toEditorConfig(raw).config).p;
  return writeV5(p);
}
