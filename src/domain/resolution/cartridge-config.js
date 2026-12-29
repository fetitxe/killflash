/** @import { Work, Profile, Checks } from './types.js' */
import { quiet } from './limits.js';
import { ParameterError, required } from './validation.js';
import { validateParameters } from './grid.js';
import { automaticMark } from './mark.js';
import { CARTRIDGE_DEFAULTS } from '../defaults.js';

export { CARTRIDGE_DEFAULTS };

// The seat and plug share a bore that clears the grid at full lateral play.
// The two polygons of the plug tip are in phase, so its narrowest radial
// section is the difference of apothems. The head stops against the body.
/** @param {Work} p @param {number} c @param {import('./types.js').Pocket} sizes @param {Checks} [ctx] */
export function plugBearings(p, c, { cartridgeRadius, drift, supportRadius, plugRadius, bodyRadius }, ctx = quiet) {
  const { outside, guide } = ctx;
  if (plugRadius === undefined) throw new Error('Missing plug radius');
  const sizing = p.openingMode === 'custom' ? 'opticalDiameter' : 'cartridgeRim';
  const fields = [sizing, 'cartridgeOverlap', 'cartridgeClearance', 'cartDiameter'];
  /** @param {number} width @param {string} code @param {string[]} keys */
  const requireWidth = (width, code, keys) => {
    if (outside('cartridgeOverlap', p.cartridgeOverlap, '≤', Math.max(0, width), width < p.cartridgeOverlap - 1e-8 || width <= 0))
      throw new ParameterError(code, keys, {
        available: Math.max(0, Math.floor(width * 1e6) / 1e6), required: p.cartridgeOverlap,
      });
  };
  const seatBearing = cartridgeRadius * c - drift - supportRadius;
  requireWidth(seatBearing, 'error.seatBearing', fields);
  guide('retainerLength', p.retainerLength, '>', p.retainerChamfer);
  if (outside('retainerChamfer', p.retainerChamfer, '<', p.retainerLength))
    throw new ParameterError('error.retainerChamfer', ['retainerChamfer', 'retainerLength']);
  const tipWidth = (plugRadius - p.retainerChamfer - supportRadius) * c;
  guide('retainerInterference', p.retainerInterference, '≤', 2 * p.retainerChamfer * c);
  if (outside('retainerChamfer', p.retainerChamfer, '<', plugRadius - supportRadius, tipWidth <= 0) ||
      outside('retainerChamfer', p.retainerChamfer, '≥', p.retainerInterference / (2 * c), p.retainerChamfer * c < p.retainerInterference / 2))
    throw new ParameterError('error.retainerWall', ['retainerChamfer', 'retainerInterference', sizing, 'cartridgeClearance']);
  if (outside('retainerInterference', p.retainerInterference, '<',
      p.retainerInterference + 2 * c * (bodyRadius * c - plugRadius), plugRadius >= bodyRadius * c))
    throw new ParameterError('error.retainerBody', ['retainerInterference', 'cartridgeBodyWall', 'cartDiameter']);
  const tipBearing = Math.min(seatBearing, tipWidth);
  requireWidth(tipBearing, 'error.tipBearing', ['retainerChamfer', ...fields, 'retainerInterference']);
  return { seatBearing, tipBearing };
}

/** Clearance budgets include arbitrary relative rotation of the faceted parts. */
/** @param {Work} p @param {Profile} base @param {Checks} [ctx] */
export function validateCartridge(p, base, ctx = quiet) {
  const { dimensions: check } = ctx;
  const { cos: c } = base, retainedByVisor = p.construction === 'visor';
  /** @param {string} code @param {string[]} fields */
  const fail = (code, fields) => { throw new ParameterError(code, fields); };
  if (p.mode !== 'outer' || p.shape !== 'cylinder' || p.stop !== 'none') fail('error.cartridgeMode', ['construction', 'mode', 'shape', 'stop']);
  check(p, 'cartridgeRim cartridgeOverlap cartridgeBodyWall');
  check(p, 'cartridgeClearance cartridgeAxialPlay', 'nonnegative');
  if (retainedByVisor) {
    check(p, 'visorRimOpening frameDepth');
    if (required(p.visorRimOpening) >= p.diameter) fail('error.frontSurfaceFlush', ['visorRimOpening', 'diameter']);
  } else {
    check(p, 'cartridgeSeat retainerThickness retainerLength retainerInterference retainerChamfer');
  }
  const mountOuter = base.outerAt(0), mountInner = base.innerAt(0);
  /** @param {number} openingRadius */
  function dimensions(openingRadius) {
    const cartridgeRadius = (openingRadius + p.cartridgeRim) / c;
    const pocketRadius = (cartridgeRadius + p.cartridgeClearance / 2) / c;
    // Conservative maximum eccentricity: pocket circumcircle minus cartridge incircle.
    const drift = pocketRadius - cartridgeRadius * c;
    const supportRadius = (openingRadius + drift) / c;
    const plugRadius = retainedByVisor ? undefined : pocketRadius + p.retainerInterference / (2 * c);
    return { openingRadius, cartridgeRadius, pocketRadius, drift, supportRadius, plugRadius, bodyRadius: mountOuter };
  }
  /** @param {number} r */
  function fitsUpper(r) {
    const q = dimensions(r);
    if (r + q.drift > mountInner * c || q.pocketRadius + p.cartridgeBodyWall > mountOuter * c) return false;
    if (retainedByVisor && (q.pocketRadius > p.diameter / 2 - p.cartridgeOverlap
      || r + q.drift > required(p.visorRimOpening) / 2)) return false;
    return true;
  }
  let low = 0, high = mountInner * c;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (fitsUpper(mid)) low = mid; else high = mid;
  }
  const q = dimensions(p.opticalDiameter === 0 ? low : p.opticalDiameter / (2 * c));
  if (!fitsUpper(q.openingRadius)) fail('error.cartridgeSpace', ['opticalDiameter', 'cartridgeRim', 'cartridgeClearance', 'diameter', ...(retainedByVisor ? ['visorRimOpening', 'cartridgeBodyWall', 'cartridgeOverlap'] : [])]);
  // The bearing annulus must remain on the cartridge frame throughout its radial play.
  if (q.cartridgeRadius * c - q.supportRadius - q.drift < p.cartridgeOverlap
    || (retainedByVisor && q.cartridgeRadius * c - required(p.visorRimOpening) / 2 - q.drift < p.cartridgeOverlap)) {
    fail('error.cartridgeBearing', ['cartridgeRim', 'cartridgeOverlap', 'cartridgeClearance', ...(retainedByVisor ? ['visorRimOpening', 'opticalDiameter'] : [])]);
  }
  if (!retainedByVisor) Object.assign(q, plugBearings(p, c, q, ctx));
  const gridInput = { ...p, diameter: 2 * q.cartridgeRadius + p.clearance, rim: p.cartridgeRim, openingRadius: q.openingRadius };
  validateParameters(gridInput, ctx);
  if (p.hexSize / Math.sqrt(3) > q.openingRadius * c) fail('error.centralCell', ['hexSize', 'opticalDiameter']);
  const supportZ = retainedByVisor ? -p.cartridgeAxialPlay / 2 : -p.cartridgeSeat;
  if (p.lensKnown && required(p.lensDistance) <= -supportZ) fail('error.cartridgeLens', ['lensDistance', 'cartridgeAxialPlay', 'cartridgeSeat']);
  Object.assign(p, automaticMark({ height: p.height, radius: q.bodyRadius, openingRadius: q.pocketRadius, cos: c }));
  return { ...base, ...q, p, gridInput, opticalFree: 2 * q.openingRadius * c,
    shiftedOpticalFree: 2 * (q.openingRadius * c - q.drift), supportZ,
    minZ: supportZ - p.mountLength,
    maxZ: p.height + (retainedByVisor ? p.cartridgeAxialPlay / 2 + p.frameDepth : p.cartridgeAxialPlay + p.retainerLength + p.retainerThickness),
    lipZ: p.height + p.cartridgeAxialPlay / 2,
    bodyFront: p.height + p.cartridgeAxialPlay + p.retainerLength,
    retainerZ: p.height + p.cartridgeAxialPlay,
  };
}
