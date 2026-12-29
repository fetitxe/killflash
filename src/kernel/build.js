/** @import { BodyPlan, CartridgePlan, Kernel, Grid } from './ports.js' */
import { couponPlan } from '../domain/resolution/coupon.js';
import { sampleIntegrated } from './coupon.js';
import { integrated } from './integrated.js';
import { detachable } from './cartridge.js';

/** @param {Kernel} k @param {BodyPlan} d @param {Grid} grid */
export function buildPieces(k, d, grid) {
  const sample = couponPlan(d);
  if (sample.kind !== 'cartridge') {
    const shapes = integrated(k, d, grid);
    const components = [k.piece(shapes.body, 'body', false)];
    if (shapes.sleeve) components.push(k.piece(shapes.sleeve, 'sleeve', false));
    const { couponBody, couponSleeve, couponSpan, fullContact } = sampleIntegrated(k, d, sample, shapes);
    const coupons = [k.piece(couponBody, 'body', true)];
    if (couponSleeve) coupons.push(k.piece(couponSleeve, 'sleeve', true));
    return { components, coupons, couponSpan, fullContact };
  }
  const shapes = detachable(k, /** @type {CartridgePlan} */ (d), grid, sample);
  const components = [k.piece(shapes.body, 'body', false), k.piece(shapes.cartridge, 'cartridge', false)];
  const coupons = [k.piece(shapes.couponBody, 'body', true), k.piece(shapes.couponCartridge, 'cartridge', true)];
  // The retainer and liner keep their full functional length. Each export
  // receives independent arrays even when it borrows the same solid.
  for (const id of /** @type {const} */ (['retainer', 'sleeve'])) {
    const solid = shapes[id];
    if (solid) {
      components.push(k.piece(solid, id, false));
      coupons.push(k.piece(solid, id, true));
    }
  }
  return { components, coupons };
}
