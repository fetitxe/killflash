import { ParameterError } from './validation.js';
import { validateParameters } from './geometry.js';
import { automaticMark } from './branding.js';

export const CARTRIDGE_DEFAULTS = Object.freeze({
  construction: 'integral', cartridgeRim: 1.2, cartridgeClearance: 0.2,
  cartridgeAxialPlay: 0.2, cartridgeOverlap: 0.4, cartridgeBodyWall: 1.2,
  cartridgeSeat: 1, retainerThickness: 0.8, retainerLength: 3,
  retainerInterference: 0.1, retainerChamfer: 0.3,
  visorRimOpening: 33,
});

/** Clearance budgets include arbitrary relative rotation of the faceted parts. */
export function validateCartridge(p, base) {
  const { cos: c } = base, retainedByVisor = p.construction === 'visor';
  const fail = (code, fields) => { throw new ParameterError(code, fields); };
  const range = (key, min, max) => {
    if (!Number.isFinite(p[key]) || typeof p[key] !== 'number' || p[key] < min || p[key] > max) {
      throw new ParameterError('error.range', [key], { field: key, min, max });
    }
  };
  if (p.mode !== 'outer' || p.shape !== 'cylinder' || p.stop !== 'none') fail('error.cartridgeMode', ['construction', 'mode', 'shape', 'stop']);
  range('cartridgeRim', 0.6, 8);
  range('cartridgeClearance', 0.05, 2);
  range('cartridgeAxialPlay', 0.05, 2);
  range('cartridgeOverlap', 0.2, 3);
  range('cartridgeBodyWall', 0.6, 5);
  if (retainedByVisor) {
    range('visorRimOpening', 1, p.diameter - 0.4);
    range('frameDepth', 0.4, 10);
  } else {
    range('cartridgeSeat', 0.4, 5);
    range('retainerThickness', 0.4, 4);
    range('retainerLength', 1, 10);
    range('retainerInterference', 0.02, 0.5);
    range('retainerChamfer', 0.05, 2);
    if (p.retainerChamfer >= p.retainerLength / 2) fail('error.retainerChamfer', ['retainerChamfer', 'retainerLength']);
  }
  const mountOuter = base.outerAt(0), mountInner = base.innerAt(0);
  function dimensions(openingRadius) {
    const cartridgeRadius = (openingRadius + p.cartridgeRim) / c;
    const pocketRadius = (cartridgeRadius + p.cartridgeClearance / 2) / c;
    // Conservative maximum eccentricity: pocket circumcircle minus cartridge incircle.
    const drift = pocketRadius - cartridgeRadius * c;
    const supportRadius = (openingRadius + drift) / c;
    const plugRadius = retainedByVisor ? undefined : pocketRadius + p.retainerInterference / (2 * c);
    return { openingRadius, cartridgeRadius, pocketRadius, drift, supportRadius, plugRadius, bodyRadius: mountOuter };
  }
  function fitsUpper(r) {
    const q = dimensions(r);
    if (r + q.drift > mountInner * c || q.pocketRadius + p.cartridgeBodyWall > mountOuter * c) return false;
    if (retainedByVisor && (q.pocketRadius > p.diameter / 2 - p.cartridgeOverlap
      || r + q.drift > p.visorRimOpening / 2)) return false;
    return true;
  }
  let low = 0, high = 100;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (fitsUpper(mid)) low = mid; else high = mid;
  }
  const q = dimensions(p.opticalDiameter === 0 ? low : p.opticalDiameter / (2 * c));
  if (!fitsUpper(q.openingRadius)) fail('error.cartridgeSpace', ['opticalDiameter', 'cartridgeRim', 'cartridgeClearance', 'diameter', ...(retainedByVisor ? ['visorRimOpening', 'cartridgeBodyWall', 'cartridgeOverlap'] : [])]);
  // The bearing annulus must remain on the cartridge frame throughout its radial play.
  if (q.cartridgeRadius * c - q.supportRadius - q.drift < p.cartridgeOverlap
    || (retainedByVisor && q.cartridgeRadius * c - p.visorRimOpening / 2 - q.drift < p.cartridgeOverlap)) {
    fail('error.cartridgeBearing', ['cartridgeRim', 'cartridgeOverlap', 'cartridgeClearance', ...(retainedByVisor ? ['visorRimOpening', 'opticalDiameter'] : [])]);
  }
  if (!retainedByVisor) {
    const plugWall = q.plugRadius * c - q.supportRadius;
    if (plugWall < 0.5 || p.retainerChamfer > plugWall - 0.25
      || p.retainerChamfer * c < p.retainerInterference / 2 + 0.02) fail('error.retainerWall', ['retainerChamfer', 'retainerInterference', 'cartridgeRim', 'cartridgeClearance']);
    if (q.plugRadius + 0.4 > mountOuter * c) fail('error.retainerBody', ['retainerInterference', 'cartridgeBodyWall', 'opticalDiameter']);
  }
  const gridInput = { ...p, diameter: 2 * q.cartridgeRadius + p.clearance, rim: p.cartridgeRim, openingRadius: q.openingRadius };
  validateParameters(gridInput, { maxDiameter: 200 });
  if (p.hexSize / Math.sqrt(3) > q.openingRadius * c) fail('error.centralCell', ['hexSize', 'opticalDiameter']);
  const supportZ = retainedByVisor ? -p.cartridgeAxialPlay / 2 : -p.cartridgeSeat;
  if (p.lensKnown && p.lensDistance <= -supportZ) fail('error.cartridgeLens', ['lensDistance', 'cartridgeAxialPlay', 'cartridgeSeat']);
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
