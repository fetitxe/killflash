export const MANADA_HEIGHT = 355.125;
export const MANADA_ASPECT = 324.125 / MANADA_HEIGHT;

/** Derived from valid product geometry, never from imported branding settings.
 * The minimum wall under a polygonal shell is bounded by the outer
 * apothem minus the inner circumradius. Always keep at least 60% of it.
 */
/** @param {{height:number, radius:number, openingRadius:number, cos:number}} frame */
export function automaticMark({ height, radius, openingRadius, cos }) {
  const markHeight = Math.min(4, height * 0.65, radius * 0.5 / MANADA_ASPECT);
  const availableFrame = radius * cos - openingRadius;
  const targetDepth = Math.max(0.2, Math.min(0.6, markHeight * 0.15));
  const markDepth = Math.min(targetDepth, availableFrame * 0.4);
  return { mark: true, markHeight, markDepth };
}
