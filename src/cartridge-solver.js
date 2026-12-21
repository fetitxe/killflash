import { dimensions as check, ParameterError } from './validation.js';
import { validateParameters } from './geometry.js';
import { automaticMark } from './branding.js';
import { extendedRing } from './designs.js';
import { plugBearings } from './cartridge-config.js';
import { femaleDepth } from './thread.js';
import { entryChamfer, mountProfile } from './mount-profile.js';
import { solveSleeveRibs, withRibs } from './sleeve-ribs.js';
import { sizeSlots, validateSlots } from './slotted.js';

// The rear bore circumscribes the grid clipping polygon. Its apothem is R.
// Measure the actual ring wall between parallel flats of the two polygons.
function solveExtendedRing(p, c, pocketRadius, cartridgeRadius, drift, sleevePlay, fail) {
  const outerFlat = cartridgeRadius * c, custom = p.openingMode === 'custom';
  const sizing = custom ? 'opticalDiameter' : 'cartridgeRim';
  const R = custom ? p.opticalDiameter / (2 * c) : outerFlat - p.cartridgeRim;
  const thickness = outerFlat - R;
  if (!(R > 0 && thickness > 0))
    fail('error.ringSize', [sizing, 'cartDiameter', 'diameter', ...(p.construction === 'visor' ? ['visorRimOuter'] : [])]);
  if (custom) p.cartridgeRim = thickness;
  else p.opticalDiameter = 2 * R * c;
  if (p.construction === 'retainer') return { openingRadius: R, frame: p.cartridgeRim, shift: drift + sleevePlay };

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
  const opticDrift = p.mode === 'sleeve' ? sleevePlay : p.clearance / (2 * c);
  const fits = p.mode === 'sleeve' ? ['innerFit', 'outerFit'] : ['clearance'];
  if (p.visorRimOuter / 2 - opticDrift <= pocketRadius)
    fail('error.bodyStopPlay', [...fits, 'cartridgeOverlap', 'visorRimOuter', 'cartDiameter']);
  const shift = drift + opticDrift;
  const rear = outerFlat - Math.max(R / c, p.visorRimOpening / 2 + shift);
  checkBearing(rear, 'error.cartridgeBearingWidth',
    ['visorRimOpening', 'cartridgeOverlap', 'cartridgeClearance', ...fits, 'visorRimOuter', 'cartDiameter', sizing]);
  return { openingRadius: R, frame: p.cartridgeRim, shift };
}

// A nominal fit at the final position is insufficient. During axial assembly
// the leading end crosses every section up to its seat. On a linear taper
// the two ends of the entry bevel bound the limiting rigid section.
function checkPath(p, profile, fail) {
  const { cos, outerAt, innerAt } = profile;
  const rear = -p.mountLength, after = rear + p.chamfer;
  if (Math.min(innerAt(rear), innerAt(0)) <= 0)
    fail('error.skirtBore', ['skirt', 'diameter', 'diameterEnd', 'clearance']);
  if (p.mode === 'insert') {
    const tip = 2 * Math.max(outerAt(rear) - p.chamfer, outerAt(after));
    if (tip > p.diameter + 1e-8)
      fail('error.insertCartPath', ['diameterEnd', 'diameter', 'clearance', 'chamfer'], { tip, mouth: p.diameter });
  } else if (p.shape === 'cone') {
    const mouth = 2 * cos * Math.min(innerAt(rear) + p.chamfer, innerAt(after));
    if (p.diameterEnd - 2 * femaleDepth(p) > mouth + 1e-8)
      fail('error.outerCartPath', ['diameterEnd', 'diameter', 'clearance', 'chamfer', 'innerFit', 'outerFit'], { mouth });
  }
}

/** Resolve physical fits first, then the grid inside the fixed cartridge. */
export function solveCartridge(p) {
  const fail = (code, fields, params) => { throw new ParameterError(code, fields, params); };
  const visor = p.construction === 'visor', extended = extendedRing(p);
  const sleeve = p.mode === 'sleeve', slotted = p.mode === 'slotted';
  const insert = p.mode === 'insert', cone = p.shape === 'cone', recessed = insert && visor;
  if ((cone || insert) && (!extended || p.schemaVersion !== 5)) fail('error.cartridgeMode', ['design', 'shape', 'stop']);
  if (!['cylinder', 'cone'].includes(p.shape) || (!insert && !sleeve && !slotted && p.mode !== 'outer') || p.stop !== 'none') fail('error.cartridgeMode', ['design', 'shape', 'stop']);
  if ((sleeve || slotted) && (!extended || p.schemaVersion !== 5)) fail('error.adapterLegacy', ['retention']);
  check(p, 'diameter hexSize wall height mountLength skirt cartridgeOverlap');
  if (!recessed) check(p, 'cartridgeBodyWall');
  if (cone) check(p, 'diameterEnd');
  const faceDiameter = (cone ? p.diameterEnd : p.diameter) - 2 * femaleDepth(p);
  if (insert && !visor) check(p, 'flangeWidth');
  if (!sleeve) check(p, 'clearance', 'nonnegative');
  check(p, 'gridStandOff cartridgeClearance cartridgeAxialPlay', 'nonnegative');
  if (!extended || p.openingMode === 'auto') check(p, 'cartridgeRim');
  if (![96, 192, 384].includes(p.segments)) fail('error.segments', ['segments']);
  if (!['clip', 'close'].includes(p.perimeterPolicy)) fail('error.perimeter', ['perimeterPolicy']);
  if (p.perimeterPolicy === 'close') check(p, 'residualWidth', 'nonnegative');
  if (!['auto', 'fixed'].includes(p.cartSizing)) fail('error.choice', ['cartSizing'], { field: 'cartSizing' });
  p.chamfer = entryChamfer(p);
  check(p, 'chamfer', 'nonnegative');
  const profile = mountProfile(p, femaleDepth(p));
  if (p.chamfer >= p.skirt) fail('error.chamferWall', ['chamfer', 'skirt']);
  if (p.chamfer >= p.mountLength) fail('error.chamferLength', ['chamfer', 'mountLength']);
  if (insert || cone) checkPath(p, profile, fail);
  if (slotted) {
    sizeSlots(p);
    validateSlots(p, profile);
  }
  const c = profile.cos, inner = profile.innerAt(0), rear = -p.mountLength;
  const narrow = Math.min(inner, profile.innerAt(rear));
  const outer = profile.outerAt(0) + (insert && !visor ? p.flangeWidth : 0);
  if (insert && !visor && outer * c <= p.diameter / 2)
    fail('error.ringFlangeReach', ['flangeWidth', 'clearance', 'diameter'], { diameter: p.diameter });
  const ribs = withRibs(p) ? solveSleeveRibs(p, p, c, profile.sleeveInnerEntrance, profile.sleeveInnerEnd) : null;
  // On a reverse taper the largest end crosses the mouth first. Use the
  // minimum bore along the bevel, smooth wall and sampled rib profiles.
  let sleeveTransit = 0;
  if (sleeve && cone && faceDiameter > p.diameter) {
    const rise = (faceDiameter - p.diameter) / p.mountLength;
    const bevelEnd = Math.max(0, p.chamfer - (p.sleeveLip ? p.lipThickness : 0));
    const sleeveMouth = Math.min(profile.sleeveInnerEntrance + 2 * p.chamfer * c,
      profile.sleeveInnerEntrance + rise * bevelEnd, ribs?.dimensions.minimum ?? Infinity);
    const skirtMouth = profile.fitEntrance + Math.min(2 * c, rise) * p.chamfer;
    const sleeveTip = profile.sleeveOuterEnd - rise * p.sleeveFrontGap;
    sleeveTransit = Math.max(0, faceDiameter - sleeveMouth, sleeveTip - skirtMouth);
    if (sleeveTransit > 1e-8 && !p.interference)
      fail('error.sleeveTransit', ['interference', 'diameterEnd', 'diameter', 'innerFit', 'outerFit'], { amount: sleeveTransit });
  }
  // Only free diametral gaps contribute to the nominal radial offset.
  // Do not assume that ribs centre the optic or that interference cancels play.
  const sleevePlay = sleeve ? (Math.max(0, p.innerFit) + Math.max(0, p.outerFit)) / (2 * c) : 0;
  if (sleeve && profile.fitEntrance <= p.diameter)
    fail('error.sleeveRigidBore', ['sleeveThickness', 'innerFit', 'outerFit']);
  const gap = p.cartridgeClearance, bearing = p.cartridgeOverlap;
  let pocketRadius;
  if (visor) {
    for (const key of ['visorRimOpening', 'visorRimOuter']) if (p[key] === null || Number.isNaN(p[key])) fail('error.requiredMeasurement', [key], { field: key });
    check(p, 'visorRimOpening visorRimOuter frameDepth');
    if (p.visorRimOuter > faceDiameter || p.visorRimOpening >= p.visorRimOuter)
      fail(cone ? 'error.cartConeFace' : 'error.frontSurface', ['visorRimOpening', 'visorRimOuter', cone ? 'diameterEnd' : 'diameter']);
    const r = p.visorRimOpening / 2, k = 2 * c * c - 1;
    pocketRadius = recessed ? Math.min(narrow, p.visorRimOuter / 2 - bearing, (profile.outerAt(rear) - p.chamfer) * c - bearing)
      : extended || p.calculation === 'housing'
      ? Math.min(inner, outer * c - p.cartridgeBodyWall, p.visorRimOuter / 2 - bearing)
      : Math.max(r + p.cartridgeRim, (r + bearing + gap * c) / k, (r / c + bearing + gap * c) / k);
  } else {
    check(p, 'cartridgeSeat retainerThickness retainerLength retainerInterference retainerChamfer');
    // Keep the front pocket independent of the thickness of the rear liner.
    pocketRadius = Math.min(sleeve ? faceDiameter / (2 * c) : insert ? narrow : inner, outer * c - p.cartridgeBodyWall);
  }
  if (p.cartSizing === 'fixed') { check(p, 'cartDiameter'); pocketRadius = (p.cartDiameter / 2 + gap / 2) / c; }
  if (recessed && (pocketRadius > narrow + 1e-8 || pocketRadius + bearing > (profile.outerAt(rear) - p.chamfer) * c + 1e-8))
    fail('error.recessWall', ['cartDiameter', 'skirt', 'cartridgeOverlap', 'clearance', 'chamfer', 'diameterEnd', 'diameter']);
  if ((!recessed && pocketRadius + p.cartridgeBodyWall > outer * c + 1e-8)
    || (visor && pocketRadius > p.visorRimOuter / 2 - bearing + 1e-8)) fail('error.bearingSpace', ['visorRimOuter', 'visorRimOpening', 'cartridgeRim', 'cartridgeOverlap', 'cartridgeClearance', 'cartDiameter', 'cartridgeBodyWall']);
  const cartridgeRadius = pocketRadius * c - gap / 2, drift = pocketRadius - cartridgeRadius * c;
  let openingRadius, frame, shift = drift;
  if (extended) {
    ({ openingRadius, frame, shift } = solveExtendedRing(p, c, pocketRadius, cartridgeRadius, drift, sleevePlay, fail));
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
  const clearance = sleeve ? 0 : p.clearance;
  const gridInput = { ...p, clearance, diameter: 2 * cartridgeRadius + clearance, rim: frame, openingRadius };
  try { validateParameters(gridInput); }
  catch (error) { if (error.fields) error.fields = error.fields.map(k => k === 'rim' ? 'cartridgeRim' : k); throw error; }
  if (p.hexSize / Math.sqrt(3) > openingRadius * c) fail('error.centralCell', ['hexSize', 'opticalDiameter', 'cartridgeRim']);
  if ((insert || cone) && !recessed && openingRadius > narrow * c + 1e-7)
    fail('error.cartPassage', ['opticalDiameter', 'cartridgeRim', 'cartDiameter', 'skirt', 'diameterEnd', 'diameter']);
  if (cone && !insert && !visor && supportRadius >= faceDiameter / 2)
    fail('error.coneSeat', ['diameterEnd', 'cartDiameter', 'cartridgeRim', 'opticalDiameter', 'clearance']);
  const plugRadius = visor ? undefined : pocketRadius + p.retainerInterference / (2 * c);
  if (!visor && extended && supportRadius > inner + 1e-8)
    fail('error.seatOpening', [p.openingMode === 'custom' ? 'opticalDiameter' : 'cartridgeRim', 'cartDiameter', 'diameter']);
  const bearings = visor ? {} : plugBearings(p, c, { cartridgeRadius, drift, supportRadius, plugRadius, bodyRadius: outer });
  const supportZ = recessed ? rear : p.calculation === 'legacy' ? (visor ? -p.cartridgeAxialPlay / 2 : -p.cartridgeSeat) : 0;
  const seatTop = visor ? supportZ : supportZ + p.cartridgeSeat;
  const ringStart = visor ? supportZ + p.cartridgeAxialPlay / 2 : seatTop, gridStart = ringStart + p.gridStandOff;
  if (p.gridStandOff > 0 && Math.fround(gridStart) === Math.fround(ringStart))
    fail('error.coordinatePrecision', ['gridStandOff'], { field: 'gridStandOff' });
  const lipZ = supportZ + p.gridStandOff + p.height + p.cartridgeAxialPlay, retainerZ = gridStart + p.height + p.cartridgeAxialPlay;
  const bodyFront = retainerZ + p.retainerLength, maxZ = visor ? Math.max(0, lipZ + p.frameDepth) : bodyFront + p.retainerThickness;
  p.lensKnown = p.lensRecess !== null; p.lensDistance = p.lensKnown ? p.lensRecess - supportZ : 15;
  if (p.lensKnown && p.lensRecess + p.gridStandOff + (visor ? 0 : p.cartridgeSeat) <= 0)
    fail('error.cartridgeLens', ['lensRecess', 'gridStandOff']);
  Object.assign(p, automaticMark({ height: p.height, radius: outer, openingRadius: pocketRadius, cos: c }));
  const gridDiameter = 2 * openingRadius * c;
  const opticalFree = extended && visor ? Math.min(gridDiameter, p.visorRimOpening) : gridDiameter;
  if (sleeve) {
    const sleeveFront = profile.sleeveInnerEnd + (profile.sleeveInnerEntrance - profile.sleeveInnerEnd) * p.sleeveFrontGap / p.mountLength;
    const bore = Math.min(profile.sleeveInnerEntrance, sleeveFront, ribs?.dimensions.minimum ?? Infinity);
    if (bore * c < opticalFree - 1e-7)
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
    ...bearings, bodyRadius: outer, supportZ, minZ: recessed ? rear : supportZ - p.mountLength, maxZ, seatTop, ringStart, gridStart, lipZ, retainerZ, bodyFront, frameActual: frame };
}
