/** @import { Work, Profile, Checks } from './types.js' */
import { quiet } from './limits.js';
import { MAX_CANDIDATES } from './grid.js';
import { ParameterError } from './validation.js';

export const SLOT_ARC_SEGMENTS = 16;
const SLOT_PROFILE_POINTS = SLOT_ARC_SEGMENTS + 3;

/** @param {Work} p */
export function sizeSlots(p) {
  if (p.slotSizing === 'auto') p.slotLength = p.mountLength - p.bridge;
  if (p.clampSizing === 'auto') p.clampPosition = (p.chamfer + p.slotLength - p.slotWidth / 2 - p.clampWidth) / 2;
}

/** @param {Work} p @param {Pick<Profile,'innerAt'|'cos'>} profile @param {Work} sizing @param {Checks} [ctx] */
export function validateSlots(p, { innerAt, cos }, sizing = p, ctx = quiet) {
  const { dimensions, outside, guide } = ctx;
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
