/** @import { CartridgePlan, Grid, Solid, Kernel, Path, Point } from './ports.js' */
import { ModelError, required } from '../domain/resolution/validation.js';
import { bodyOf, buildSleeve, clampBand, cutSlots, grooveProfile } from './features.js';
import { engrave } from './engraving.js';

/** @typedef {Extract<import('./ports.js').SamplePlan, {kind: 'cartridge'}>} RingSample */

/** @param {CartridgePlan} d @returns {Path} */
function insertProfile(d) {
  const { p, minZ, outerAt, innerAt, bodyRadius, pocketRadius, supportRadius, maxZ, lipZ } = d;
  /** @type {Path} */
  const outside = [[outerAt(minZ) - p.chamfer, minZ]];
  if (p.chamfer) outside.push([outerAt(minZ + p.chamfer), minZ + p.chamfer]);
  outside.push(...grooveProfile(d.oRings), [outerAt(0), 0]);
  if (p.construction === 'visor') {
    // A deep seat may leave an open tube in front of the retaining lip.
    const lipEnd = lipZ + p.frameDepth;
    if (maxZ > 0) outside.push([bodyRadius, maxZ]);
    if (lipEnd < maxZ) outside.push([pocketRadius, maxZ], [pocketRadius, lipEnd]);
    return [...outside, [supportRadius, lipEnd], [supportRadius, lipZ],
      [pocketRadius, lipZ], [pocketRadius, minZ]];
  }
  return [...outside, [bodyRadius, 0], [bodyRadius, d.bodyFront],
    [pocketRadius, d.bodyFront], [pocketRadius, required(d.seatTop)], [supportRadius, required(d.seatTop)],
    [supportRadius, 0], [innerAt(0), 0], [innerAt(minZ), minZ]];
}

/** @param {Kernel} k @param {CartridgePlan} d @param {Grid} section @param {RingSample} sample */
function honeycomb(k, d, section, sample) {
  const { p } = d;
  const { cross, extrude, difference } = k;
  const gridStart = d.gridStart || 0, ringStart = sample.ringStart, standOff = p.gridStandOff || 0;
  /** @param {Solid} solid @param {number} z */
  const at = (solid, z) => z ? k.translate(solid, [0, 0, z]) : solid;
  let cartridge = at(extrude(difference(cross([section.outer]), cross(section.holes)), p.height), gridStart);
  const annulus = difference(cross([section.outer]), cross([Array.from({ length: p.segments }, (_, i) => {
    const a = i * 2 * Math.PI / p.segments;
    const radius = sample.ringRadius;
    return [radius * Math.cos(a), radius * Math.sin(a)];
  })]));
  const couponCartridge = at(extrude(annulus, sample.ringHeight), ringStart);
  if (standOff) cartridge = k.add(cartridge, at(extrude(annulus, standOff), ringStart));
  return { cartridge, couponCartridge };
}

/** @param {Kernel} k @param {CartridgePlan} d */
function housing(k, d) {
  const { p } = d, visor = p.construction === 'visor';
  const insert = p.mode === 'insert';
  const rin = d.innerAt(0), rout = d.bodyRadius, z0 = d.minZ, zb = d.supportZ;
  /** @type {Path} */
  const entry = p.chamfer ? [[d.innerAt(z0 + p.chamfer), z0 + p.chamfer], [d.innerAt(z0) + p.chamfer, z0]] : [[d.innerAt(z0), z0]];
  /** @type {Path} */
  const skirt = [[rin, zb], ...grooveProfile(d.oRings).reverse(), ...entry];
  const slotted = p.mode === 'slotted', band = clampBand(p);
  /** @type {Path} */
  const outside = [[d.outerAt(z0), z0], ...band.nodes.map(z => /** @type {Point} */ ([d.outerAt(z) - band.depth(z), z]))];
  if (p.shape === 'cone') outside.push([rout, 0]);
  /** @type {Path} */
  const profile = insert ? insertProfile(d) : visor ? [
    ...outside, [rout, d.maxZ], [d.supportRadius, d.maxZ], [d.supportRadius, d.lipZ],
    [d.pocketRadius, d.lipZ], [d.pocketRadius, zb], ...skirt,
  ] : [
    ...outside, [rout, d.bodyFront],
    [d.pocketRadius, d.bodyFront], [d.pocketRadius, d.seatTop || 0], [d.supportRadius, d.seatTop || 0],
    [d.supportRadius, zb], ...skirt,
  ];
  const body = bodyOf(k, d, profile);
  return slotted ? required(cutSlots(k, d, [body])[0]) : body;
}

/** @param {Kernel} k @param {CartridgePlan} d */
function plug(k, d) {
  const { p, bodyRadius: rout } = d;
  if (p.construction === 'visor') return null;
  const radius = required(d.plugRadius);
  return k.revolve([
    [d.supportRadius, d.retainerZ], [radius - p.retainerChamfer, d.retainerZ],
    [radius, d.retainerZ + p.retainerChamfer], [radius, d.bodyFront],
    [rout, d.bodyFront], [rout, d.maxZ], [d.supportRadius, d.maxZ],
  ]);
}

/** @param {Kernel} k @param {CartridgePlan} d @param {Grid} section @param {RingSample} sample */
export function detachable(k, d, section, sample) {
  const { p } = d;
  const { cartridge, couponCartridge } = honeycomb(k, d, section, sample);
  const couponBody = housing(k, d);
  const retainer = plug(k, d);
  const body = engrave(k, couponBody, d, d.bodyRadius, d.gridStart || 0);
  const sleeve = buildSleeve(d, k);
  // Neither intentional plug interference nor sleeve compression may load the grid.
  if (k.volume(k.intersect(body, cartridge)) > 1e-6
    || (sleeve && k.volume(k.intersect(sleeve, cartridge)) > 1e-6)
    || (retainer && k.volume(k.intersect(retainer, cartridge)) > 1e-6)) throw new ModelError('error.cartridgeCollision');
  if (sleeve && p.outerFit >= 0 && k.volume(k.intersect(body, sleeve)) > 1e-6)
    throw new ModelError('error.sleeveCollision');
  return { body, couponBody, cartridge, couponCartridge, retainer, sleeve };
}
