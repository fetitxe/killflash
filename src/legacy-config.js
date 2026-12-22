import { outside, guide } from './limits.js';
import { dimensions, ParameterError } from './validation.js';
import { DEFAULTS, validateParameters } from './geometry.js';
import { automaticMark } from './branding.js';
import { CARTRIDGE_DEFAULTS, validateCartridge } from './cartridge-config.js';
import { solveSleeveRibs } from './sleeve-ribs.js';
import { sleeveLimits } from './mount-checks.js';
import { mountProfile } from './mount-profile.js';
import { validateSlots } from './slotted.js';

export { SLOT_ARC_SEGMENTS } from './slotted.js';
export const SCHEMA_VERSION = 3;
export const MODES = { insert: 'mode.insert', outer: 'mode.outer', sleeve: 'mode.sleeve', slotted: 'mode.slotted' };
export const CONFIG_DEFAULTS = Object.freeze({
  ...DEFAULTS, ...CARTRIDGE_DEFAULTS, schemaVersion: SCHEMA_VERSION, mode: 'insert', shape: 'cylinder', diameterEnd: 40,
  mountLength: 0, skirt: 1.6, opticalDiameter: 0, frameDepth: 0, chamfer: 0,
  stop: 'none', stopPosition: 2, stopThickness: 1, stopOpening: 32, flangeWidth: 2,
  sleeveThickness: 1.2, innerFit: 0.2, outerFit: 0.2, interference: false,
  sleeveFrontGap: 1, sleeveLip: false, lipWidth: 1.5, lipThickness: 1,
  slotCount: 6, slotWidth: 1.2, slotLength: 9, bridge: 2,
  clampPosition: 2, clampWidth: 4, clampRecess: 0,
  lensKnown: false, lensDistance: 15,
  perimeterPolicy: 'clip', residualWidth: 0.8, couponLength: 5,
  mark: true,
});

export function defaultsForMode(mode) {
  if (!Object.hasOwn(MODES, mode)) throw new ParameterError('error.unknownMode', ['mode']);
  return { ...CONFIG_DEFAULTS, mode, ...(mode === 'insert' ? {} : { mountLength: 14, opticalDiameter: 32, frameDepth: 1, chamfer: 0.4 }) };
}

/** Version 1 means the original eight parameters, always an interior insert. */
export function migrateConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ParameterError('error.invalidConfig');
  if (raw.schemaVersion !== undefined && ![1, 2, 3].includes(raw.schemaVersion)) throw new ParameterError('error.unsupportedVersion');
  if (raw.schemaVersion === undefined || raw.schemaVersion === 1) {
    const result = { ...CONFIG_DEFAULTS };
    for (const key of Object.keys(DEFAULTS)) if (Object.hasOwn(raw, key)) result[key] = raw[key];
    return { config: result, migrated: true, notice: { key: 'migration.v1' } };
  }
  const result = defaultsForMode(raw.mode);
  if (raw.schemaVersion === 3 && raw.construction === 'retainer' && Object.hasOwn(raw, 'retainerHole') && !Object.hasOwn(raw, 'retainerInterference')) throw new ParameterError('error.retainerLegacy', ['construction']);
  for (const key of Object.keys(CONFIG_DEFAULTS)) {
    if (key === 'mark' || key === 'schemaVersion' || (raw.schemaVersion === 2 && Object.hasOwn(CARTRIDGE_DEFAULTS, key))) continue;
    if (Object.hasOwn(raw, key)) result[key] = raw[key];
  }
  return { config: result, migrated: raw.schemaVersion === 2, notice: { key: raw.schemaVersion === 2 ? 'migration.v2' : 'migration.v3' } };
}

export function validateConfig(input, { sleeveRibs, femaleDepth = 0 } = {}) {
  const p = migrateConfig(input).config;
  if (!Object.hasOwn(MODES, p.mode)) throw new ParameterError('error.unknownMode', ['mode']);
  if (!['cylinder', 'cone'].includes(p.shape)) throw new ParameterError('error.invalidShape', ['shape']);
  for (const key of ['interference', 'sleeveLip', 'lensKnown']) if (typeof p[key] !== 'boolean') throw new ParameterError('error.boolean', [key], { field: key });
  if (![96, 192, 384].includes(p.segments)) throw new ParameterError('error.segments', ['segments']);
  dimensions(p, 'diameter couponLength');
  if (p.shape === 'cone') dimensions(p, 'diameterEnd');
  dimensions(p, 'mountLength opticalDiameter frameDepth chamfer clearance', 'nonnegative');
  if (p.mountLength) dimensions(p, 'skirt');
  if (!['clip', 'close'].includes(p.perimeterPolicy)) throw new ParameterError('error.perimeter', ['perimeterPolicy']);
  if (p.perimeterPolicy === 'close') dimensions(p, 'residualWidth', 'nonnegative');
  const isInsert = p.mode === 'insert', flexible = p.mode === 'sleeve';
  if (!isInsert && outside('mountLength', p.mountLength, '>', 0)) throw new ParameterError('error.exteriorLength', ['mountLength']);
  if (p.shape === 'cone' && outside('mountLength', p.mountLength, '>', 0)) throw new ParameterError('error.coneLength', ['mountLength']);
  if ((p.mountLength || p.chamfer) && outside('chamfer', p.chamfer, '<', p.mountLength)) throw new ParameterError('error.chamferLength', ['chamfer', 'mountLength']);
  if (input.chamferMode === 'custom' && p.chamfer && !isInsert) guide('mountLength', p.mountLength, '>', p.chamfer);
  if (p.lensKnown) dimensions(p, 'lensDistance');
  const { cos, fitEntrance, fitEnd, fitAt, innerAt, outerAt, sleeveInnerEntrance,
    sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd } = mountProfile(p, femaleDepth);
  const ribs = flexible && sleeveRibs ? solveSleeveRibs(p, sleeveRibs, cos, sleeveInnerEntrance, sleeveInnerEnd) : null;
  const minBore = Math.min(innerAt(-p.mountLength), innerAt(0));
  if (p.mountLength && (isInsert ? outside('skirt', p.skirt, '<', Math.min(fitEntrance, fitEnd) * cos / 2, minBore <= 0) : minBore <= 0)) throw new ParameterError('error.skirtBore', ['skirt', 'diameter', 'diameterEnd', 'clearance']);
  if (p.mountLength) guide('skirt', p.skirt, '>', p.chamfer);
  if (p.mountLength && outside('chamfer', p.chamfer, '<', p.skirt)) throw new ParameterError('error.chamferWall', ['chamfer', 'skirt']);
  if (!['integral', 'visor', 'retainer'].includes(p.construction)) throw new ParameterError('error.construction', ['construction']);
  if (p.construction !== 'integral') return validateCartridge(p, { cos, fitEntrance, fitEnd, fitAt, innerAt, outerAt });
  const radius = outerAt(0);
  const maxOpeningRadius = radius * cos - p.rim;
  // Nest the clipping polygon within the inscribed bore circle. This preserves
  // the optical path throughout the cone and avoids coincident cutter edges.
  let autoRadius = p.mountLength ? Math.min(maxOpeningRadius, innerAt(-p.mountLength) * cos, innerAt(0) * cos) : maxOpeningRadius;
  const sleeveBore = flexible ? sleeveLimits(p, { sleeveInnerEntrance, sleeveInnerEnd, cos }, ribs).minimum : Infinity;
  if (flexible) autoRadius = Math.min(autoRadius, sleeveBore / 2);
  if (ribs) {
    const available = ribs.dimensions.minimum;
    if (outside('opticalDiameter', p.opticalDiameter, '≤', available * cos))
      throw new ParameterError('error.ribOptical', ['opticalDiameter', 'ribHeight', 'innerFit'], { limit: available * cos });
  }
  if (p.stop === 'shoulder') {
    dimensions(p, 'stopOpening');
    autoRadius = Math.min(autoRadius, p.stopOpening / 2);
  }
  const openingRadius = p.opticalDiameter === 0 ? autoRadius : p.opticalDiameter / (2 * cos);
  // Validate the original fields using the derived grid diameter without changing their semantics.
  const gridInput = { ...p, diameter: radius * 2 + p.clearance, openingRadius };
  validateParameters(gridInput);
  if (p.opticalDiameter) guide('rim', p.rim, '≤', radius * cos - openingRadius);
  if (outside('opticalDiameter', 2 * openingRadius * cos, '≤', 2 * maxOpeningRadius * cos, openingRadius > maxOpeningRadius + 1e-7)) throw new ParameterError('error.opticalFrame', ['opticalDiameter', 'rim', 'diameter']);
  const bore = Math.min(innerAt(-p.mountLength), innerAt(0)) * cos;
  if (p.mountLength && outside('opticalDiameter', 2 * openingRadius * cos, '≤', 2 * bore * cos, openingRadius > bore + 1e-7)) throw new ParameterError('error.opticalSkirt', ['opticalDiameter', 'skirt', 'diameter', 'diameterEnd']);
  guide('opticalDiameter', 2 * openingRadius * cos, '≥', 2 * p.hexSize / Math.sqrt(3));
  if (outside('hexSize', p.hexSize, '≤', openingRadius * cos * Math.sqrt(3), p.hexSize / Math.sqrt(3) > openingRadius * cos)) throw new ParameterError('error.centralCell', ['hexSize', 'opticalDiameter']);
  const opticalFree = 2 * openingRadius * cos;
  if (p.mountLength && Math.min(innerAt(-p.mountLength), innerAt(0)) * 2 * cos < opticalFree - 1e-7) throw new ParameterError('error.skirtOptical', ['opticalDiameter', 'skirt']);
  if (flexible && outside('opticalDiameter', opticalFree, '≤', sleeveBore * cos, sleeveBore * cos < opticalFree - 1e-7)) throw new ParameterError('error.sleeveOptical', ['opticalDiameter', 'innerFit', 'diameter', 'diameterEnd']);
  if (!['none', 'shoulder', 'flange'].includes(p.stop)) throw new ParameterError('error.invalidStop', ['stop']);
  if (p.stop !== 'none') {
    if ((isInsert && p.stop !== 'flange') || (!isInsert && p.stop !== 'shoulder')) throw new ParameterError('error.stopMode', ['stop']);
    dimensions(p, 'stopPosition stopThickness');
    guide('mountLength', p.mountLength, '>', p.stopPosition);
    if (p.chamfer > 0) {
      // Automatic chamfers can shrink with the available axial length.
      const length = input.chamferMode === 'auto'
        ? Math.min(p.stopPosition + p.chamfer, 4 * p.stopPosition / 3,
          flexible ? (4 * p.stopPosition - p.sleeveFrontGap) / 3 : Infinity)
        : p.stopPosition + p.chamfer;
      guide('mountLength', p.mountLength, '≥', length);
    }
    if (flexible) guide('stopPosition', p.stopPosition, '≤', p.sleeveFrontGap);
    guide('stopPosition', p.stopPosition, '≥', p.stopThickness);
    if (outside('stopPosition', p.stopPosition, '<', p.mountLength) ||
        outside('stopThickness', p.stopThickness, '≤', p.stopPosition)) throw new ParameterError('error.stopLength', ['stopThickness', 'stopPosition', 'mountLength']);
    guide('chamfer', p.chamfer, '≤', p.mountLength - p.stopPosition);
    if (outside('stopPosition', p.stopPosition, '≤', p.mountLength - p.chamfer)) throw new ParameterError('error.stopChamfer', ['stopPosition', 'chamfer', 'mountLength']);
    if (p.stop === 'shoulder') {
      const available = Math.min(innerAt(-p.stopPosition), innerAt(-p.stopPosition + p.stopThickness)) * 2 * cos;
      if (outside('stopOpening', p.stopOpening, '≥', opticalFree, p.stopOpening < opticalFree - 1e-7) ||
          outside('stopOpening', p.stopOpening, '<', available)) throw new ParameterError('error.shoulderOpening', ['stopOpening', 'opticalDiameter']);
      if (flexible && outside('sleeveFrontGap', p.sleeveFrontGap, '≥', p.stopPosition)) throw new ParameterError('error.shoulderSleeve', ['sleeveFrontGap', 'stopPosition']);
    } else dimensions(p, 'flangeWidth');
    if (p.lensKnown && p.lensDistance >= p.stopPosition - p.stopThickness && p.lensDistance <= p.stopPosition) throw new ParameterError('error.lensStop', ['lensDistance', 'stopPosition', 'stopThickness']);
  }
  if (p.mode === 'slotted') validateSlots(p, { innerAt, cos }, input);
  Object.assign(p, automaticMark({ height: p.height, radius, openingRadius, cos }));
  return { p, gridInput, fitEntrance, fitEnd, fitAt, innerAt, outerAt, openingRadius, opticalFree, ribs,
    sleeveInnerEntrance, sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd,
    totalLength: p.mountLength + p.height + p.frameDepth + (flexible && p.sleeveLip ? p.lipThickness : 0), cos };
}
