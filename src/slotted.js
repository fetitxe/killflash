import { outside, guide } from './limits.js';
import { MAX_CANDIDATES } from './geometry.js';
import { dimensions, ParameterError } from './validation.js';

export const SLOT_ARC_SEGMENTS = 16;
const SLOT_PROFILE_POINTS = SLOT_ARC_SEGMENTS + 3;

export function sizeSlots(p) {
  if (p.slotSizing === 'auto') p.slotLength = p.mountLength - p.bridge;
  if (p.clampSizing === 'auto') p.clampPosition = (p.chamfer + p.slotLength - p.slotWidth / 2 - p.clampWidth) / 2;
}

export function validateSlots(p, { innerAt, cos }, sizing = p) {
  if (outside('slotCount', p.slotCount, '≥', 1) || !Number.isSafeInteger(p.slotCount)) throw new ParameterError('error.slotInteger', ['slotCount']);
  dimensions(p, 'slotWidth bridge clampWidth');
  dimensions(p, 'clampRecess', 'nonnegative');
  guide('slotWidth', p.slotWidth, '<', p.slotLength * 2);
  // A fixed band cannot slide back towards the bevel. With automatic
  // centring the full straight section is available to the band.
  const first = sizing.clampSizing === 'auto' ? p.chamfer : p.clampPosition;
  const required = first + p.clampWidth + p.slotWidth / 2;
  guide('clampWidth', p.clampWidth, '≤', p.slotLength - p.slotWidth / 2 - first);
  guide('slotWidth', p.slotWidth, '≤', 2 * (p.slotLength - first - p.clampWidth));
  guide('slotLength', p.slotLength, '≥', required);
  if (sizing.clampSizing !== 'auto') guide('chamfer', p.chamfer, '≤', first);
  else guide('chamfer', p.chamfer, '≤', p.slotLength - p.slotWidth / 2 - p.clampWidth);
  if (sizing.slotSizing === 'auto') {
    guide('bridge', p.bridge, '≤', p.mountLength - required);
    guide('mountLength', p.mountLength, '≥', required + p.bridge);
    if (p.stop !== 'none') guide('bridge', p.bridge, '≥', p.stopPosition);
  } else {
    guide('bridge', p.bridge, '≤', p.mountLength - p.slotLength);
    guide('mountLength', p.mountLength, '≥', p.slotLength + Math.max(p.bridge, p.stop === 'none' ? 0 : p.stopPosition));
    if (p.stop !== 'none') guide('slotLength', p.slotLength, '≤', p.mountLength - p.stopPosition);
  }
  if (!Number.isFinite(p.slotLength) || outside('slotLength', p.slotLength, '>', p.slotWidth / 2))
    throw new ParameterError('error.slotEnd', ['slotLength', 'slotWidth', 'bridge', 'mountLength']);
  if (outside('slotLength', p.slotLength, '≤', p.mountLength - p.bridge,
      p.slotLength >= p.mountLength || p.slotLength > p.mountLength - p.bridge)) throw new ParameterError('error.slotBridge', ['slotLength', 'bridge', 'mountLength']);
  // Two radial cuts intersect at the inner surface when the half-width reaches
  // the half chord between their axes. Use the smallest bore along the slots.
  const radius = Math.min(innerAt(-p.mountLength), innerAt(-p.mountLength + p.slotLength)) * cos;
  if (outside('slotWidth', p.slotWidth, '<', 2 * radius * Math.sin(Math.PI / Math.max(2, p.slotCount))))
    throw new ParameterError('error.slotSector', ['slotWidth', 'slotCount', 'diameter', 'diameterEnd']);
  if (outside('slotCount', p.slotCount, '≤', Math.floor(MAX_CANDIDATES / SLOT_PROFILE_POINTS)))
    throw new ParameterError('error.slotBudget', ['slotCount'], { limit: MAX_CANDIDATES });
  guide('skirt', p.skirt, '>', p.clampRecess);
  if (outside('clampRecess', p.clampRecess, '<', p.skirt)) throw new ParameterError('error.clampWall', ['clampRecess', 'skirt']);
  const straight = p.slotLength - p.slotWidth / 2;
  const misplaced = p.clampPosition < p.chamfer || p.clampPosition + p.clampWidth > straight;
  if (!Number.isFinite(p.clampPosition) ||
      outside('clampWidth', p.clampWidth, '≤', straight - p.chamfer, misplaced && p.clampWidth > straight - p.chamfer) ||
      outside('clampPosition', p.clampPosition, '≥', p.chamfer) ||
      outside('clampPosition', p.clampPosition, '≤', straight - p.clampWidth, misplaced)) throw new ParameterError('error.clampZone', ['clampPosition', 'clampWidth', 'slotLength', 'slotWidth', 'chamfer']);
  if (p.stop !== 'none' && outside('stopPosition', p.stopPosition, '≤', p.mountLength - p.slotLength)) throw new ParameterError('error.stopSlots', ['stopPosition', 'slotLength', 'mountLength']);
}

export function clampBand(p) {
  if (p.mode !== 'slotted' || !p.clampRecess) return { nodes: [], depth: () => 0 };
  const start = -p.mountLength + p.clampPosition, end = start + p.clampWidth;
  const ramp = Math.min(0.5, p.clampWidth / 4);
  return {
    nodes: [start, start + ramp, end - ramp, end],
    depth: z => p.clampRecess * Math.max(0, Math.min(1, (z - start) / ramp, (end - z) / ramp)),
  };
}

// The commercial clamp has no specified thickness. Show its contact zone
// on the nominal skirt, including both ramps, without inventing a diameter.
export function clampContact(p, { skirtOuterEntrance, skirtOuterEnd }) {
  const band = clampBand(p);
  const start = p.clampPosition - p.mountLength;
  const nodes = band.nodes.length ? band.nodes : [start, start + p.clampWidth];
  return nodes.map(z => {
    const u = (z + p.mountLength) / p.mountLength;
    return [(skirtOuterEntrance + u * (skirtOuterEnd - skirtOuterEntrance)) / 2 - band.depth(z), z];
  });
}

// Apply the same rounded openings to the body and its full-length fit sample.
export function cutSlots(d, solids, { own, cross, extrude, subtract }) {
  const { p } = d, z0 = -p.mountLength;
  const r = p.slotWidth / 2, end = z0 + p.slotLength - r;
  const profile = [[-r, z0 - 1], [r, z0 - 1]];
  for (let i = 0; i <= SLOT_ARC_SEGMENTS; i++) {
    const angle = Math.PI * i / SLOT_ARC_SEGMENTS;
    profile.push([r * Math.cos(angle), end + r * Math.sin(angle)]);
  }
  const radial = extrude(cross([profile]), Math.max(d.outerAt(z0), d.outerAt(0)) + 2);
  const cutter = own(radial.transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1]));
  for (let i = 0; i < p.slotCount; i++) {
    const rotated = own(cutter.rotate([0, 0, 360 * i / p.slotCount]));
    solids = solids.map(solid => subtract(solid, rotated));
  }
  return solids;
}
