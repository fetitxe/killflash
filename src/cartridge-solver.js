import { dimensions as check, ParameterError } from './validation.js';
import { validateParameters } from './geometry.js';
import { automaticMark } from './branding.js';
import { extendedRing } from './designs.js';
import { plugBearings } from './cartridge-config.js';
import { solveORings } from './o-ring.js';

// The rear bore circumscribes the grid clipping polygon. Its apothem is R.
// Measure the actual ring wall between parallel flats of the two polygons.
function solveExtendedRing(p, c, pocketRadius, cartridgeRadius, drift, fail) {
  const outerFlat = cartridgeRadius * c, custom = p.openingMode === 'custom';
  const sizing = custom ? 'opticalDiameter' : 'cartridgeRim';
  const R = custom ? p.opticalDiameter / (2 * c) : outerFlat - p.cartridgeRim;
  const thickness = outerFlat - R;
  if (!(R > 0 && thickness > 0))
    fail('error.ringSize', [sizing, 'cartDiameter', 'diameter', ...(p.construction === 'visor' ? ['visorRimOuter'] : [])]);
  if (custom) p.cartridgeRim = thickness;
  else p.opticalDiameter = 2 * R * c;
  if (p.construction === 'retainer') return { openingRadius: R, frame: p.cartridgeRim, shift: drift };

  const width = p.cartridgeOverlap;
  const checkBearing = (available, code, fields) => {
    if (available < width - 1e-8) fail(code, fields, {
      available: Math.max(0, Math.floor(available * 1000) / 1000), required: width,
    });
  };
  // The lip clears the grid at maximum lateral displacement in the pocket.
  const lipRadius = (R + drift) / c;
  checkBearing(outerFlat - drift - lipRadius, 'error.frontLipBearing',
    [sizing, 'cartridgeOverlap', 'cartridgeClearance', 'cartDiameter']);

  // The optic may also move in the skirt. Its cylindrical face must still
  // reach the body stop. Reserve a bearing band even with a flush frame.
  const opticDrift = p.clearance / (2 * c);
  if (p.visorRimOuter / 2 - opticDrift <= pocketRadius)
    fail('error.bodyStopPlay', ['clearance', 'cartridgeOverlap', 'visorRimOuter', 'cartDiameter']);
  const shift = drift + opticDrift;
  const rear = outerFlat - Math.max(R / c, p.visorRimOpening / 2 + shift);
  checkBearing(rear, 'error.cartridgeBearingWidth',
    ['visorRimOpening', 'cartridgeOverlap', 'cartridgeClearance', 'clearance', 'visorRimOuter', 'cartDiameter', sizing]);
  return { openingRadius: R, frame: p.cartridgeRim, shift };
}

/** v4: resolve physical fits first, then the grid inside the fixed cartridge. */
export function solveCartridge(p) {
  const fail = (code, fields, params) => { throw new ParameterError(code, fields, params); };
  const visor = p.construction === 'visor', extended = extendedRing(p);
  if (p.shape !== 'cylinder' || p.mode !== 'outer' || p.stop !== 'none') fail('error.cartridgeMode', ['design', 'shape', 'stop']);
  check(p, 'diameter hexSize wall height mountLength skirt cartridgeOverlap cartridgeBodyWall');
  check(p, 'clearance gridStandOff cartridgeClearance cartridgeAxialPlay', 'nonnegative');
  if (!extended || p.openingMode === 'auto') check(p, 'cartridgeRim');
  if (![96, 192, 384].includes(p.segments)) fail('error.segments', ['segments']);
  if (!['clip', 'close'].includes(p.perimeterPolicy)) fail('error.perimeter', ['perimeterPolicy']);
  if (p.perimeterPolicy === 'close') check(p, 'residualWidth', 'nonnegative');
  if (!['auto', 'fixed'].includes(p.cartSizing)) fail('error.choice', ['cartSizing'], { field: 'cartSizing' });
  const c = Math.cos(Math.PI / p.segments), inner = (p.diameter + p.clearance) / (2 * c), outer = (inner + p.skirt) / c;
  const gap = p.cartridgeClearance, bearing = p.cartridgeOverlap;
  let pocketRadius;
  if (visor) {
    for (const key of ['visorRimOpening', 'visorRimOuter']) if (p[key] === null || Number.isNaN(p[key])) fail('error.requiredMeasurement', [key], { field: key });
    check(p, 'visorRimOpening visorRimOuter frameDepth');
    if (p.visorRimOuter > p.diameter || p.visorRimOpening >= p.visorRimOuter) fail('error.frontSurface', ['visorRimOpening', 'visorRimOuter', 'diameter']);
    const r = p.visorRimOpening / 2, k = 2 * c * c - 1;
    pocketRadius = extended || p.calculation === 'housing'
      ? Math.min(inner, outer * c - p.cartridgeBodyWall, p.visorRimOuter / 2 - bearing)
      : Math.max(r + p.cartridgeRim, (r + bearing + gap * c) / k, (r / c + bearing + gap * c) / k);
  } else {
    check(p, 'cartridgeSeat retainerThickness retainerLength retainerInterference retainerChamfer');
    pocketRadius = Math.min(inner, outer * c - p.cartridgeBodyWall);
  }
  if (p.cartSizing === 'fixed') { check(p, 'cartDiameter'); pocketRadius = (p.cartDiameter / 2 + gap / 2) / c; }
  if (pocketRadius + p.cartridgeBodyWall > outer * c + 1e-8
    || (visor && pocketRadius > p.visorRimOuter / 2 - bearing + 1e-8)) fail('error.bearingSpace', ['visorRimOuter', 'visorRimOpening', 'cartridgeRim', 'cartridgeOverlap', 'cartridgeClearance', 'cartDiameter', 'cartridgeBodyWall']);
  const cartridgeRadius = pocketRadius * c - gap / 2, drift = pocketRadius - cartridgeRadius * c;
  let openingRadius, frame, shift = drift;
  if (extended) {
    ({ openingRadius, frame, shift } = solveExtendedRing(p, c, pocketRadius, cartridgeRadius, drift, fail));
  } else {
    const maximum = Math.min((cartridgeRadius * c - p.cartridgeRim) * (p.gridStandOff ? c : 1), inner * c - drift,
      (cartridgeRadius * c - drift - bearing) * c - drift, ...(visor ? [p.visorRimOpening / 2 - drift] : []));
    openingRadius = p.openingMode === 'auto' ? maximum : p.opticalDiameter / (2 * c);
    if (!(openingRadius > 0) || openingRadius > maximum + 1e-7) fail('error.resolvedOpening', ['opticalDiameter', 'openingMode', 'cartridgeRim', 'cartDiameter'], { maximum: Math.max(0, Math.floor(200 * maximum * c) / 100) });
    const rearBearing = cartridgeRadius * c - p.visorRimOpening / 2 - drift;
    if (visor && rearBearing < bearing - 1e-8) fail(p.calculation === 'housing' ? 'error.cartridgeBearingWidth' : 'error.cartridgeBearing', ['cartDiameter', 'visorRimOpening', 'cartridgeOverlap', 'cartridgeClearance', 'visorRimOuter'], { available: Math.max(0, Math.floor(rearBearing * 1000) / 1000), required: bearing });
    frame = cartridgeRadius * c - openingRadius;
  }
  const supportRadius = (openingRadius + drift) / c;
  const gridInput = { ...p, diameter: 2 * cartridgeRadius + p.clearance, rim: frame, openingRadius };
  try { validateParameters(gridInput); }
  catch (error) { if (error.fields) error.fields = error.fields.map(k => k === 'rim' ? 'cartridgeRim' : k); throw error; }
  if (p.hexSize / Math.sqrt(3) > openingRadius * c) fail('error.centralCell', ['hexSize', 'opticalDiameter', 'cartridgeRim']);
  if (p.chamferMode === 'auto') p.chamfer = Math.max(0, Math.min(0.4, p.skirt - 0.25, p.mountLength / 4));
  check(p, 'chamfer', 'nonnegative');
  if (p.chamfer >= p.skirt) fail('error.chamferWall', ['chamfer', 'skirt']);
  if (p.chamfer >= p.mountLength) fail('error.chamferLength', ['chamfer', 'mountLength']);
  const plugRadius = visor ? undefined : pocketRadius + p.retainerInterference / (2 * c);
  if (!visor && extended && supportRadius > inner + 1e-8)
    fail('error.seatOpening', [p.openingMode === 'custom' ? 'opticalDiameter' : 'cartridgeRim', 'cartDiameter', 'diameter']);
  const bearings = visor ? {} : plugBearings(p, c, { cartridgeRadius, drift, supportRadius, plugRadius, bodyRadius: outer });
  const supportZ = p.calculation === 'legacy' ? (visor ? -p.cartridgeAxialPlay / 2 : -p.cartridgeSeat) : 0;
  const oRings = solveORings(p, c, outer, supportZ - p.mountLength, cartridgeRadius);
  const seatTop = visor ? supportZ : supportZ + p.cartridgeSeat;
  const ringStart = visor ? supportZ + p.cartridgeAxialPlay / 2 : seatTop, gridStart = ringStart + p.gridStandOff;
  if (p.gridStandOff > 0 && Math.fround(gridStart) === Math.fround(ringStart))
    fail('error.coordinatePrecision', ['gridStandOff'], { field: 'gridStandOff' });
  const lipZ = supportZ + p.gridStandOff + p.height + p.cartridgeAxialPlay, retainerZ = gridStart + p.height + p.cartridgeAxialPlay;
  const bodyFront = retainerZ + p.retainerLength, maxZ = visor ? lipZ + p.frameDepth : bodyFront + p.retainerThickness;
  p.lensKnown = p.lensRecess !== null; p.lensDistance = p.lensKnown ? p.lensRecess - supportZ : 15;
  if (p.lensKnown && p.lensRecess + p.gridStandOff + (visor ? 0 : p.cartridgeSeat) <= 0)
    fail('error.cartridgeLens', ['lensRecess', 'gridStandOff']);
  Object.assign(p, automaticMark({ height: p.height, radius: outer, openingRadius: pocketRadius, cos: c }));
  const gridDiameter = 2 * openingRadius * c;
  const opticalFree = extended && visor ? Math.min(gridDiameter, p.visorRimOpening) : gridDiameter;
  return { p, cos: c, fitEntrance: p.diameter + p.clearance, fitEnd: p.diameter + p.clearance,
    innerAt: () => inner, outerAt: () => outer, gridInput, openingRadius, gridDiameter, opticalFree,
    shiftedOpticalFree: Math.max(0, Math.min(opticalFree, gridDiameter - 2 * shift)), cartridgeRadius, pocketRadius, drift, shift, supportRadius, plugRadius,
    ...bearings, oRings, bodyRadius: outer, supportZ, minZ: supportZ - p.mountLength, maxZ, seatTop, ringStart, gridStart, lipZ, retainerZ, bodyFront, frameActual: frame };
}
