/** @import { Checks } from './types.js' */
import { VALUES } from '../options.js';
import { quiet } from './limits.js';
import { ParameterError } from './validation.js';
import { DEFAULTS } from '../defaults.js';

/** Pure geometry in millimetres. Independent of the DOM, Three.js and Blender. */
export { DEFAULTS };
export const MAX_CANDIDATES = 12000;
export const MAX_CELLS = 2000;

/** @param {import('./types.js').GridInput} input @param {Checks} [ctx] */
export function validateParameters(input, ctx = quiet) {
  const { dimensions, outside } = ctx;
  dimensions(input, 'hexSize diameter height wall rim');
  dimensions(input, 'clearance', 'nonnegative');
  dimensions(input, 'rotation', 'angle');
  const { hexSize, diameter, height, wall, rim, clearance, rotation, segments } = input;
  const p = { hexSize, diameter, height, wall, rim, clearance, rotation, segments };
  if (!VALUES.segments.includes(input.segments)) throw new ParameterError('error.segments', ['segments']);
  const radius = (p.diameter - p.clearance) / 2;
  // Inscribed inner cutter preserves at least rim at the outer polygon's flats.
  const innerRadius = radius * Math.cos(Math.PI / p.segments) - p.rim;
  const frame = input.construction && input.construction !== 'integral' ? 'cartridgeRim' : 'rim';
  if (outside(frame, p.rim, '<', radius * Math.cos(Math.PI / p.segments), innerRadius <= 0) ||
      outside('hexSize', p.hexSize, '<', 2 * innerRadius * Math.cos(Math.PI / p.segments))) {
    throw new ParameterError('error.gridSpace', ['hexSize', 'rim', 'diameter', 'clearance']);
  }
  const side = p.hexSize / Math.sqrt(3);
  const pitchSide = (p.hexSize + p.wall) / Math.sqrt(3);
  const crop = input.openingRadius ?? innerRadius;
  if (!Number.isFinite(crop) || crop <= 0) throw new ParameterError('error.apertureFrame', ['opticalDiameter', 'rim']);
  const reach = Math.ceil((Math.min(innerRadius, crop) + side) / (1.5 * pitchSide)) + 1;
  if ((2 * reach + 1) ** 2 > MAX_CANDIDATES) throw new ParameterError('error.candidates', ['hexSize', 'diameter', 'wall']);
  return { ...p, radius, innerRadius, reach };
}
