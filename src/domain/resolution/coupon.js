/** @import { Plan } from './types.js' */
import { extendedRing, fullLengthCoupon } from '../options.js';

// Keep sampling decisions independent of the order of CSG operations.
// A sleeve lip is behind the nominal entrance and adds no contact length.
/** @param {Plan} d */
export function couponPlan(d) {
  const { p } = d;
  if (p.construction !== 'integral') {
    const standOff = p.gridStandOff || 0;
    return {
      kind: /** @type {const} */ ('cartridge'),
      ringStart: d.ringStart ?? 0,
      ringHeight: p.height + standOff,
      ringRadius: standOff || extendedRing(p) ? d.openingRadius / d.cos : d.openingRadius,
    };
  }
  const fullContact = fullLengthCoupon(p);
  if (d.oRings || d.ribs || d.thread)
    return { kind: /** @type {const} */ ('mount'), fullContact, couponSpan: p.mountLength || p.height };
  if (!p.mountLength)
    return { kind: /** @type {const} */ ('rim'), fullContact, couponSpan: Math.min(p.height, p.couponLength) };

  // Include the end of the bevel and part of the nominal fitting surface.
  const sample = p.couponLength > p.chamfer ? p.couponLength : (p.chamfer + p.mountLength) / 2;
  const couponSpan = fullContact ? p.mountLength : Math.min(p.mountLength, sample);
  const lip = p.mode === 'sleeve' && p.sleeveLip ? p.lipThickness : 0;
  return { kind: /** @type {const} */ ('clip'), fullContact, couponSpan,
    start: -p.mountLength - lip, end: -p.mountLength + couponSpan };
}
