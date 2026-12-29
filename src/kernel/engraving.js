/** @import { BodyPlan, Solid, Kernel, Path, Point } from './ports.js' */
import { ModelError } from '../domain/resolution/validation.js';
import { MANADA_HEIGHT } from '../domain/resolution/mark.js';

/** Approved Manada outline, copied from public/brand/manada.svg.
 * Source master: ALPHA WOLVES TACTICAL identity v2, original Manada v1.0; SVG coordinates are Y-down.
 * Keep this contour and the approved SVG together when updating the identity.
 */
export const MANADA_OUTLINE = Object.freeze(/** @type {Path} */ ([
  [99, 32], [163, 99], [235.125, 99], [299, 32], [302.25, 34.25],
  [323.125, 103.875], [318.125, 153.125], [362.125, 220.125],
  [332.125, 235], [340.125, 251], [338.125, 254.125], [271.125, 296],
  [239.375, 373.625], [226.125, 387.125], [174, 387.125],
  [165, 381.125], [129, 296], [61, 253.125], [70, 236],
  [38, 220.125], [81, 152.125], [77, 99.875],
]).map(point => Object.freeze(point)));
/** Counterclockwise contour, centered horizontally and axially, in mm. */
/** @param {number} height @returns {Path} */
export function manadaSection(height) {
  return MANADA_OUTLINE.map(([x, y]) => /** @type {Point} */ ([
    (x - 200.0625) * height / MANADA_HEIGHT,
    (209.5625 - y) * height / MANADA_HEIGHT,
  ])).reverse();
}

/** @param {Kernel} k @param {number} a @param {number} b @param {number} innerA
 * @param {number} innerB @param {number} outerA @param {number} outerB */
export function ring(k, a, b, innerA, innerB, outerA, outerB) {
  return k.revolve([[innerA, a], [outerA, a], [outerB, b], [innerB, b]]);
}

// The cutter is clipped to the local wall. Recessed cartridges may have
// different radii at the two ends of the mark on a tapered insert.
/** @param {Kernel} k @param {Solid} body @param {BodyPlan} d
 * @param {number} radius @param {number} start */
export function engrave(k, body, d, radius, start) {
  const { p } = d;
  const z = d.markZ ?? start + p.height / 2;
  const recessed = p.mode === 'insert' && p.construction === 'visor';
  const a = recessed ? z - p.markHeight * 0.65 : start;
  const b = recessed ? z + p.markHeight * 0.65 : start + p.height;
  const ra = recessed ? d.outerAt(a) : radius, rb = recessed ? d.outerAt(b) : radius;
  const reach = Math.max(ra, rb) + 1;
  const mark = k.cross([manadaSection(p.markHeight)]);
  const prism = k.translate(k.rotate(k.extrude(mark, reach), [90, 0, 0]), [0, 0, z]);
  const shell = ring(k, a, b, ra - p.markDepth, rb - p.markDepth, reach, reach);
  const engraving = k.intersect(prism, shell);
  if (k.isEmpty(engraving)) throw new ModelError('error.markIntersection');
  return k.subtract(body, engraving);
}
