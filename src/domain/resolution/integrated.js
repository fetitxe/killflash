/** @import { Work, Profile, Checks } from './types.js' */
import { VALUES, fullLengthCoupon, threaded, withRibs } from '../options.js';
import { femaleDepth } from './thread.js';
import { ParameterError, required } from './validation.js';
import { validateParameters } from './grid.js';
import { automaticMark } from './mark.js';
import { validateCartridge } from './cartridge-config.js';
import { solveSleeveRibs } from './sleeve-ribs.js';
import { sleeveLimits, lensDatum, seatDiameter } from './mount-checks.js';
import { mountProfile, entryChamfer } from './mount-profile.js';
import { sizeSlots, validateSlots } from './slots.js';
import { CONFIG_DEFAULTS } from '../defaults.js';

/** Shared numerical base, independent of file formats. Automatic sizing
 * modes are retained separately from the effective physical dimensions.
 * @param {Work} input @param {Work} p @param {Work|null} sleeveRibs
 * @param {number} femaleDepth @param {Checks} ctx
 */
export function solveBase(input, p, sleeveRibs, femaleDepth, ctx) {
  const { dimensions, outside, guide } = ctx;
  if (!VALUES.shape.includes(p.shape)) throw new ParameterError('error.invalidShape', ['shape']);
  for (const key of /** @type {const} */ (['interference', 'sleeveLip', 'lensKnown'])) if (typeof p[key] !== 'boolean') throw new ParameterError('error.boolean', [key], { field: key });
  if (!VALUES.segments.includes(p.segments)) throw new ParameterError('error.segments', ['segments']);
  dimensions(p, 'diameter couponLength');
  if (p.shape === 'cone') dimensions(p, 'diameterEnd');
  dimensions(p, 'mountLength opticalDiameter frameDepth chamfer clearance', 'nonnegative');
  if (p.mountLength) dimensions(p, 'skirt');
  if (!VALUES.perimeterPolicy.includes(p.perimeterPolicy)) throw new ParameterError('error.perimeter', ['perimeterPolicy']);
  if (p.perimeterPolicy === 'close') dimensions(p, 'residualWidth', 'nonnegative');
  const isInsert = p.mode === 'insert', flexible = p.mode === 'sleeve';
  if (!isInsert && outside('mountLength', p.mountLength, '>', 0)) throw new ParameterError('error.exteriorLength', ['mountLength']);
  if (p.shape === 'cone' && outside('mountLength', p.mountLength, '>', 0)) throw new ParameterError('error.coneLength', ['mountLength']);
  if ((p.mountLength || p.chamfer) && outside('chamfer', p.chamfer, '<', p.mountLength)) throw new ParameterError('error.chamferLength', ['chamfer', 'mountLength']);
  if (input.chamferMode === 'custom' && p.chamfer && !isInsert) guide('mountLength', p.mountLength, '>', p.chamfer);
  if (p.lensKnown) dimensions(p, 'lensDistance');
  const { cos, fitEntrance, fitEnd, fitAt, innerAt, outerAt, sleeveInnerEntrance,
    sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd } = mountProfile(p, femaleDepth, ctx);
  const ribs = flexible && sleeveRibs ? solveSleeveRibs(p, sleeveRibs, cos, required(sleeveInnerEntrance), required(sleeveInnerEnd), ctx) : null;
  const minBore = Math.min(innerAt(-p.mountLength), innerAt(0));
  if (p.mountLength && (isInsert ? outside('skirt', p.skirt, '<', Math.min(fitEntrance, fitEnd) * cos / 2, minBore <= 0) : minBore <= 0)) throw new ParameterError('error.skirtBore', ['skirt', 'diameter', 'diameterEnd', 'clearance']);
  if (p.mountLength) guide('skirt', p.skirt, '>', p.chamfer);
  if (p.mountLength && outside('chamfer', p.chamfer, '<', p.skirt)) throw new ParameterError('error.chamferWall', ['chamfer', 'skirt']);
  if (!VALUES.construction.includes(p.construction)) throw new ParameterError('error.construction', ['construction']);
  if (p.construction !== 'integral') return validateCartridge(p, { cos, fitEntrance, fitEnd, fitAt, innerAt, outerAt }, ctx);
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
  validateParameters(gridInput, ctx);
  if (p.opticalDiameter) guide('rim', p.rim, '≤', radius * cos - openingRadius);
  if (outside('opticalDiameter', 2 * openingRadius * cos, '≤', 2 * maxOpeningRadius * cos, openingRadius > maxOpeningRadius + 1e-7)) throw new ParameterError('error.opticalFrame', ['opticalDiameter', 'rim', 'diameter']);
  const bore = Math.min(innerAt(-p.mountLength), innerAt(0)) * cos;
  if (p.mountLength && outside('opticalDiameter', 2 * openingRadius * cos, '≤', 2 * bore * cos, openingRadius > bore + 1e-7)) throw new ParameterError('error.opticalSkirt', ['opticalDiameter', 'skirt', 'diameter', 'diameterEnd']);
  guide('opticalDiameter', 2 * openingRadius * cos, '≥', 2 * p.hexSize / Math.sqrt(3));
  if (outside('hexSize', p.hexSize, '≤', openingRadius * cos * Math.sqrt(3), p.hexSize / Math.sqrt(3) > openingRadius * cos)) throw new ParameterError('error.centralCell', ['hexSize', 'opticalDiameter']);
  const opticalFree = 2 * openingRadius * cos;
  if (p.mountLength && Math.min(innerAt(-p.mountLength), innerAt(0)) * 2 * cos < opticalFree - 1e-7) throw new ParameterError('error.skirtOptical', ['opticalDiameter', 'skirt']);
  if (flexible && outside('opticalDiameter', opticalFree, '≤', sleeveBore * cos, sleeveBore * cos < opticalFree - 1e-7)) throw new ParameterError('error.sleeveOptical', ['opticalDiameter', 'innerFit', 'diameter', 'diameterEnd']);
  validateSupport(p, input.chamferMode, innerAt, cos, opticalFree, ctx);
  if (p.mode === 'slotted') validateSlots(p, { innerAt, cos }, input, ctx);
  Object.assign(p, automaticMark({ height: p.height, radius, openingRadius, cos }));
  return { p, gridInput, fitEntrance, fitEnd, fitAt, innerAt, outerAt, openingRadius, opticalFree, ribs,
    sleeveInnerEntrance, sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd,
    totalLength: p.mountLength + p.height + p.frameDepth + (flexible && p.sleeveLip ? p.lipThickness : 0), cos };
}

// Project only the dimensions shared with the original insert. In particular
// derived engraving fields and inactive editor values cannot leak into the grid.
/** @param {Work} input */
function baseInput(input) {
  const body = { ...CONFIG_DEFAULTS };
  for (const key of Object.keys(body)) {
    if (key !== 'mark' && key !== 'schemaVersion' && Object.hasOwn(input, key))
      Object.assign(body, { [key]: input[/** @type {keyof Work} */ (key)] });
  }
  return /** @type {Work} */ (body);
}

/** @param {Work} p @param {Checks} ctx */
export function solveIntegrated(p, ctx) {
  const { dimensions: check, outside } = ctx;
  if (p.calculation !== 'legacy' && p.lensRecess !== null && outside('lensRecess', p.lensRecess, '>', 0, p.lensRecess === 0)) throw new ParameterError('error.lensContact', ['lensRecess']);
  const raw = { ...p, opticalDiameter: p.openingMode === 'auto' ? 0 : p.opticalDiameter };
  const sleeveRibs = withRibs(p) ? p : null;
  if (fullLengthCoupon(p) && !(Number.isFinite(raw.couponLength) && raw.couponLength > 0)) raw.couponLength = p.mountLength || p.height;
  if (p.shape === 'cylinder') raw.diameterEnd = p.diameter;
  if (p.perimeterPolicy === 'clip') raw.residualWidth = 0.8;
  raw.lensKnown = p.calculation === 'legacy' && p.lensRecess !== null;
  const reference = lensDatum(p);
  raw.lensDistance = p.lensRecess !== null ? p.lensRecess - reference : 15;
  raw.chamfer = entryChamfer(p);
  if (p.mode === 'slotted') sizeSlots(raw);
  if (p.stop === 'shoulder' && p.shoulderSizing === 'auto') {
    check(p, 'stopPosition stopThickness');
    const base = solveBase(raw, baseInput({ ...raw, stop: 'none', lensKnown: false, opticalDiameter: 0 }), null, femaleDepth(p), ctx);
    let available = 2 * base.cos * Math.min(base.innerAt(-p.stopPosition), base.innerAt(-p.stopPosition + p.stopThickness));
    // Preserve an existing usable shoulder. If the skirt is wider than
    // the optic (notably with a liner), size from the real bearing face.
    const face = (seatDiameter(p) - 2 * femaleDepth(p)) * base.cos;
    /** @param {number} size */
    const automatic = size => Math.max(size - 0.6, size / 2, raw.opticalDiameter / base.cos);
    if (threaded(p) || automatic(available) >= face) available = Math.min(available, face);
    raw.stopOpening = automatic(available);
  }
  try {
    const d = solveBase(raw, baseInput(raw), sleeveRibs, femaleDepth(p), ctx);
    d.p = { ...p, ...d.p, schemaVersion: p.schemaVersion, design: p.design, calculation: p.calculation,
      openingMode: p.openingMode, opticalDiameter: p.opticalDiameter, lensRecess: p.lensRecess,
      lensKnown: p.lensRecess !== null, lensDistance: raw.lensDistance,
      diameterEnd: p.diameterEnd, residualWidth: p.residualWidth };
    return d;
  } catch (error) {
    if (error instanceof ParameterError && error.fields.includes('lensDistance')) error.fields = error.fields.map(k => k === 'lensDistance' ? 'lensRecess' : k);
    throw error;
  }
}

/** @param {Work} p @param {Work['chamferMode']} chamferMode
 * @param {Profile['innerAt']} innerAt @param {number} cos @param {number} opticalFree
 * @param {Checks} ctx
 */
function validateSupport(p, chamferMode, innerAt, cos, opticalFree, ctx) {
  const { outside, guide, dimensions } = ctx;
  const isInsert = p.mode === 'insert', flexible = p.mode === 'sleeve';
  if (!VALUES.stop.includes(p.stop)) throw new ParameterError('error.invalidStop', ['stop']);
  if (p.stop !== 'none') {
    if ((isInsert && p.stop !== 'flange') || (!isInsert && p.stop !== 'shoulder')) throw new ParameterError('error.stopMode', ['stop']);
    dimensions(p, 'stopPosition stopThickness');
    guide('mountLength', p.mountLength, '>', p.stopPosition);
    if (p.chamfer > 0) {
      // Automatic chamfers can shrink with the available axial length.
      const length = chamferMode === 'auto'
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
    if (p.lensKnown && required(p.lensDistance) >= p.stopPosition - p.stopThickness && required(p.lensDistance) <= p.stopPosition) throw new ParameterError('error.lensStop', ['lensDistance', 'stopPosition', 'stopThickness']);
  }
}
