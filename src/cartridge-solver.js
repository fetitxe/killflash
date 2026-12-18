import { ParameterError } from './validation.js';
import { validateParameters } from './geometry.js';
import { automaticMark } from './branding.js';

/** v4: resolve physical fits first, then the grid inside the fixed cartridge. */
export function solveCartridge(p) {
  const fail = (code, fields, params) => { throw new ParameterError(code, fields, params); };
  const range = (key, min, max) => {
    if (typeof p[key] !== 'number' || !Number.isFinite(p[key]) || p[key] < min || p[key] > max) fail('error.range', [key], { field: key, min, max });
  };
  const visor = p.construction === 'visor';
  if (p.shape !== 'cylinder' || p.mode !== 'outer' || p.stop !== 'none') fail('error.cartridgeMode', ['design', 'shape', 'stop']);
  for (const [key, min, max] of [['diameter', 5, 150], ['hexSize', 0.5, 25], ['wall', 0.2, 5], ['height', 0.5, 50],
    ['mountLength', 3, 60], ['skirt', 0.4, 8], ['clearance', 0, 3], ['cartridgeRim', 0.6, 8],
    ['cartridgeClearance', 0.05, 2], ['cartridgeAxialPlay', 0.05, 2], ['cartridgeOverlap', 0.2, 3],
    ['cartridgeBodyWall', 0.6, 5], ['gridStandOff', 0, 30]]) range(key, min, max);
  if (![96, 192, 384].includes(p.segments)) fail('error.segments', ['segments']);
  if (!['clip', 'close'].includes(p.perimeterPolicy)) fail('error.perimeter', ['perimeterPolicy']);
  if (p.perimeterPolicy === 'close') range('residualWidth', 0.1, 5);
  if (!['auto', 'fixed'].includes(p.cartSizing)) fail('error.choice', ['cartSizing'], { field: 'cartSizing' });
  const c = Math.cos(Math.PI / p.segments), inner = (p.diameter + p.clearance) / (2 * c), outer = (inner + p.skirt) / c;
  const gap = p.cartridgeClearance, bearing = p.cartridgeOverlap;
  let pocketRadius;
  if (visor) {
    for (const key of ['visorRimOpening', 'visorRimOuter']) if (p[key] === null || Number.isNaN(p[key])) fail('error.requiredMeasurement', [key], { field: key });
    range('visorRimOpening', 1, 149); range('visorRimOuter', 2, 150); range('frameDepth', 0.4, 10);
    if (p.visorRimOuter > p.diameter || p.visorRimOpening >= p.visorRimOuter) fail('error.frontSurface', ['visorRimOpening', 'visorRimOuter', 'diameter']);
    const r = p.visorRimOpening / 2, k = 2 * c * c - 1;
    pocketRadius = p.calculation === 'housing'
      ? Math.min(inner, outer * c - p.cartridgeBodyWall, p.visorRimOuter / 2 - bearing)
      : Math.max(r + p.cartridgeRim, (r + bearing + gap * c) / k, (r / c + bearing + gap * c) / k);
  } else {
    range('cartridgeSeat', 0.4, 5); range('retainerThickness', 0.4, 4); range('retainerLength', 1, 10);
    range('retainerInterference', 0.02, 0.5); range('retainerChamfer', 0.05, 2);
    pocketRadius = Math.min(inner, outer * c - p.cartridgeBodyWall);
  }
  if (p.cartSizing === 'fixed') { range('cartDiameter', 3, 190); pocketRadius = (p.cartDiameter / 2 + gap / 2) / c; }
  if (pocketRadius + p.cartridgeBodyWall > outer * c + 1e-8
    || (visor && pocketRadius > p.visorRimOuter / 2 - bearing + 1e-8)) fail('error.bearingSpace', ['visorRimOuter', 'visorRimOpening', 'cartridgeRim', 'cartridgeOverlap', 'cartridgeClearance', 'cartDiameter', 'cartridgeBodyWall']);
  const cartridgeRadius = pocketRadius * c - gap / 2, drift = pocketRadius - cartridgeRadius * c;
  if (p.gridStandOff > 0) range('gridStandOff', 0.4, 30);
  const maximum = Math.min((cartridgeRadius * c - p.cartridgeRim) * (p.gridStandOff ? c : 1), inner * c - drift,
    (cartridgeRadius * c - drift - bearing) * c - drift, ...(visor ? [p.visorRimOpening / 2 - drift] : []));
  if (p.openingMode === 'custom') range('opticalDiameter', 0.2, 145);
  const openingRadius = p.openingMode === 'auto' ? maximum : p.opticalDiameter / (2 * c);
  if (!(openingRadius > 0) || openingRadius > maximum + 1e-7) fail('error.resolvedOpening', ['opticalDiameter', 'openingMode', 'cartridgeRim', 'cartDiameter'], { maximum: Math.max(0, Math.floor(200 * maximum * c) / 100) });
  const supportRadius = (openingRadius + drift) / c;
  const rearBearing = cartridgeRadius * c - p.visorRimOpening / 2 - drift;
  if (visor && rearBearing < bearing - 1e-8) fail(p.calculation === 'housing' ? 'error.cartridgeBearingWidth' : 'error.cartridgeBearing', ['cartDiameter', 'visorRimOpening', 'cartridgeOverlap', 'cartridgeClearance', 'visorRimOuter'], { available: Math.max(0, Math.floor(rearBearing * 1000) / 1000), required: bearing });
  const frame = cartridgeRadius * c - openingRadius;
  const gridInput = { ...p, diameter: 2 * cartridgeRadius + p.clearance, rim: frame, openingRadius };
  try { validateParameters(gridInput, { maxDiameter: 200, derivedFrame: true }); }
  catch (error) { if (error.fields) error.fields = error.fields.map(k => k === 'rim' ? 'cartridgeRim' : k); throw error; }
  if (p.hexSize / Math.sqrt(3) > openingRadius * c) fail('error.centralCell', ['hexSize', 'opticalDiameter']);
  if (p.chamferMode === 'auto') p.chamfer = Math.min(0.4, p.skirt - 0.25, p.mountLength / 4);
  range('chamfer', 0, Math.min(3, p.skirt - 0.25));
  if (p.chamfer >= p.mountLength / 2) fail('error.chamferLength', ['chamfer', 'mountLength']);
  const plugRadius = visor ? undefined : pocketRadius + p.retainerInterference / (2 * c);
  if (!visor) {
    if (p.retainerChamfer >= p.retainerLength / 2) fail('error.retainerChamfer', ['retainerChamfer', 'retainerLength']);
    const plugWall = plugRadius * c - supportRadius;
    if (plugWall < 0.5 || p.retainerChamfer > plugWall - 0.25 || p.retainerChamfer * c < p.retainerInterference / 2 + 0.02) fail('error.retainerWall', ['retainerChamfer', 'retainerInterference', 'cartridgeRim', 'cartridgeClearance']);
    if (plugRadius + 0.4 > outer * c) fail('error.retainerBody', ['retainerInterference', 'cartridgeBodyWall', 'opticalDiameter']);
  }
  const supportZ = p.calculation === 'legacy' ? (visor ? -p.cartridgeAxialPlay / 2 : -p.cartridgeSeat) : 0;
  const seatTop = visor ? supportZ : supportZ + p.cartridgeSeat;
  const ringStart = visor ? supportZ + p.cartridgeAxialPlay / 2 : seatTop, gridStart = ringStart + p.gridStandOff;
  const lipZ = supportZ + p.gridStandOff + p.height + p.cartridgeAxialPlay, retainerZ = gridStart + p.height + p.cartridgeAxialPlay;
  const bodyFront = retainerZ + p.retainerLength, maxZ = visor ? lipZ + p.frameDepth : bodyFront + p.retainerThickness;
  p.lensKnown = p.lensRecess !== null; p.lensDistance = p.lensKnown ? p.lensRecess - supportZ : 15;
  if (p.lensKnown && p.lensRecess + p.gridStandOff <= 0) fail('error.cartridgeLens', ['lensRecess', 'gridStandOff']);
  Object.assign(p, automaticMark({ height: p.height, radius: outer, openingRadius: pocketRadius, cos: c }));
  return { p, cos: c, fitEntrance: p.diameter + p.clearance, fitEnd: p.diameter + p.clearance,
    innerAt: () => inner, outerAt: () => outer, gridInput, openingRadius, opticalFree: 2 * openingRadius * c,
    shiftedOpticalFree: 2 * (openingRadius * c - drift), cartridgeRadius, pocketRadius, drift, supportRadius, plugRadius,
    bodyRadius: outer, supportZ, minZ: supportZ - p.mountLength, maxZ, seatTop, ringStart, gridStart, lipZ, retainerZ, bodyFront, frameActual: frame };
}
