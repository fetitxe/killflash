/** @import { BodyPlan, Kernel, Solid, SamplePlan } from './ports.js' */
import { required } from '../domain/resolution/validation.js';
import { ring } from './engraving.js';

/** @param {Kernel} k @param {BodyPlan} d
 * @param {Exclude<SamplePlan, { kind: 'cartridge' }>} sample
 * @param {{mount: Solid | undefined, sleeve: Solid | null}} shapes */
export function sampleIntegrated(k, d, sample, { mount, sleeve }) {
  const { couponSpan, fullContact } = sample;
  let couponBody, couponSleeve;
  if (sample.kind === 'rim') {
    couponBody = ring(k, 0, couponSpan, d.openingRadius, d.openingRadius, d.outerAt(0), d.outerAt(0));
  } else if (sample.kind === 'mount') {
    couponBody = required(mount);
    couponSleeve = sleeve;
  } else {
    const { start: a, end: b } = sample;
    const support = required(mount);
    const extent = Math.max(...(sleeve ? [support, sleeve] : [support]).flatMap(solid => {
      const { min, max } = k.bounds(solid);
      return [max[0], max[1], -min[0], -min[1]];
    })) * 2;
    const clip = k.translate(k.cube([2 * extent, 2 * extent, b - a]), [-extent, -extent, a]);
    couponBody = k.intersect(support, clip);
    if (sleeve) couponSleeve = k.intersect(sleeve, clip);
  }
  return { couponBody, couponSleeve, couponSpan, fullContact };
}
