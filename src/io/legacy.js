/** @import { Work, Checks } from '../domain/resolution/types.js' */
/** @import { Mode } from '../domain/contracts.js' */
/** @import { RecordData } from './records.js' */
import { ParameterError } from '../domain/resolution/validation.js';
import { DEFAULTS, CARTRIDGE_DEFAULTS, CONFIG_DEFAULTS, modeDefaults } from '../domain/defaults.js';
import { solveBase } from '../domain/resolution/integrated.js';
import { quiet } from '../domain/resolution/limits.js';
import { record, copyKeys } from './records.js';

export const MODES = Object.freeze({ insert: 'mode.insert', outer: 'mode.outer', sleeve: 'mode.sleeve', slotted: 'mode.slotted' });

/** @param {unknown} mode */
export function defaultsForMode(mode) {
  if (typeof mode !== 'string' || !Object.hasOwn(MODES, mode)) throw new ParameterError('error.unknownMode', ['mode']);
  return modeDefaults(/** @type {Mode} */ (mode));
}

/** @param {RecordData} raw */
function readInsert(raw) {
  const config = { ...CONFIG_DEFAULTS };
  copyKeys(config, raw, Object.keys(DEFAULTS), false);
  return { config, migrated: true, notice: { key: 'migration.v1' } };
}

/** @param {unknown} input */
export function migrateLegacy(input) {
  const raw = record(input);
  const version = raw.schemaVersion;
  if (version === undefined || version === 1) return readInsert(raw);
  if (version !== 2 && version !== 3) throw new ParameterError('error.unsupportedVersion');
  const config = defaultsForMode(raw.mode);
  if (version === 3 && raw.construction === 'retainer' && Object.hasOwn(raw, 'retainerHole') &&
      !Object.hasOwn(raw, 'retainerInterference')) throw new ParameterError('error.retainerLegacy', ['construction']);
  const keys = Object.keys(CONFIG_DEFAULTS).filter(key => key !== 'mark' && key !== 'schemaVersion' &&
    !(version === 2 && Object.hasOwn(CARTRIDGE_DEFAULTS, key)));
  copyKeys(config, raw, keys, false);
  return { config, migrated: version === 2, notice: { key: 'migration.v' + version } };
}

/** @param {unknown} input @param {{sleeveRibs?: Work|null, femaleDepth?:number}} [options] @param {Checks} [ctx] @returns {import('../domain/resolution/types.js').Plan} */
export function validateLegacy(input, { sleeveRibs = null, femaleDepth = 0 } = {}, ctx = quiet) {
  const p = migrateLegacy(input).config;
  return solveBase(/** @type {Work} */ (input), /** @type {Work} */ (p), sleeveRibs, femaleDepth, ctx);
}
