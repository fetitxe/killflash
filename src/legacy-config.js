import { dimensions, ParameterError } from './validation.js';
import { DEFAULTS, MAX_CANDIDATES, validateParameters } from './geometry.js';
import { automaticMark } from './branding.js';
import { CARTRIDGE_DEFAULTS, validateCartridge } from './cartridge-config.js';
import { solveSleeveRibs } from './sleeve-ribs.js';

export const SLOT_ARC_SEGMENTS = 16;
const SLOT_PROFILE_POINTS = SLOT_ARC_SEGMENTS + 3;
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

export function validateConfig(input, { sleeveRibs } = {}) {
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
  if (!isInsert && !p.mountLength) throw new ParameterError('error.exteriorLength', ['mountLength']);
  if (p.shape === 'cone' && !p.mountLength) throw new ParameterError('error.coneLength', ['mountLength']);
  if (p.chamfer && p.chamfer >= p.mountLength) throw new ParameterError('error.chamferLength', ['chamfer', 'mountLength']);
  if (p.lensKnown) dimensions(p, 'lensDistance');
  let sleeveInnerEntrance, sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd;
  const end = p.shape === 'cone' ? p.diameterEnd : p.diameter;
  let fitEntrance = isInsert ? p.diameter - p.clearance : p.diameter + p.clearance;
  let fitEnd = isInsert ? end - p.clearance : end + p.clearance;
  if (flexible) {
    dimensions(p, 'sleeveThickness');
    dimensions(p, 'innerFit outerFit', 'signed');
    dimensions(p, 'sleeveFrontGap', 'nonnegative');
    if (p.sleeveFrontGap >= p.mountLength) throw new ParameterError('error.sleeveLength', ['sleeveFrontGap', 'mountLength']);
    const sleeveLength = p.mountLength - p.sleeveFrontGap + (p.sleeveLip ? p.lipThickness : 0);
    if (p.chamfer >= p.sleeveThickness || p.chamfer >= sleeveLength) throw new ParameterError('error.sleeveChamfer', ['chamfer', 'sleeveThickness', 'sleeveFrontGap', 'mountLength']);
    if ((p.innerFit < 0 || p.outerFit < 0) && !p.interference) throw new ParameterError('error.interferenceRequired', ['interference', 'innerFit', 'outerFit']);
    sleeveInnerEntrance = p.diameter + p.innerFit; sleeveInnerEnd = end + p.innerFit;
    sleeveOuterEntrance = sleeveInnerEntrance + 2 * p.sleeveThickness;
    sleeveOuterEnd = sleeveInnerEnd + 2 * p.sleeveThickness;
    fitEntrance = sleeveOuterEntrance + p.outerFit; fitEnd = sleeveOuterEnd + p.outerFit;
    if (Math.min(sleeveInnerEntrance, sleeveInnerEnd, fitEntrance, fitEnd) <= 0) throw new ParameterError('error.fitDiameter', ['innerFit', 'outerFit', 'diameter', 'diameterEnd']);
    if (p.outerFit <= -2 * p.sleeveThickness) throw new ParameterError('error.sleeveWall', ['outerFit', 'sleeveThickness']);
    if (p.sleeveLip) {
      dimensions(p, 'lipWidth lipThickness');
      if (p.lipWidth <= p.outerFit / (2 * Math.cos(Math.PI / p.segments)) + p.chamfer) throw new ParameterError('error.lipReach', ['lipWidth', 'outerFit', 'chamfer']);
    }
  }
  // New exterior bores are specified across flats; insert OD remains at vertices,
  // preserving v1 exactly. See architecture for polygon tolerances.
  const cos = Math.cos(Math.PI / p.segments);
  const ribs = flexible && sleeveRibs ? solveSleeveRibs(p, sleeveRibs, cos, sleeveInnerEntrance, sleeveInnerEnd) : null;
  const fitAt = z => {
    const u = p.mountLength ? Math.max(0, Math.min(1, (z + p.mountLength) / p.mountLength)) : 1;
    return isInsert ? fitEnd + (fitEntrance - fitEnd) * u : fitEntrance + (fitEnd - fitEntrance) * u;
  };
  const innerAt = z => isInsert ? fitAt(z) / 2 * cos - p.skirt : fitAt(z) / (2 * cos);
  const outerAt = z => isInsert ? fitAt(z) / 2 : (innerAt(z) + p.skirt) / cos;
  if (p.mountLength && Math.min(innerAt(-p.mountLength), innerAt(0)) <= 0) throw new ParameterError('error.skirtBore', ['skirt', 'diameter', 'diameterEnd', 'clearance']);
  if (p.mountLength && p.chamfer >= p.skirt) throw new ParameterError('error.chamferWall', ['chamfer', 'skirt']);
  if (!['integral', 'visor', 'retainer'].includes(p.construction)) throw new ParameterError('error.construction', ['construction']);
  if (p.construction !== 'integral') return validateCartridge(p, { cos, fitEntrance, fitEnd, fitAt, innerAt, outerAt });
  const radius = outerAt(0);
  const maxOpeningRadius = radius * cos - p.rim;
  // Nest the clipping polygon within the inscribed bore circle. This preserves
  // the optical path throughout the cone and avoids coincident cutter edges.
  let autoRadius = p.mountLength ? Math.min(maxOpeningRadius, innerAt(-p.mountLength) * cos, innerAt(0) * cos) : maxOpeningRadius;
  if (flexible) autoRadius = Math.min(autoRadius, Math.min(sleeveInnerEntrance, sleeveInnerEnd) / 2);
  if (ribs) {
    const available = ribs.dimensions.minimum;
    if (p.opticalDiameter > available * cos)
      throw new ParameterError('error.ribOptical', ['opticalDiameter', 'ribHeight', 'innerFit'], { limit: available * cos });
    autoRadius = Math.min(autoRadius, available / 2);
  }
  if (p.stop === 'shoulder') {
    dimensions(p, 'stopOpening');
    autoRadius = Math.min(autoRadius, p.stopOpening / 2);
  }
  const openingRadius = p.opticalDiameter === 0 ? autoRadius : p.opticalDiameter / (2 * cos);
  // Validate the original fields using the derived grid diameter without changing their semantics.
  const gridInput = { ...p, diameter: radius * 2 + p.clearance, openingRadius };
  validateParameters(gridInput);
  if (openingRadius > maxOpeningRadius + 1e-7) throw new ParameterError('error.opticalFrame', ['opticalDiameter', 'rim', 'diameter']);
  if (p.mountLength && openingRadius > Math.min(innerAt(-p.mountLength), innerAt(0)) * cos + 1e-7) throw new ParameterError('error.opticalSkirt', ['opticalDiameter', 'skirt', 'diameter', 'diameterEnd']);
  if (p.hexSize / Math.sqrt(3) > openingRadius * cos) throw new ParameterError('error.centralCell', ['hexSize', 'opticalDiameter']);
  const opticalFree = 2 * openingRadius * cos;
  if (p.mountLength && Math.min(innerAt(-p.mountLength), innerAt(0)) * 2 * cos < opticalFree - 1e-7) throw new ParameterError('error.skirtOptical', ['opticalDiameter', 'skirt']);
  if (flexible && Math.min(sleeveInnerEntrance, sleeveInnerEnd) * cos < opticalFree - 1e-7) throw new ParameterError('error.sleeveOptical', ['opticalDiameter', 'innerFit', 'diameter', 'diameterEnd']);
  if (!['none', 'shoulder', 'flange'].includes(p.stop)) throw new ParameterError('error.invalidStop', ['stop']);
  if (p.stop !== 'none') {
    if ((isInsert && p.stop !== 'flange') || (!isInsert && p.stop !== 'shoulder')) throw new ParameterError('error.stopMode', ['stop']);
    dimensions(p, 'stopPosition stopThickness');
    if (p.stopPosition >= p.mountLength || p.stopThickness > p.stopPosition) throw new ParameterError('error.stopLength', ['stopThickness', 'stopPosition', 'mountLength']);
    if (p.stopPosition > p.mountLength - p.chamfer) throw new ParameterError('error.stopChamfer', ['stopPosition', 'chamfer', 'mountLength']);
    if (p.stop === 'shoulder') {
      const available = Math.min(innerAt(-p.stopPosition), innerAt(-p.stopPosition + p.stopThickness)) * 2 * cos;
      if (p.stopOpening < opticalFree - 1e-7 || p.stopOpening >= available) throw new ParameterError('error.shoulderOpening', ['stopOpening', 'opticalDiameter']);
      if (flexible && p.sleeveFrontGap < p.stopPosition) throw new ParameterError('error.shoulderSleeve', ['sleeveFrontGap', 'stopPosition']);
    } else dimensions(p, 'flangeWidth');
    if (p.lensKnown && p.lensDistance >= p.stopPosition - p.stopThickness && p.lensDistance <= p.stopPosition) throw new ParameterError('error.lensStop', ['lensDistance', 'stopPosition', 'stopThickness']);
  }
  if (p.mode === 'slotted') {
    if (!Number.isSafeInteger(p.slotCount) || p.slotCount < 1) throw new ParameterError('error.slotInteger', ['slotCount']);
    dimensions(p, 'slotWidth bridge clampWidth');
    dimensions(p, 'clampRecess', 'nonnegative');
    if (!Number.isFinite(p.slotLength) || p.slotLength <= p.slotWidth / 2)
      throw new ParameterError('error.slotEnd', ['slotLength', 'slotWidth', 'bridge', 'mountLength']);
    if (p.slotLength >= p.mountLength || p.slotLength > p.mountLength - p.bridge) throw new ParameterError('error.slotBridge', ['slotLength', 'bridge', 'mountLength']);
    // Two radial cuts intersect at the inner surface when the half-width reaches
    // the half chord between their axes. Use the smallest bore along the slots.
    const radius = Math.min(innerAt(-p.mountLength), innerAt(-p.mountLength + p.slotLength)) * cos;
    if (p.slotWidth >= 2 * radius * Math.sin(Math.PI / Math.max(2, p.slotCount)))
      throw new ParameterError('error.slotSector', ['slotWidth', 'slotCount', 'diameter', 'diameterEnd']);
    if (p.slotCount * SLOT_PROFILE_POINTS > MAX_CANDIDATES)
      throw new ParameterError('error.slotBudget', ['slotCount'], { limit: MAX_CANDIDATES });
    if (p.clampRecess >= p.skirt) throw new ParameterError('error.clampWall', ['clampRecess', 'skirt']);
    if (!Number.isFinite(p.clampPosition) || p.clampPosition < p.chamfer || p.clampPosition + p.clampWidth > p.slotLength - p.slotWidth / 2) throw new ParameterError('error.clampZone', ['clampPosition', 'clampWidth', 'slotLength', 'slotWidth', 'chamfer']);
    if (p.stop !== 'none' && p.stopPosition > p.mountLength - p.slotLength) throw new ParameterError('error.stopSlots', ['stopPosition', 'slotLength', 'mountLength']);
  }
  Object.assign(p, automaticMark({ height: p.height, radius, openingRadius, cos }));
  return { p, gridInput, fitEntrance, fitEnd, fitAt, innerAt, outerAt, openingRadius, opticalFree, ribs,
    sleeveInnerEntrance, sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd,
    totalLength: p.mountLength + p.height + p.frameDepth + (flexible && p.sleeveLip ? p.lipThickness : 0), cos };
}
