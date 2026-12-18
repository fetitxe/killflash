import { dimensions as check, ParameterError } from './validation.js';

export const O_RING_DEFAULTS = Object.freeze({
  oRingCount: 'none', oRingID: null, oRingSecondID: null, oRingSection: 1, oRingSqueeze: 15,
  oRingPosition: null, oRingSecondPosition: null,
});
export const supportsORings = p => p.mode === 'outer';
export const withORings = p => supportsORings(p) && ['one', 'two'].includes(p.oRingCount);
export const needsShoulder = p => supportsORings(p) && p.shape === 'cone' && p.stop !== 'shoulder';

// All three designs use the actual skirt profile. X runs forward from the
// rear entry, whereas stopPosition runs back from the honeycomb.
export function solveORings({ p, cos: c, innerAt, outerAt, minZ = -p.mountLength, cartridgeRadius }) {
  if (!withORings(p)) return null;
  if (needsShoulder(p)) throw new ParameterError('error.ringShoulder', ['stop', 'oRingCount', 'shape']);
  const count = p.oRingCount === 'two' ? 2 : 1;
  const cone = p.shape === 'cone', shoulder = p.stop === 'shoulder';
  const span = p.mountLength - (shoulder ? p.stopPosition : 0);
  const slope = cone ? (p.diameterEnd - p.diameter) / (2 * p.mountLength) : 0;
  const diameterAt = x => p.diameter + 2 * slope * x;
  const frontDiameter = diameterAt(span);
  if (shoulder && p.stopOpening >= frontDiameter)
    throw new ParameterError('error.ringStopOpening', ['stopOpening', 'shoulderSizing', 'clearance', 'stopPosition']);
  // A widening cone must pass the narrowest rigid section during insertion.
  if (slope > 0) {
    const entry = 2 * c * Math.min(innerAt(minZ) + p.chamfer, innerAt(minZ + p.chamfer));
    if (frontDiameter > entry + 1e-8)
      throw new ParameterError('error.ringEntry', ['diameterEnd', 'diameter', 'stopPosition', 'clearance'], { frontDiameter, entry });
  }

  check(p, 'oRingSection oRingSqueeze');
  if (p.oRingSqueeze >= 100) throw new ParameterError('error.ringSqueeze', ['oRingSqueeze']);
  const d = p.oRingSection, h = d * (1 - p.oRingSqueeze / 100);
  const depth = h - p.clearance / 2;
  const grooves = [];
  for (let i = 0; i < count; i++) {
    const key = i ? 'oRingSecondPosition' : 'oRingPosition';
    const idKey = cone && i ? 'oRingSecondID' : 'oRingID';
    if (p[key] !== null) check(p, key);
    if (p[idKey] !== null) check(p, idKey);
    const x = p[key] ?? p.chamfer + (span - p.chamfer) * (i + 1) / (count + 1);
    const z = minZ + x;
    const rangeFields = [key, 'mountLength', ...(shoulder ? ['stopPosition'] : []), 'chamfer', 'oRingSection', 'oRingSqueeze'];
    if (x <= p.chamfer || x >= span)
      throw new ParameterError('error.ringCentre', rangeFields, { start: p.chamfer, end: span });
    const diameter = diameterAt(x), id = p[idKey] ?? diameter;
    const passage = diameter - 2 * (d - h);
    if (passage <= 0)
      throw new ParameterError('error.ringPassage', ['oRingSqueeze', 'oRingSection', 'diameter']);
    if (id > diameter + 1e-9 || id < passage - 1e-9)
      throw new ParameterError('error.ringDiameter', [idKey, 'diameter', 'oRingSection', 'oRingSqueeze', ...(cone ? [key, 'diameterEnd'] : [])],
        { min: passage, max: diameter });

    // A radially sheared ellipse follows the cone. Its area and centroid
    // are unchanged by shear, so the same torus volume relation applies.
    const width = d * d * (id + d) / (h * (diameter + h));
    const start = z - width / 2, end = z + width / 2;
    if (Math.fround(start) <= Math.fround(minZ + p.chamfer) || Math.fround(end) >= Math.fround(minZ + span)
      || Math.fround(start) >= Math.fround(end))
      throw new ParameterError('error.ringPosition', rangeFields, { width });
    if (i && Math.fround(start) <= Math.fround(grooves[0].end))
      throw new ParameterError('error.ringSpacing', [key, 'oRingPosition', 'mountLength', 'oRingSection', 'oRingSqueeze'],
        { width: (grooves[0].width + width) / 2 });

    // Linear walls: checking the two edges covers the entire groove.
    const edges = [start, end].map(at => {
      const bore = innerAt(at), root = bore + depth / c, outside = outerAt(at);
      if (Math.fround(root) <= Math.fround(bore))
        throw new ParameterError('error.ringDepth', ['clearance', 'oRingSection', 'oRingSqueeze']);
      if (Math.fround(root) >= Math.fround(outside))
        throw new ParameterError('error.ringWall', ['skirt', 'oRingSection', 'oRingSqueeze', 'clearance']);
      return { bore, root, wall: (outside - root) * c };
    });
    const wall = Math.min(edges[0].wall, edges[1].wall);
    grooves.push({ x, z, diameter, id, width, start, end, edges, wall, passage });
  }
  const passage = Math.min(...grooves.map(g => g.passage));
  return { count, grooves, slope, span, h, depth, passage,
    wall: Math.min(...grooves.map(g => g.wall)),
    cartridgeFirst: p.construction === 'visor' && passage <= 2 * cartridgeRadius };
}

// Rear to front. Reverse the points when traversing the bore towards the entry.
export function grooveProfile(rings) {
  return rings?.grooves.flatMap(({ start, end, edges: [a, b] }) => [
    [a.bore, start], [a.root, start], [b.root, end], [b.bore, end],
  ]) ?? [];
}
