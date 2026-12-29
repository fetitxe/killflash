/** @import { Assembly, OpticalInput } from '../application/ports.js' */
/** @import { Travel, Motion, Point } from './ports.js' */
import { displacement } from './travel.js';

export const radians = Math.PI / 180;
/** @param {number} d @param {number} angle @returns {Point} */
export const direction = (d, angle) => [d * Math.cos(angle * radians), d * Math.sin(angle * radians)];

// Keep all areas on XY at the FRONT of the honeycomb, in the moving grid's
// frame. A ray travelling towards -Z advances along the selected azimuth.
/** @param {Assembly} model @returns {OpticalInput} */
export function opticalInput({ parameters, components, dimensions, reference, grid, audit }) {
  return { parameters, dimensions, reference, grid, travel: audit.travel,
    components: components.map(({ id, positions, indices }) => ({ id, positions, indices })) };
}

/** @param {Travel | undefined} travel @param {Motion} options */
export function opticalOffset(travel, { radial = 0, direction: bearing = 0, axial = 0 }) {
  if (!travel) return { x: 0, y: 0, z: 0 };
  if (![radial, axial, bearing].every(Number.isFinite) || radial < 0 || radial > 100 ||
      axial < (travel.low < 0 ? -100 : 0) || axial > 100) throw new RangeError('travel');
  const { x: radius, z } = displacement(travel, radial, axial);
  const [x, y] = direction(radius, bearing);
  return { x, y, z };
}
