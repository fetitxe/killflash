import { dimensions as check, ParameterError } from './validation.js';

// All positions are measured forward from the open rear end of the skirt.
export const O_RING_DEFAULTS = Object.freeze({
  oRingCount: 'none', oRingID: null, oRingSection: 1, oRingSqueeze: 15,
  oRingPosition: null, oRingSecondPosition: null,
});

export function solveORings(p, c, outer, minZ, cartridgeRadius) {
  if (p.oRingCount === 'none') return null;
  const count = p.oRingCount === 'two' ? 2 : 1;
  const id = p.oRingID ?? p.diameter, d = p.oRingSection;
  if (p.oRingID !== null) check(p, 'oRingID');
  check(p, 'oRingSection oRingSqueeze');
  if (p.oRingSqueeze >= 100) throw new ParameterError('error.ringSqueeze', ['oRingSqueeze']);

  // Radial space from the optic to the groove floor, measured across flats.
  const h = d * (1 - p.oRingSqueeze / 100);
  const depth = h - p.clearance / 2;
  const root = (p.diameter / 2 + h) / c;
  const wall = (outer - root) * c;
  if (depth <= 0 || Math.fround(root) <= Math.fround((p.diameter + p.clearance) / (2 * c)))
    throw new ParameterError('error.ringDepth', ['clearance', 'oRingSection', 'oRingSqueeze']);
  if (Math.fround(root) >= Math.fround(outer))
    throw new ParameterError('error.ringWall', ['skirt', 'oRingSection', 'oRingSqueeze', 'clearance']);

  // This fit assumes the free ring spans both contact diameters without
  // relying on circumferential buckling or on a loose ring in the bore.
  const minID = p.diameter - 2 * (d - h);
  if (minID <= 0)
    throw new ParameterError('error.ringPassage', ['oRingSqueeze', 'oRingSection', 'diameter']);
  if (id > p.diameter || id < minID - 1e-9)
    throw new ParameterError('error.ringDiameter', ['oRingID', 'diameter', 'oRingSection', 'oRingSqueeze'],
      { min: minID, max: p.diameter });

  // Equate free and mounted torus volumes using an elliptical cross section.
  // The bounding rectangle sets the groove width, not an elastic simulation.
  const width = d * d * (id + d) / (h * (p.diameter + h));
  const positions = [], centers = [];
  for (let i = 0; i < count; i++) {
    const key = i ? 'oRingSecondPosition' : 'oRingPosition';
    if (p[key] !== null) check(p, key);
    const x = p[key] ?? p.chamfer + (p.mountLength - p.chamfer) * (i + 1) / (count + 1);
    const z = minZ + x;
    if (Math.fround(z - width / 2) <= Math.fround(minZ + p.chamfer)
      || Math.fround(z + width / 2) >= Math.fround(minZ + p.mountLength)
      || Math.fround(z + width / 2) <= Math.fround(z - width / 2))
      throw new ParameterError('error.ringPosition', [key, 'mountLength', 'chamfer', 'oRingSection', 'oRingSqueeze'], { width });
    if (i && Math.fround(z - width / 2) <= Math.fround(centers[0] + width / 2))
      throw new ParameterError('error.ringSpacing', [key, 'oRingPosition', 'mountLength', 'oRingSection', 'oRingSqueeze'], { width });
    positions.push(x);
    centers.push(z);
  }
  const passage = minID;
  return { count, id, h, depth, width, root, wall, centers, positions, passage,
    cartridgeFirst: p.construction === 'visor' && passage <= 2 * cartridgeRadius };
}

// The inner wall of the revolved body runs from the seat back to the entry.
export function grooveProfile(rings, bore) {
  if (!rings) return [];
  const { root, centers, width } = rings;
  return [...centers].reverse().flatMap(z => [
    [bore, z + width / 2], [root, z + width / 2],
    [root, z - width / 2], [bore, z - width / 2],
  ]);
}
