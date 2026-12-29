import { polygonArea } from '../domain/polygon.js';
export { polygonArea };

/** @param {import('./ports.js').Grid} section @param {number} height */
export function gridVolume({ outer, holes }, height) {
  return (polygonArea(outer) - holes.reduce((sum, h) => sum + polygonArea(h), 0)) * height;
}
