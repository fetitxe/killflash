/** @import { Work } from '../domain/resolution/types.js' */
/** @import { RecordData } from './records.js' */
import { baseParameters } from '../domain/defaults.js';
import { FILE_GROUPS } from '../domain/bindings.js';
import { ParameterError, required } from '../domain/resolution/validation.js';
import { designFor, upgradeAxes } from '../domain/resolution/selection.js';
import { copyKeys, record } from './records.js';
import { migrateLegacy, validateLegacy } from './legacy.js';

export const DESIGNS = Object.freeze(/** @type {const} */ ({
  insert: { mode: 'insert', construction: 'integral' }, outer: { mode: 'outer', construction: 'integral' },
  sleeve: { mode: 'sleeve', construction: 'integral' }, slotted: { mode: 'slotted', construction: 'integral' },
  captured: { mode: 'outer', construction: 'visor' }, plug: { mode: 'outer', construction: 'retainer' },
}));

/** @param {string} design @returns {Work} */
export function defaultsForDesign(design) {
  const type = DESIGNS[/** @type {keyof DESIGNS} */ (design)];
  if (!Object.hasOwn(DESIGNS, design)) throw new Error('Unknown design');
  return /** @type {Work} */ ({ ...baseParameters(type), schemaVersion: 4, design });
}

/** @param {RecordData} raw */
export function readV4(raw) {
  if (typeof raw.design !== 'string' || !Object.hasOwn(DESIGNS, raw.design))
    throw new ParameterError('error.design', ['design']);
  const p = defaultsForDesign(raw.design);
  const groups = Object.keys(FILE_GROUPS);
  const grouped = groups.some(key => Object.hasOwn(raw, key));
  // Older v4 groups used a different layout. Preserve their order and
  // restrict overlays to the properties of the selected historical design.
  /** @type {RecordData} */
  const input = grouped ? {} : raw;
  if (grouped) {
    for (const key of groups) copyKeys(input, record(raw[key]), Object.keys(p), false);
    copyKeys(input, raw, ['calculation'], false);
  }
  const fixed = ['schemaVersion', 'design', 'mode', 'construction', 'mark'];
  copyKeys(p, input, Object.keys(p).filter(key => !fixed.includes(key)), false);
  if (!Object.hasOwn(input, 'frontFace')) p.frontFace = 'measured';
  if (!Object.hasOwn(input, 'calculation')) p.calculation = 'resolved';
  if (p.calculation !== 'extendedRing' && !Object.hasOwn(input, 'gridStandOff')) p.gridStandOff = 0;
  return p;
}

/** @param {RecordData} raw */
export function upgradeHistorical(raw) {
  if (raw.schemaVersion === 4) return { config: upgradeAxes(readV4(raw)), migrated: true, notice: { key: 'migration.fromV4' } };
  const migration = migrateLegacy(raw);
  const old = /** @type {Work & {lensDistance:number}} */ (migration.config);
  const design = designFor(old);
  /** @type {Work} */
  const p = { ...defaultsForDesign(design), ...old, schemaVersion: 4, design, calculation: 'legacy',
    openingMode: old.opticalDiameter === 0 ? 'auto' : 'custom', chamferMode: 'custom',
    slotSizing: 'custom', clampSizing: 'custom', shoulderSizing: 'custom', cartSizing: 'fixed',
    frontFace: 'measured', visorRimOuter: old.diameter, gridStandOff: 0 };
  const reference = old.construction === 'visor' ? -old.cartridgeAxialPlay / 2 : old.construction === 'retainer' ? -old.cartridgeSeat : old.stop !== 'none' ? -old.stopPosition : 0;
  p.lensRecess = old.lensKnown ? old.lensDistance + reference : null;
  if (old.construction !== 'integral') {
    try { p.cartDiameter = 2 * required(validateLegacy(old).cartridgeRadius); }
    catch { if (old.opticalDiameter > 0) p.cartDiameter = 2 * (old.opticalDiameter / (2 * Math.cos(Math.PI / old.segments)) + old.cartridgeRim) / Math.cos(Math.PI / old.segments); }
  }
  return { config: upgradeAxes(p), migrated: true, notice: migration.notice };
}
