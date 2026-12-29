/** @import { Axes, Calculation, Mode, Rings } from '../contracts.js' */
import { selectionDefaults, SCHEMA_VERSION } from '../defaults.js';
import { AXES, conflict, validRingSelection, modeFor } from '../options.js';
import { ParameterError } from './validation.js';

/** @param {{ mode: Mode, construction: Axes['construction'] }} p */
export const designFor = p => p.construction === 'visor' ? 'captured' : p.construction === 'retainer' ? 'plug' : p.mode;

/** @template {Axes & Pick<Rings, 'oRingCount'> & { calculation?: Calculation }} T
 * @param {T} p
 */
export function resolveMatrix(p) {
  for (const [field, values] of Object.entries(AXES)) {
    if (!values.includes(p[/** @type {keyof Axes} */ (field)])) throw new ParameterError('error.choice', [field], { field });
  }
  const reason = conflict(p);
  if (reason) throw new ParameterError(reason, ['retention', 'construction', 'shape', 'stop']);
  if (!validRingSelection(p))
    throw new ParameterError('error.matrixRings', ['retention', 'oRingCount']);
  const mode = modeFor(p);
  // These two internal identifiers keep the geometry, filenames and analytics compatible.
  return { ...p, mode, design: designFor({ mode, construction: p.construction }) };
}

/** @import { Work } from './types.js' */
/** @param {Work} p */
export function upgradeAxes(p) {
  const position = p.mode === 'insert' ? 'internal' : 'external';
  const retention = (p.mode === 'sleeve' || p.mode === 'slotted') ? p.mode : p.oRingCount === 'none' ? 'direct' : 'rings';
  return resolveMatrix({ ...p, schemaVersion: SCHEMA_VERSION, position, retention });
}

/** @param {Partial<Axes & Pick<Rings, 'oRingCount'>>} [selection] @returns {Work} */
export function matrixDefaults({ position = 'internal', shape = 'cylinder', construction = 'integral',
  retention = 'direct', stop = 'none', oRingCount = retention === 'rings' ? 'one' : 'none' } = {}) {
  const axes = resolveMatrix({ position, shape, construction, retention, stop, oRingCount });
  return /** @type {Work} */ (selectionDefaults(axes));
}
