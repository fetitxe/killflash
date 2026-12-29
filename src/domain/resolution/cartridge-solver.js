/** @import { Work, Profile, Checks } from './types.js' */
import { VALUES } from '../options.js';
import { quiet } from './limits.js';
import { ParameterError, required } from './validation.js';
import { validateParameters } from './grid.js';
import { automaticMark } from './mark.js';
import { extendedRing } from '../options.js';
import { plugBearings } from './cartridge-config.js';
import { checkEntry, faceLimit, lensDatum, sleeveLimits } from './mount-checks.js';
import { femaleDepth } from './thread.js';
import { entryChamfer, mountProfile } from './mount-profile.js';
import { solveSleeveRibs, withRibs } from './sleeve-ribs.js';
import { sizeSlots, validateSlots } from './slots.js';

/** @type {import('./types.js').Fail} */
const fail = (code, fields, params) => { throw new ParameterError(code, fields, params); };

// The rear bore circumscribes the grid clipping polygon. Its apothem is R.
// Measure the actual ring wall between parallel flats of the two polygons.
/** @param {Work} p @param {number} c @param {number} pocketRadius @param {number} cartridgeRadius @param {number} drift @param {number} sleevePlay @param {Checks} [ctx] */
function solveExtendedRing(p, c, pocketRadius, cartridgeRadius, drift, sleevePlay, ctx = quiet) {
  const { outside, guide } = ctx;
  const outerFlat = cartridgeRadius * c, custom = p.openingMode === 'custom';
  const sizing = custom ? 'opticalDiameter' : 'cartridgeRim';
  const R = custom ? p.opticalDiameter / (2 * c) : outerFlat - p.cartridgeRim;
  const thickness = outerFlat - R;
  if (outside(sizing, p[sizing], '<', custom ? 2 * outerFlat * c : outerFlat, !(R > 0 && thickness > 0)))
    fail('error.ringSize', [sizing, 'cartDiameter', 'diameter', ...(p.construction === 'visor' ? ['visorRimOuter'] : [])]);
  if (custom) p.cartridgeRim = thickness;
  else p.opticalDiameter = 2 * R * c;
  const opticDrift = p.mode === 'sleeve' ? sleevePlay : p.clearance / (2 * c);
  if (p.construction === 'retainer') return { openingRadius: R, frame: p.cartridgeRim, shift: drift + opticDrift };

  const width = p.cartridgeOverlap;
  /** @param {number} available @param {string} code @param {string[]} fields */
  const checkBearing = (available, code, fields) => {
    if (outside('cartridgeOverlap', width, '≤', Math.max(0, available), available < width - 1e-8)) fail(code, fields, {
      available: Math.max(0, Math.floor(available * 1000) / 1000), required: width,
    });
  };
  // The lip clears the grid at maximum lateral displacement in the pocket.
  const lipRadius = (R + drift) / c;
  const maxR = (outerFlat - drift - width) * c - drift;
  if (custom) guide('opticalDiameter', p.opticalDiameter, '≤', 2 * maxR * c);
  else guide('cartridgeRim', p.cartridgeRim, '≥', outerFlat - maxR);
  checkBearing(outerFlat - drift - lipRadius, 'error.frontLipBearing',
    [sizing, 'cartridgeOverlap', 'cartridgeClearance', 'cartDiameter']);

  // The optic may also move in the skirt. Its cylindrical face must still
  // reach the body stop. Reserve a bearing band even with a flush frame.
  const fits = p.mode === 'sleeve' ? ['innerFit', 'outerFit'] : ['clearance'];
  if (outside('cartDiameter', 2 * cartridgeRadius, '<', (required(p.visorRimOuter) - 2 * opticDrift) * c - p.cartridgeClearance,
      required(p.visorRimOuter) / 2 - opticDrift <= pocketRadius))
    fail('error.bodyStopPlay', [...fits, 'cartridgeOverlap', 'visorRimOuter', 'cartDiameter']);
  const shift = drift + opticDrift;
  const rear = outerFlat - Math.max(R / c, required(p.visorRimOpening) / 2 + shift);
  guide('visorRimOpening', required(p.visorRimOpening), '≤', 2 * (outerFlat - width - shift));
  checkBearing(rear, 'error.cartridgeBearingWidth',
    ['visorRimOpening', 'cartridgeOverlap', 'cartridgeClearance', ...fits, 'visorRimOuter', 'cartDiameter', sizing]);
  return { openingRadius: R, frame: p.cartridgeRim, shift, frontBearing: outerFlat - drift - lipRadius, rearBearing: rear };
}

/** Resolve physical fits first, then the grid inside the fixed cartridge. */
/** @param {Work} p @param {Checks} [ctx] */
export function solveCartridge(p, ctx = quiet) {
  const { dimensions: check, outside, guide } = ctx;
  const visor = p.construction === 'visor', extended = extendedRing(p);
  const sleeve = p.mode === 'sleeve', slotted = p.mode === 'slotted';
  const insert = p.mode === 'insert', cone = p.shape === 'cone', recessed = insert && visor;
  if ((cone || insert) && (!extended || p.schemaVersion !== 5)) fail('error.cartridgeMode', ['design', 'shape', 'stop']);
  if (!VALUES.shape.includes(p.shape) || (!insert && !sleeve && !slotted && p.mode !== 'outer') || p.stop !== 'none') fail('error.cartridgeMode', ['design', 'shape', 'stop']);
  if ((sleeve || slotted) && (!extended || p.schemaVersion !== 5)) fail('error.adapterLegacy', ['retention']);
  check(p, 'diameter hexSize wall height mountLength skirt cartridgeOverlap');
  if (!recessed) check(p, 'cartridgeBodyWall');
  if (cone) check(p, 'diameterEnd');
  const faceDiameter = faceLimit(p);
  if (insert && !visor) check(p, 'flangeWidth');
  if (!sleeve) check(p, 'clearance', 'nonnegative');
  check(p, 'gridStandOff cartridgeClearance cartridgeAxialPlay', 'nonnegative');
  if (!extended || p.openingMode === 'auto') check(p, 'cartridgeRim');
  if (!VALUES.segments.includes(p.segments)) fail('error.segments', ['segments']);
  if (!VALUES.perimeterPolicy.includes(p.perimeterPolicy)) fail('error.perimeter', ['perimeterPolicy']);
  if (p.perimeterPolicy === 'close') check(p, 'residualWidth', 'nonnegative');
  if (!VALUES.cartSizing.includes(p.cartSizing)) fail('error.choice', ['cartSizing'], { field: 'cartSizing' });
  p.chamfer = entryChamfer(p);
  check(p, 'chamfer', 'nonnegative');
  const profile = mountProfile(p, femaleDepth(p), ctx);
  guide('skirt', p.skirt, '>', p.chamfer);
  if (outside('chamfer', p.chamfer, '<', p.skirt)) fail('error.chamferWall', ['chamfer', 'skirt']);
  if (outside('chamfer', p.chamfer, '<', p.mountLength)) fail('error.chamferLength', ['chamfer', 'mountLength']);
  const minBore = Math.min(profile.innerAt(-p.mountLength), profile.innerAt(0));
  if (insert ? outside('skirt', p.skirt, '<', Math.min(profile.fitEntrance, profile.fitEnd) * profile.cos / 2, minBore <= 0) : minBore <= 0)
    fail('error.skirtBore', ['skirt', 'diameter', 'diameterEnd', 'clearance']);
  if (slotted) {
    sizeSlots(p);
    validateSlots(p, profile, p, ctx);
  }
  const c = profile.cos, inner = profile.innerAt(0), rear = -p.mountLength;
  const narrow = Math.min(inner, profile.innerAt(rear));
  const outer = profile.outerAt(0) + (insert && !visor ? p.flangeWidth : 0);
  const ribs = withRibs(p) ? solveSleeveRibs(p, p, c, required(profile.sleeveInnerEntrance), required(profile.sleeveInnerEnd), ctx) : null;
  const sleeveTransit = checkEntry(p, profile, ribs, ctx);
  // Only free diametral gaps contribute to the nominal radial offset.
  // Do not assume that ribs centre the optic or that interference cancels play.
  const sleevePlay = sleeve ? (Math.max(0, p.innerFit) + Math.max(0, p.outerFit)) / (2 * c) : 0;
  const bearing = p.cartridgeOverlap;
  const { pocketRadius, cartridgeRadius, drift } = resolvePocket(p, profile, inner, outer, narrow, faceDiameter, ctx);
  let openingRadius, frame, frontBearing, rearBearing, shift = drift;
  if (extended) {
    ({ openingRadius, frame, shift, frontBearing, rearBearing } = solveExtendedRing(p, c, pocketRadius, cartridgeRadius, drift, sleevePlay, ctx));
  } else {
    const maximum = Math.min((cartridgeRadius * c - p.cartridgeRim) * (p.gridStandOff ? c : 1), inner * c - drift,
      (cartridgeRadius * c - drift - bearing) * c - drift, ...(visor ? [required(p.visorRimOpening) / 2 - drift] : []));
    openingRadius = p.openingMode === 'auto' ? maximum : p.opticalDiameter / (2 * c);
    if (!(openingRadius > 0) || outside('opticalDiameter', 2 * openingRadius * c, '≤', 2 * maximum * c, openingRadius > maximum + 1e-7)) fail('error.resolvedOpening', ['opticalDiameter', 'openingMode', 'cartridgeRim', 'cartDiameter'], { maximum: Math.max(0, Math.floor(200 * maximum * c) / 100) });
    const rearBearing = visor ? cartridgeRadius * c - required(p.visorRimOpening) / 2 - drift : 0;
    if (visor && rearBearing < bearing - 1e-8) fail(p.calculation === 'housing' ? 'error.cartridgeBearingWidth' : 'error.cartridgeBearing', ['cartDiameter', 'visorRimOpening', 'cartridgeOverlap', 'cartridgeClearance', 'visorRimOuter'], { available: Math.max(0, Math.floor(rearBearing * 1000) / 1000), required: bearing });
    frame = cartridgeRadius * c - openingRadius;
  }
  const supportRadius = (openingRadius + drift) / c;
  const clearance = sleeve ? 0 : p.clearance;
  const gridInput = { ...p, clearance, diameter: 2 * cartridgeRadius + clearance, rim: frame, openingRadius };
  try { validateParameters(gridInput, ctx); }
  catch (error) { if (error instanceof ParameterError) error.fields = error.fields.map(k => k === 'rim' ? 'cartridgeRim' : k); throw error; }
  if (outside('hexSize', p.hexSize, '≤', openingRadius * c * Math.sqrt(3), p.hexSize / Math.sqrt(3) > openingRadius * c)) fail('error.centralCell', ['hexSize', 'opticalDiameter', 'cartridgeRim']);
  if ((insert || cone) && !recessed && outside('opticalDiameter', 2 * openingRadius * c, '≤', 2 * narrow * c * c, openingRadius > narrow * c + 1e-7))
    fail('error.cartPassage', ['opticalDiameter', 'cartridgeRim', 'cartDiameter', 'skirt', 'diameterEnd', 'diameter']);
  const plugRadius = visor ? undefined : pocketRadius + p.retainerInterference / (2 * c);
  if (!visor && extended && outside('opticalDiameter', 2 * openingRadius * c, '≤', 2 * (inner * c - drift) * c, supportRadius > inner + 1e-8))
    fail('error.seatOpening', [p.openingMode === 'custom' ? 'opticalDiameter' : 'cartridgeRim', 'cartDiameter', 'diameter']);
  const bearings = visor ? {} : plugBearings(p, c, { cartridgeRadius, drift, supportRadius, plugRadius, bodyRadius: outer }, ctx);
  const supportZ = lensDatum(p);
  const seatTop = visor ? supportZ : supportZ + p.cartridgeSeat;
  const ringStart = visor ? supportZ + p.cartridgeAxialPlay / 2 : seatTop, gridStart = ringStart + p.gridStandOff;
  if (p.gridStandOff > 0 && Math.fround(gridStart) === Math.fround(ringStart))
    fail('error.coordinatePrecision', ['gridStandOff'], { field: 'gridStandOff' });
  const lipZ = supportZ + p.gridStandOff + p.height + p.cartridgeAxialPlay, retainerZ = gridStart + p.height + p.cartridgeAxialPlay;
  const bodyFront = retainerZ + p.retainerLength, maxZ = visor ? Math.max(0, lipZ + p.frameDepth) : bodyFront + p.retainerThickness;
  p.lensKnown = p.lensRecess !== null; p.lensDistance = p.lensRecess !== null ? p.lensRecess - supportZ : 15;
  if (p.lensRecess !== null && outside('lensRecess', p.lensRecess, '>', -p.gridStandOff - (visor ? 0 : p.cartridgeSeat),
      p.lensRecess + p.gridStandOff + (visor ? 0 : p.cartridgeSeat) <= 0))
    fail('error.cartridgeLens', ['lensRecess', 'gridStandOff']);
  Object.assign(p, automaticMark({ height: p.height, radius: outer, openingRadius: pocketRadius, cos: c }));
  const gridDiameter = 2 * openingRadius * c;
  const opticalFree = extended && visor ? Math.min(gridDiameter, required(p.visorRimOpening)) : gridDiameter;
  if (sleeve) {
    const { front: sleeveFront, minimum: bore } = sleeveLimits(p, profile, ribs);
    if (outside('opticalDiameter', opticalFree, '≤', bore * c, bore * c < opticalFree - 1e-7, 'passage'))
      fail(ribs ? 'error.ribOptical' : 'error.sleeveOptical',
        ['innerFit', 'ribHeight', 'cartridgeRim', 'opticalDiameter', 'cartDiameter'], { limit: bore * c });
    // If the liner reaches Z=0, it must clear the full rear loading pocket.
    if (visor && p.sleeveFrontGap === 0 && sleeveFront / 2 <= pocketRadius + Math.max(0, p.outerFit) / (2 * c))
      fail('error.sleeveCartridgeContact', ['sleeveFrontGap', 'innerFit', 'outerFit', 'cartridgeOverlap']);
  }
  // The rear-loaded insert has a cylindrical pocket through the entire taper.
  if (recessed) profile.innerAt = () => pocketRadius;
  return { p, ...profile, ribs, sleevePlay, sleeveTransit, gridInput, openingRadius, gridDiameter, opticalFree,
    shiftedOpticalFree: Math.max(0, Math.min(opticalFree, gridDiameter - 2 * shift)), cartridgeRadius, pocketRadius, drift, shift, supportRadius, plugRadius,
    ...bearings, frontBearing, rearBearing, bodyRadius: outer, supportZ, minZ: recessed ? rear : supportZ - p.mountLength, maxZ, seatTop, ringStart, gridStart, lipZ, retainerZ, bodyFront, frameActual: frame };
}

/** Size the receiving pocket before resolving the honeycomb. A fixed
 * cartridge replaces the automatic radius but still has to fit every seat.
 * @param {Work} p @param {Profile} profile @param {number} inner @param {number} outer
 * @param {number} narrow @param {number} faceDiameter @param {Checks} ctx
 */
function resolvePocket(p, profile, inner, outer, narrow, faceDiameter, ctx) {
  const { dimensions: check, guide, outside } = ctx;
  const c = profile.cos, rear = -p.mountLength;
  const visor = p.construction === 'visor', insert = p.mode === 'insert';
  const cone = p.shape === 'cone', sleeve = p.mode === 'sleeve', recessed = insert && visor;
  const gap = p.cartridgeClearance, bearing = p.cartridgeOverlap;
  let pocketRadius;
  if (visor) {
    for (const key of /** @type {const} */ (['visorRimOpening', 'visorRimOuter'])) if (p[key] === null || Number.isNaN(p[key])) fail('error.requiredMeasurement', [key], { field: key });
    check(p, 'visorRimOpening visorRimOuter frameDepth');
    const opening = required(p.visorRimOpening), face = required(p.visorRimOuter);
    guide('visorRimOuter', face, '>', opening);
    if (outside('visorRimOuter', face, '≤', faceDiameter) ||
        outside('visorRimOpening', opening, '<', face))
      fail(cone ? 'error.cartConeFace' : 'error.frontSurface', ['visorRimOpening', 'visorRimOuter', cone ? 'diameterEnd' : 'diameter']);
    const r = opening / 2, k = 2 * c * c - 1;
    if (recessed) {
      pocketRadius = Math.min(narrow, face / 2 - bearing, (profile.outerAt(rear) - p.chamfer) * c - bearing);
    } else if (extendedRing(p) || p.calculation === 'housing') {
      pocketRadius = Math.min(inner, outer * c - p.cartridgeBodyWall, face / 2 - bearing);
    } else {
      pocketRadius = Math.max(r + p.cartridgeRim, (r + bearing + gap * c) / k, (r / c + bearing + gap * c) / k);
    }
  } else {
    check(p, 'cartridgeSeat retainerThickness retainerLength retainerInterference retainerChamfer');
    // Keep the front pocket independent of the thickness of the rear liner.
    pocketRadius = Math.min(sleeve ? faceDiameter / (2 * c) : insert ? narrow : inner, outer * c - p.cartridgeBodyWall);
  }
  if (p.cartSizing === 'fixed') { check(p, 'cartDiameter'); pocketRadius = (p.cartDiameter / 2 + gap / 2) / c; }
  /** @param {number} radius @param {boolean} exceeded */
  const cartLimit = (radius, exceeded) => outside('cartDiameter', 2 * pocketRadius * c - gap, '≤', 2 * radius * c - gap, exceeded);
  if (recessed && (cartLimit(narrow, pocketRadius > narrow + 1e-8) ||
      cartLimit((profile.outerAt(rear) - p.chamfer) * c - bearing, pocketRadius + bearing > (profile.outerAt(rear) - p.chamfer) * c + 1e-8)))
    fail('error.recessWall', ['cartDiameter', 'skirt', 'cartridgeOverlap', 'clearance', 'chamfer', 'diameterEnd', 'diameter']);
  if (p.cartSizing === 'fixed' && !recessed) guide('cartridgeBodyWall', p.cartridgeBodyWall, '≤', outer * c - pocketRadius);
  if ((!recessed && cartLimit(outer * c - p.cartridgeBodyWall, pocketRadius + p.cartridgeBodyWall > outer * c + 1e-8))
    || (visor && cartLimit(required(p.visorRimOuter) / 2 - bearing, pocketRadius > required(p.visorRimOuter) / 2 - bearing + 1e-8))) fail('error.bearingSpace', ['visorRimOuter', 'visorRimOpening', 'cartridgeRim', 'cartridgeOverlap', 'cartridgeClearance', 'cartDiameter', 'cartridgeBodyWall']);
  const cartridgeRadius = pocketRadius * c - gap / 2, drift = pocketRadius - cartridgeRadius * c;
  return { pocketRadius, cartridgeRadius, drift };
}
