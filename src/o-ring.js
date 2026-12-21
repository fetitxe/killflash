import { dimensions as check, ParameterError } from './validation.js';

export const O_RING_DEFAULTS = Object.freeze({
  oRingCount: 'none', oRingID: null, oRingSecondID: null, oRingSection: 1, oRingSqueeze: 15,
  oRingPosition: null, oRingSecondPosition: null,
});
export const supportsORings = p => ['outer', 'insert', 'slotted'].includes(p.mode);
export const withORings = p => supportsORings(p) && ['one', 'two'].includes(p.oRingCount);
export const needsRingStop = p => supportsORings(p) && p.shape === 'cone' && p.construction === 'integral'
  && p.stop !== (p.mode === 'insert' ? 'flange' : 'shoulder');
export const ringStopError = p => p.mode === 'insert' ? 'error.ringFlange'
  : p.mode === 'slotted' ? 'error.slotRingShoulder' : 'error.ringShoulder';

// An automatic ID is also the largest allowed catalogue ID. Keep the
// displayed limit on the usable side without rounding the geometry itself.
export const ringIDLimit = value => Math.floor((value + 1e-10) * 1e6) / 1e6;

// An external ring stretches over its seat before being squeezed in the bore.
// Conserve torus volume with a circular cord t at that stage. With remaining
// fraction q, the seat diameter is A-2qt. The equation is increasing on the
// physical interval 0 < t <= d, 2qt < A.
function externalFit(A, d, q, requested, fields) {
  const nominal = A - 2 * q * d;
  const id = requested ?? nominal;
  if (nominal <= 0) throw new ParameterError('error.insertRingCore', fields);
  if (id > nominal + 1e-9)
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

function internalFit(A, d, q, requested, fields) {
  const h = d * q, id = requested ?? A;
  const passage = A - 2 * (d - h);
  if (passage <= 0)
    throw new ParameterError('error.ringPassage', ['oRingSqueeze', 'oRingSection', 'diameter']);
  if (id > A + 1e-9 || id < passage - 1e-9)
    throw new ParameterError('error.ringDiameter', fields, { min: Math.ceil((passage - 1e-10) * 1e6) / 1e6, max: ringIDLimit(A) });
  return { id, h, passage };
}

// X starts at the end that enters first on an insert, or at the rear
// opening on a sleeve. Both run towards +Z. A1/A2 run oppositely on inserts.
export function solveORings({ p, cos: c, innerAt, outerAt, openingRadius, minZ = -p.mountLength, cartridgeRadius }) {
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
  const diameterAt = x => initial + 2 * slope * x;
  const frontDiameter = diameterAt(span);
  if (external && stopped) {
    const flange = 2 * (outerAt(-p.stopPosition) + p.flangeWidth) * c;
    if (flange <= frontDiameter)
      throw new ParameterError('error.ringFlangeReach', ['flangeWidth', 'clearance', 'segments'], { diameter: frontDiameter });
    const tip = 2 * Math.max(outerAt(minZ) - p.chamfer, outerAt(minZ + p.chamfer));
    if (slope < 0 && tip > frontDiameter + 1e-8)
      throw new ParameterError('error.insertRingEntry', ['diameterEnd', 'diameter', 'stopPosition', 'clearance'], { tip, diameter: frontDiameter });
  }
  if (p.stop === 'shoulder' && p.stopOpening >= frontDiameter)
    throw new ParameterError('error.ringStopOpening', ['stopOpening', 'shoulderSizing', 'clearance', 'stopPosition']);
  // A widening cone must pass the narrowest rigid section during insertion.
  if (!external && slope > 0) {
    const entry = 2 * c * Math.min(innerAt(minZ) + p.chamfer, innerAt(minZ + p.chamfer));
    if (frontDiameter > entry + 1e-8)
      throw new ParameterError('error.ringEntry', ['diameterEnd', 'diameter', 'stopPosition', 'clearance'], { frontDiameter, entry });
  }

  check(p, 'oRingSection oRingSqueeze');
  if (p.oRingSqueeze >= 100) throw new ParameterError('error.ringSqueeze', ['oRingSqueeze']);
  const d = p.oRingSection, q = 1 - p.oRingSqueeze / 100;
  const fitRing = external ? externalFit : internalFit;
  const grooves = [];
  for (let i = 0; i < count; i++) {
    const key = i ? 'oRingSecondPosition' : 'oRingPosition';
    const idKey = cone && i ? 'oRingSecondID' : 'oRingID';
    if (p[key] !== null) check(p, key);
    if (p[idKey] !== null) check(p, idKey);
    // Quarter points allow two identical grooves even on short continuous bands.
    const offset = external || slotted ? length * (2 * i + 1) / (2 * count) : length * (i + 1) / (count + 1);
    const x = p[key] ?? lower + offset;
    const z = minZ + x;
    if (x <= lower || x >= span)
      throw new ParameterError(external ? 'error.insertRingCentre' : 'error.ringCentre', [key, ...zoneFields], { start: lower, end: span });
    const diameter = diameterAt(x);
    const idFields = [idKey, 'oRingSection', 'oRingSqueeze', 'diameter', ...(cone ? [key, 'diameterEnd'] : [])];
    const fit = fitRing(diameter, d, q, p[idKey], idFields);
    const { id, h } = fit, depth = h - p.clearance / 2;
    if (depth <= 0) throw new ParameterError('error.ringDepth', ['clearance', 'oRingSection', 'oRingSqueeze', idKey]);

    // A radially sheared ellipse follows the cone. Its area and centroid
    // are unchanged by shear, so the same torus volume relation applies.
    const meanDiameter = diameter + (external ? -h : h);
    const width = d * d * (id + d) / (h * meanDiameter);
    const start = z - width / 2, end = z + width / 2;
    grooves.push({ x, z, diameter, ...fit, meanDiameter, depth, width, start, end });
  }

  // On a taper the two widths may differ. Diagnose insufficient room
  // separately from a misplaced centre, without changing slot length.
  const required = grooves.reduce((sum, g) => sum + g.width, 0);
  if (slotted && length <= required) {
    const code = p.slotSizing === 'auto' ? 'error.slotRingBridge' : 'error.slotRingLength';
    throw new ParameterError(code, [...zoneFields, 'oRingSection'], { available: length, required });
  }
  for (const [i, groove] of grooves.entries()) {
    const { start, end, depth, width } = groove;
    const key = i ? 'oRingSecondPosition' : 'oRingPosition';
    const rangeFields = [key, ...zoneFields, 'oRingSection', 'oRingSqueeze'];
    if (Math.fround(start) <= Math.fround(minZ + lower) || Math.fround(end) >= Math.fround(minZ + span)
      || Math.fround(start) >= Math.fround(end)) {
      if (slotted) throw new ParameterError('error.slotRingPosition', rangeFields, { width, start: lower, end: span });
      throw new ParameterError(external ? 'error.insertRingPosition' : 'error.ringPosition', rangeFields, { width });
    }
    if (i && Math.fround(start) <= Math.fround(grooves[0].end))
      throw new ParameterError('error.ringSpacing', [key, 'oRingPosition', ...rangeFields],
        { width: (grooves[0].width + width) / 2 });

    // Linear walls: checking the two edges covers the entire groove.
    const edges = [start, end].map(at => {
      const surface = external ? outerAt(at) : innerAt(at);
      const root = surface + (external ? -depth : depth / c);
      if (Math.fround(root) === Math.fround(surface))
        throw new ParameterError('error.ringDepth', ['clearance', 'oRingSection', 'oRingSqueeze', cone && i ? 'oRingSecondID' : 'oRingID']);
      // The grid cutout is bounded by its circumcircle. Extension walls
      // share polygon phase, so the distance between flats is sufficient.
      const inner = external ? (onRim ? openingRadius : innerAt(at) * c) : root * c;
      const outer = external ? root * c : outerAt(at) * c;
      if (Math.fround(outer) <= Math.fround(inner)) {
        const field = onRim ? (p.openingMode === 'custom' ? 'opticalDiameter' : 'rim') : 'skirt';
        const code = onRim ? 'error.ringRim' : external ? 'error.insertRingWall' : 'error.ringWall';
        throw new ParameterError(code, [field, 'oRingSection', 'oRingSqueeze', 'clearance']);
      }
      return { surface, root, wall: outer - inner };
    });
    groove.edges = edges;
    groove.wall = Math.min(edges[0].wall, edges[1].wall);
  }
  // Axial lands outside the grooves and, for two rings, between them.
  const lands = [grooves[0].start - (minZ + lower), minZ + span - grooves.at(-1).end];
  if (count === 2) lands.splice(1, 0, grooves[1].start - grooves[0].end);
  const passage = external ? null : Math.min(...grooves.map(g => g.passage));
  return { count, grooves, slope, lower, span, lands, external, onRim, h: grooves[0].h, depth: grooves[0].depth, passage,
    wall: Math.min(...grooves.map(g => g.wall)),
    cartridgeFirst: !external && p.construction === 'visor' && passage <= 2 * cartridgeRadius };
}

// Rear to front. Reverse the points when traversing the bore towards the entry.
export function grooveProfile(rings) {
  return rings?.grooves.flatMap(({ start, end, edges: [a, b] }) => [
    [a.surface, start], [a.root, start], [b.root, end], [b.surface, end],
  ]) ?? [];
}
