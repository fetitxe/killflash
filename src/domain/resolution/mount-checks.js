/** @import { Work, Plan, Profile, Ribs, Checks } from './types.js' */
import { quiet } from './limits.js';
import { ParameterError, required } from './validation.js';
import { femaleDepth, threaded } from './thread.js';
import { opticEnd } from './mount-profile.js';

// An externally threaded optic only has a continuous face within its minor diameter.
/** @param {Work} p */
export const faceLimit = p => opticEnd(p) - 2 * femaleDepth(p);

/** @param {Work} p */
export function lensDatum(p) {
  if (p.construction === 'integral') return p.stop === 'none' ? 0 : -p.stopPosition;
  if (p.mode === 'insert' && p.construction === 'visor') return -p.mountLength;
  if (p.calculation !== 'legacy') return 0;
  return p.construction === 'visor' ? -p.cartridgeAxialPlay / 2 : -p.cartridgeSeat;
}

// Positive travel runs from the free end (-L) to the bearing plane (-P).
// A1/A2 are planes of the optic, not diameters of the printed skirt.
/** @param {Work} p */
export function seatDiameter(p) {
  if (p.shape !== 'cone') return p.diameter;
  const offset = p.stop === 'none' ? 0 : p.stopPosition;
  const u = p.mode === 'insert' ? offset / p.mountLength : 1 - offset / p.mountLength;
  return p.diameter + (p.diameterEnd - p.diameter) * u;
}

// A sleeve may end before Z=0. Only its actual profile can limit the bore.
// Between these nodes the meridian (including each sampled rib) is linear.
/** @param {Work} p @param {Pick<Profile,'sleeveInnerEntrance'|'sleeveInnerEnd'|'cos'>} profile @param {Ribs} ribs */
export function sleeveLimits(p, profile, ribs) {
  const { cos } = profile;
  const a = required(profile.sleeveInnerEntrance), b = required(profile.sleeveInnerEnd);
  const slope = (b - a) / p.mountLength;
  const bevel = Math.max(0, p.chamfer - (p.sleeveLip ? p.lipThickness : 0));
  const front = a + slope * (p.mountLength - p.sleeveFrontGap);
  const minimum = Math.min(a + 2 * bevel * cos, a + slope * bevel, front, ribs?.dimensions.minimum ?? Infinity);
  return { front, minimum };
}

// For a linear taper, the limiting section during assembly and withdrawal
// is at one of the two ends of the entry bevel. A ring or slot cannot make
// the rigid wall disappear. Threaded surfaces use screw motion in solveThread.
/** @param {Work} p @param {Profile} profile @param {Ribs} ribs @param {Checks} [ctx] */
export function checkEntry(p, profile, ribs, ctx = quiet) {
  const { outside } = ctx;
  if (!p.mountLength || threaded(p)) return 0;
  const { cos, outerAt, innerAt } = profile;
  const sleeve = p.mode === 'sleeve';
  if (sleeve && outside('sleeveThickness', p.sleeveThickness, '>', -(p.innerFit + p.outerFit) / 2, profile.fitEntrance <= p.diameter))
    throw new ParameterError('error.sleeveRigidBore', ['sleeveThickness', 'innerFit', 'outerFit']);
  if (p.shape !== 'cone' || p.diameterEnd <= p.diameter) return 0;
  const rear = -p.mountLength, after = rear + p.chamfer;
  const diameter = seatDiameter(p), stopped = p.stop !== 'none';
  const fields = ['diameterEnd', 'diameter', ...(stopped ? ['stopPosition'] : []),
    ...(sleeve ? ['sleeveThickness', 'innerFit', 'outerFit'] : ['clearance']), 'chamfer'];
  if (p.mode === 'insert') {
    const tip = 2 * Math.max(outerAt(rear) - p.chamfer, outerAt(after));
    if (outside('diameterEnd', tip, '≤', diameter, tip > diameter + 1e-8, 'tip'))
      throw new ParameterError(stopped ? 'error.insertRingEntry' : 'error.insertCartPath', fields,
        stopped ? { tip, diameter } : { tip, mouth: diameter });
    return 0;
  }
  const entry = 2 * cos * Math.min(innerAt(rear) + p.chamfer, innerAt(after));
  if (outside('diameterEnd', diameter, '≤', entry, diameter > entry + 1e-8, 'entry'))
    throw new ParameterError(stopped ? 'error.ringEntry' : 'error.outerCartPath', fields,
      stopped ? { frontDiameter: diameter, entry } : { mouth: entry });
  if (!sleeve) return 0;
  const { front, minimum } = sleeveLimits(p, profile, ribs);
  const amount = Math.max(0, diameter - minimum, front + 2 * p.sleeveThickness - entry);
  if (amount > 1e-8 && !p.interference)
    throw new ParameterError('error.sleeveTransit', ['interference', ...fields, 'sleeveFrontGap', 'ribHeight'], { amount });
  return amount;
}

// The hole of a shoulder is measured across flats. Its vertices must also
// be inside the optic's continuous face. A flange has the converse condition.
/** @param {Plan} d @param {Checks} [ctx] */
export function checkBearing(d, ctx = quiet) {
  const { outside } = ctx;
  const { p, cos } = d;
  const plug = p.construction === 'retainer';
  const diameter = seatDiameter(p);
  if (p.stop === 'flange' || (p.mode === 'insert' && plug)) {
    const z = plug ? 0 : -p.stopPosition;
    const required = diameter + (p.retention === 'threaded' ? 2 * p.threadDepth : 0);
    if (outside('flangeWidth', p.flangeWidth, '>', required / (2 * cos) - d.outerAt(z),
        2 * (d.outerAt(z) + p.flangeWidth) * cos <= required))
      throw new ParameterError(threaded(p) ? 'error.threadFlange' : 'error.ringFlangeReach',
        ['flangeWidth', 'clearance', 'segments', ...(threaded(p) ? ['threadDepth'] : [])], { diameter: required });
  }
  const face = diameter - 2 * femaleDepth(p);
  if (p.stop === 'shoulder' && outside('stopOpening', p.stopOpening, '<', face * cos, p.stopOpening / cos >= face))
    throw new ParameterError(threaded(p) ? 'error.threadShoulder' : 'error.ringStopOpening',
      ['stopOpening', 'shoulderSizing', 'clearance', 'stopPosition', 'opticalDiameter', ...(threaded(p) ? ['threadDepth'] : [])]);
  if (plug && p.mode !== 'insert' && outside('cartridgeRim', 2 * required(d.supportRadius), '<', face, undefined, 'seat'))
    throw new ParameterError(threaded(p) ? 'error.threadSeat' : 'error.plugFace',
      ['cartridgeRim', 'opticalDiameter', 'cartDiameter', 'diameter', 'diameterEnd', 'clearance', ...(threaded(p) ? ['threadDepth'] : [])]);
}

/** @param {Plan} d */
export function lensClearance(d) {
  const { p } = d;
  if (!p.lensKnown) return null;
  const rearPlay = p.construction === 'visor' ? p.cartridgeAxialPlay / 2 : 0;
  // Use assembled Z throughout, including recessed cartridges and legacy origins.
  const gridGap = (d.gridStart ?? 0) - rearPlay + required(p.lensDistance);
  const tipGap = p.mode === 'insert' && p.mountLength ? required(p.lensDistance) - p.mountLength : null;
  return { gridGap, tipGap };
}

// Check the two actual coordinates, not the size in isolation. A positive
// distance can disappear when added to a much larger radius or Z offset.
/** @param {Plan} d */
export function checkPrecision(d) {
  const { p, cos } = d;
  /** @param {string} field @param {number} a @param {number} b */
  const distinct = (field, a, b) => {
    if (!Number.isFinite(Math.fround(a)) || !Number.isFinite(Math.fround(b)) || Math.fround(a) === Math.fround(b))
      throw new ParameterError('error.coordinatePrecision', [field], { field });
  };
  const rear = d.minZ ?? -p.mountLength;
  const grid = d.gridStart ?? 0;
  distinct('height', grid, grid + p.height);
  if (p.chamfer) distinct('chamfer', rear, rear + p.chamfer);
  if (p.stop !== 'none') {
    distinct('stopThickness', -p.stopPosition, -p.stopPosition + p.stopThickness);
    if (p.stop === 'shoulder') distinct('stopOpening', p.stopOpening / (2 * cos), d.innerAt(-p.stopPosition));
  }
  if (p.mode === 'slotted') {
    const z = rear + p.clampPosition;
    distinct('slotLength', rear, rear + p.slotLength);
    distinct('slotWidth', rear + p.slotLength, rear + p.slotLength - p.slotWidth / 2);
    distinct('clampWidth', z, z + p.clampWidth);
    if (p.clampRecess) {
      const radius = d.outerAt(z + p.clampWidth / 2);
      distinct('clampRecess', radius, radius - p.clampRecess);
    }
  }
  if (p.mode === 'sleeve') {
    const r = required(d.sleeveInnerEntrance) / (2 * cos);
    distinct('sleeveThickness', r, r + p.sleeveThickness / cos);
    if (p.sleeveLip) distinct('lipThickness', rear, rear - p.lipThickness);
  }
  if (p.construction === 'integral') {
    if (p.frameDepth) distinct('frameDepth', p.height, p.height + p.frameDepth);
    return;
  }
  if (p.cartridgeClearance) distinct('cartridgeClearance', required(d.pocketRadius) * cos, required(d.cartridgeRadius));
  if (p.construction === 'visor') {
    distinct('frameDepth', required(d.lipZ), required(d.lipZ) + p.frameDepth);
    if (p.cartridgeAxialPlay) {
      distinct('cartridgeAxialPlay', required(d.supportZ), d.ringStart ?? 0);
      distinct('cartridgeAxialPlay', grid + p.height, required(d.lipZ));
    }
  } else {
    if (p.cartridgeAxialPlay) distinct('cartridgeAxialPlay', grid + p.height, required(d.retainerZ));
    distinct('retainerInterference', required(d.pocketRadius), required(d.plugRadius));
    distinct('retainerChamfer', required(d.retainerZ), required(d.retainerZ) + p.retainerChamfer);
    distinct('retainerLength', required(d.retainerZ) + p.retainerChamfer, required(d.bodyFront));
    distinct('retainerThickness', required(d.bodyFront), required(d.maxZ));
  }
}
