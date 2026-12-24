/** Approved Manada outline, copied from public/brand/manada.svg.
 * Source master: ALPHA WOLVES TACTICAL identity v2, original Manada v1.0; SVG coordinates are Y-down.
 * Keep this contour and the approved SVG together when updating the identity.
 */
export const MANADA_OUTLINE = Object.freeze([
  [99, 32], [163, 99], [235.125, 99], [299, 32], [302.25, 34.25],
  [323.125, 103.875], [318.125, 153.125], [362.125, 220.125],
  [332.125, 235], [340.125, 251], [338.125, 254.125], [271.125, 296],
  [239.375, 373.625], [226.125, 387.125], [174, 387.125],
  [165, 381.125], [129, 296], [61, 253.125], [70, 236],
  [38, 220.125], [81, 152.125], [77, 99.875],
].map(point => Object.freeze(point)));
export const MANADA_HEIGHT = 355.125;
export const MANADA_ASPECT = 324.125 / MANADA_HEIGHT;

/** Derived from valid product geometry, never from imported branding settings.
 * The minimum wall under a polygonal shell is bounded by the outer
 * apothem minus the inner circumradius. Always keep at least 60% of it.
 */
export function automaticMark({ height, radius, openingRadius, cos }) {
  const markHeight = Math.min(4, height * 0.65, radius * 0.5 / MANADA_ASPECT);
  const availableFrame = radius * cos - openingRadius;
  const targetDepth = Math.max(0.2, Math.min(0.6, markHeight * 0.15));
  const markDepth = Math.min(targetDepth, availableFrame * 0.4);
  return { mark: true, markHeight, markDepth };
}

/** Counterclockwise contour, centered horizontally and axially, in mm. */
export function manadaSection(height) {
  return MANADA_OUTLINE.map(([x, y]) => [
    (x - 200.0625) * height / MANADA_HEIGHT,
    (209.5625 - y) * height / MANADA_HEIGHT,
  ]).reverse();
}
