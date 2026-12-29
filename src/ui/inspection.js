/** @import { Work } from '../domain/resolution/types.js' */
import { fullLengthCoupon } from '../domain/options.js';

/** @typedef {{id:string, field?:string|null}} Link */
/** @template {Link} T @param {readonly T[]} items @param {string} key */
export function dimensionFor(items, key) {
  const preferred = key === 'clearance' ? 'fitGap' : key === 'cartridgeClearance' ? 'play' : key;
  // A derived dimension can share the input's name while linking to its
  // sizing switch. Prefer a real two-way link when one exists.
  return items.find(i => i.id === preferred && i.field === key) ??
    items.find(i => i.field === key) ?? items.find(i => i.id === preferred);
}

/** @param {Work} p @param {{id:string, axis:string}} item */
export function sectionView(p, item) {
  if (item.axis === 'plan' || item.axis === 'slot') return item.axis;
  const sector = p.mode === 'slotted' &&
    ['skirt', 'chamfer', 'clampRecess', 'clampPosition', 'clampWidth', 'bandSpace', 'fitGap'].includes(item.id);
  return sector ? 'sector' : 'section';
}

/**
 * @param {{parameters:Work, stats:{diameter:number},
 *   pieces:readonly {bounds:{min:readonly number[],max:readonly number[]}}[]}} data
 */
export function couponDimensions(data) {
  const from = Math.min(...data.pieces.map(c => c.bounds.min[2] ?? Infinity));
  const to = Math.max(...data.pieces.map(c => c.bounds.max[2] ?? -Infinity));
  if (!Number.isFinite(to - from)) throw new Error('Missing coupon bounds');
  const field = fullLengthCoupon(data.parameters) ? null : 'couponLength';
  return { planes: null, items: [{ id: 'coupon', title: 'coupon', field, axis: 'z',
    from, to, at: data.stats.diameter / 2, value: to - from }] };
}
