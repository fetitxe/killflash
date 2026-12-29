/** @import { Plan, Checks } from './types.js' */
import { quiet } from './limits.js';
import { ParameterError, required as present } from './validation.js';
import { O_RING_DEFAULTS } from '../defaults.js';
import { supportsORings, withORings, needsRingStop, ringStopError } from '../options.js';

export { O_RING_DEFAULTS };
export { supportsORings, withORings, needsRingStop, ringStopError };

// An automatic ID is also the largest allowed catalogue ID. Keep the
// displayed limit on the usable side without rounding the geometry itself.
/** @param {number} value */
export const ringIDLimit = value => Math.floor((value + 1e-10) * 1e6) / 1e6;

// An external ring stretches over its seat before being squeezed in the bore.
// Conserve torus volume with a circular cord t at that stage. With remaining
// fraction q, the seat diameter is A-2qt. The equation is increasing on the
// physical interval 0 < t <= d, 2qt < A.
/** @param {number} A @param {number} d @param {number} q @param {number|null} requested @param {['oRingID'|'oRingSecondID', ...string[]]} fields @param {Checks} [ctx] */
function externalFit(A, d, q, requested, fields, ctx = quiet) {
  const { outside } = ctx;
  const nominal = A - 2 * q * d;
  const id = requested ?? nominal;
  if (outside('oRingSection', d, '<', A / (2 * q), nominal <= 0)) throw new ParameterError('error.insertRingCore', fields);
  if (outside(fields[0], id, '≤', nominal, id > nominal + 1e-9))
    throw new ParameterError('error.insertRingLoose', fields, { max: ringIDLimit(nominal) });
  let t = d;
  if (id < nominal) {
    let lo = 0, hi = d;
    for (let i = 0; i < 54; i++) {
      const mid = (lo + hi) / 2;
      if (mid * mid * (A + (1 - 2 * q) * mid) < d * d * (id + d)) lo = mid;
      else hi = mid;
    }
    t = (lo + hi) / 2;
  }
  const h = q * t, seat = A - 2 * h;
  return { id, h, seat, stretch: 100 * Math.max(0, seat / id - 1), cord: t };
}

/** @param {number} A @param {number} d @param {number} q @param {number|null} requested @param {['oRingID'|'oRingSecondID', ...string[]]} fields @param {Checks} [ctx] */
function internalFit(A, d, q, requested, fields, ctx = quiet) {
  const { outside } = ctx;
  const h = d * q, id = requested ?? A;
  const passage = A - 2 * (d - h);
  if (outside('oRingSection', d, '<', A / (2 * (1 - q)), passage <= 0))
    throw new ParameterError('error.ringPassage', ['oRingSqueeze', 'oRingSection', 'diameter']);
  if (outside(fields[0], id, '≤', A, id > A + 1e-9) ||
      outside(fields[0], id, '≥', passage, id < passage - 1e-9))
    throw new ParameterError('error.ringDiameter', fields, { min: Math.ceil((passage - 1e-10) * 1e6) / 1e6, max: ringIDLimit(A) });
  return { id, h, passage };
}

// X starts at the end that enters first on an insert, or at the rear
// opening on a sleeve. Both run towards +Z. A1/A2 run oppositely on inserts.
/** @param {Plan} d @param {Checks} [ctx] */
export function solveORings({ p, cos: c, innerAt, outerAt, openingRadius, minZ = -p.mountLength, cartridgeRadius }, ctx = quiet) {
  const { outside, guide, dimensions: check } = ctx;
  if (!withORings(p)) return null;
  const external = p.mode === 'insert', onRim = external && !p.mountLength;
  if (needsRingStop(p)) throw new ParameterError(ringStopError(p), ['stop', 'oRingCount', 'shape']);
  const count = p.oRingCount === 'two' ? 2 : 1;
  const cone = p.shape === 'cone', stopped = p.stop !== 'none';
  const span = onRim ? p.height : p.mountLength - (stopped ? p.stopPosition : 0);
  // The clamp band ends in the straight part of the slots. The full slot
  // length includes the round tip. Only the uninterrupted wall beyond it
  // can carry a groove, even if the configured minimum bridge is smaller.
  const slotted = p.mode === 'slotted';
  const lower = slotted ? p.slotLength : p.chamfer;
  const length = span - lower;
  const supportFields = stopped ? ['stopPosition'] : [];
  const zoneFields = slotted
    ? [...(p.slotSizing === 'auto' ? ['bridge'] : ['slotLength', 'mountLength']), ...supportFields]
    : [onRim ? 'height' : 'mountLength', ...supportFields, 'chamfer'];
  if (slotted && Math.fround(minZ + lower) >= Math.fround(minZ + span))
    throw new ParameterError('error.slotRingBlocked', zoneFields);
  const initial = cone && external ? p.diameterEnd : p.diameter;
  const slope = cone ? (external ? -1 : 1) * (p.diameterEnd - p.diameter) / (2 * p.mountLength) : 0;
  /** @param {number} x */
  const diameterAt = x => initial + 2 * slope * x;
  check(p, 'oRingSection oRingSqueeze');
  if (outside('oRingSqueeze', p.oRingSqueeze, '<', 100)) throw new ParameterError('error.ringSqueeze', ['oRingSqueeze']);
  const d = p.oRingSection, q = 1 - p.oRingSqueeze / 100;
  const fitRing = external ? externalFit : internalFit;
  const seats = [];
  for (let i = 0; i < count; i++) {
    const key = i ? 'oRingSecondPosition' : 'oRingPosition';
    const idKey = cone && i ? 'oRingSecondID' : 'oRingID';
    if (p[key] !== null) check(p, key);
    if (p[idKey] !== null) check(p, idKey);
    // Quarter points allow two identical grooves even on short continuous bands.
    const offset = external || slotted ? length * (2 * i + 1) / (2 * count) : length * (i + 1) / (count + 1);
    const x = p[key] ?? lower + offset;
    const z = minZ + x;
    if (outside(key, x, '>', lower) || outside(key, x, '<', span))
      throw new ParameterError(external ? 'error.insertRingCentre' : 'error.ringCentre', [key, ...zoneFields], { start: lower, end: span });
    const diameter = diameterAt(x);
    /** @type {['oRingID'|'oRingSecondID', ...string[]]} */
    const idFields = [idKey, 'oRingSection', 'oRingSqueeze', 'diameter', ...(cone ? [key, 'diameterEnd'] : [])];
    const fit = fitRing(diameter, d, q, p[idKey], idFields, ctx);
    const { id, h } = fit, depth = h - p.clearance / 2;
    if (outside('clearance', p.clearance, '<', 2 * h, depth <= 0)) throw new ParameterError('error.ringDepth', ['clearance', 'oRingSection', 'oRingSqueeze', idKey]);

    // A radially sheared ellipse follows the cone. Its area and centroid
    // are unchanged by shear, so the same torus volume relation applies.
    const meanDiameter = diameter + (external ? -h : h);
    const width = d * d * (id + d) / (h * meanDiameter);
    const start = z - width / 2, end = z + width / 2;
    seats.push({ x, z, diameter, ...fit, meanDiameter, depth, width, start, end });
  }

  // On a taper the two widths may differ. Diagnose insufficient room
  // separately from a misplaced centre, without changing slot length.
  const required = seats.reduce((sum, g) => sum + g.width, 0);
  if (slotted && outside('oRingSection', required, '<', length, length <= required, 'grooves')) {
    const code = p.slotSizing === 'auto' ? 'error.slotRingBridge' : 'error.slotRingLength';
    throw new ParameterError(code, [...zoneFields, 'oRingSection'], { available: length, required });
  }
  const first = present(seats[0]);
  const grooves = seats.map((groove, i) => {
    const { start, end, depth, width } = groove;
    const key = i ? 'oRingSecondPosition' : 'oRingPosition';
    const rangeFields = [key, ...zoneFields, 'oRingSection', 'oRingSqueeze'];
    if (outside(key, groove.x, '>', lower + width / 2, Math.fround(start) <= Math.fround(minZ + lower)) ||
        outside(key, groove.x, '<', span - width / 2, Math.fround(end) >= Math.fround(minZ + span)) ||
        Math.fround(start) >= Math.fround(end)) {
      if (slotted) throw new ParameterError('error.slotRingPosition', rangeFields, { width, start: lower, end: span });
      throw new ParameterError(external ? 'error.insertRingPosition' : 'error.ringPosition', rangeFields, { width });
    }
    if (i) guide('oRingPosition', first.x, '<', groove.x - (first.width + width) / 2);
    if (i && outside(key, groove.x, '>', first.x + (first.width + width) / 2,
        Math.fround(start) <= Math.fround(first.end)))
      throw new ParameterError('error.ringSpacing', [key, 'oRingPosition', ...rangeFields],
        { width: (first.width + width) / 2 });

    // Linear walls: checking the two edges covers the entire groove.
    /** @param {number} at */
    const edge = at => {
      const surface = external ? outerAt(at) : innerAt(at);
      const root = surface + (external ? -depth : depth / c);
      if (Math.fround(root) === Math.fround(surface))
        throw new ParameterError('error.ringDepth', ['clearance', 'oRingSection', 'oRingSqueeze', cone && i ? 'oRingSecondID' : 'oRingID']);
      // The grid cutout is bounded by its circumcircle. Extension walls
      // share polygon phase, so the distance between flats is sufficient.
      const inner = external ? (onRim ? openingRadius : innerAt(at) * c) : root * c;
      const outer = external ? root * c : outerAt(at) * c;
      if (outside('oRingSection', outer - inner, '>', 0, Math.fround(outer) <= Math.fround(inner), 'wall')) {
        const field = onRim ? (p.openingMode === 'custom' ? 'opticalDiameter' : 'rim') : 'skirt';
        const code = onRim ? 'error.ringRim' : external ? 'error.insertRingWall' : 'error.ringWall';
        throw new ParameterError(code, [field, 'oRingSection', 'oRingSqueeze', 'clearance']);
      }
      return { surface, root, wall: outer - inner };
    };
    const a = edge(start), b = edge(end);
    return { ...groove, edges: [a, b], wall: Math.min(a.wall, b.wall) };
  });
  // Axial lands outside the grooves and, for two rings, between them.
  const lands = [first.start - (minZ + lower), minZ + span - present(grooves.at(-1)).end];
  if (count === 2) lands.splice(1, 0, present(grooves[1]).start - first.end);
  const passage = external ? null : Math.min(...grooves.map(g => 'passage' in g ? g.passage : Infinity));
  return { count, grooves, slope, lower, span, lands, external, onRim, h: first.h, depth: first.depth, passage,
    wall: Math.min(...grooves.map(g => g.wall)),
    cartridgeFirst: passage !== null && p.construction === 'visor' && passage <= 2 * present(cartridgeRadius) };
}
