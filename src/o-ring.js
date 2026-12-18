import { dimensions as check, ParameterError } from './validation.js';

export const O_RING_DEFAULTS = Object.freeze({
  oRingCount: 'none', oRingID: null, oRingSecondID: null, oRingSection: 1, oRingSqueeze: 15,
  oRingPosition: null, oRingSecondPosition: null,
});
export const supportsORings = p => p.mode === 'outer' || p.mode === 'insert';
export const withORings = p => supportsORings(p) && ['one', 'two'].includes(p.oRingCount);
export const needsRingStop = p => supportsORings(p) && p.shape === 'cone'
  && p.stop !== (p.mode === 'insert' ? 'flange' : 'shoulder');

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
  if (needsRingStop(p)) throw new ParameterError(external ? 'error.ringFlange' : 'error.ringShoulder', ['stop', 'oRingCount', 'shape']);
  const count = p.oRingCount === 'two' ? 2 : 1;
  const cone = p.shape === 'cone', stopped = p.stop !== 'none';
  const span = onRim ? p.height : p.mountLength - (stopped ? p.stopPosition : 0);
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
    // Quarter points allow two identical grooves even on short inserts.
    const x = p[key] ?? p.chamfer + (span - p.chamfer) * (external ? (2 * i + 1) / (2 * count) : (i + 1) / (count + 1));
    const z = minZ + x;
    const rangeFields = [key, onRim ? 'height' : 'mountLength', ...(stopped ? ['stopPosition'] : []), 'chamfer', 'oRingSection', 'oRingSqueeze'];
    if (x <= p.chamfer || x >= span)
      throw new ParameterError(external ? 'error.insertRingCentre' : 'error.ringCentre', rangeFields, { start: p.chamfer, end: span });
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
    if (Math.fround(start) <= Math.fround(minZ + p.chamfer) || Math.fround(end) >= Math.fround(minZ + span)
      || Math.fround(start) >= Math.fround(end))
      throw new ParameterError(external ? 'error.insertRingPosition' : 'error.ringPosition', rangeFields, { width });
    if (i && Math.fround(start) <= Math.fround(grooves[0].end))
      throw new ParameterError('error.ringSpacing', [key, 'oRingPosition', ...rangeFields],
        { width: (grooves[0].width + width) / 2 });

    // Linear walls: checking the two edges covers the entire groove.
    const edges = [start, end].map(at => {
      const surface = external ? outerAt(at) : innerAt(at);
      const root = surface + (external ? -depth : depth / c);
      if (Math.fround(root) === Math.fround(surface))
        throw new ParameterError('error.ringDepth', ['clearance', 'oRingSection', 'oRingSqueeze', idKey]);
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
    const wall = Math.min(edges[0].wall, edges[1].wall);
    grooves.push({ x, z, diameter, ...fit, meanDiameter, depth, width, start, end, edges, wall });
  }
  const passage = external ? null : Math.min(...grooves.map(g => g.passage));
  return { count, grooves, slope, span, external, onRim, h: grooves[0].h, depth: grooves[0].depth, passage,
    wall: Math.min(...grooves.map(g => g.wall)),
    cartridgeFirst: p.construction === 'visor' && passage <= 2 * cartridgeRadius };
}

// Rear to front. Reverse the points when traversing the bore towards the entry.
export function grooveProfile(rings) {
  return rings?.grooves.flatMap(({ start, end, edges: [a, b] }) => [
    [a.surface, start], [a.root, start], [b.root, end], [b.surface, end],
  ]) ?? [];
}
