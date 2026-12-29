/** @import { BodyPlan, Grid, Kernel, Path } from './ports.js' */
import { ModelError, required } from '../domain/resolution/validation.js';
import { bodyOf, buildSleeve, clampBand, cutSlots, grooveProfile } from './features.js';
import { gridVolume } from './polygon.js';
import { engrave } from './engraving.js';

/** @param {Kernel} k @param {BodyPlan} d @param {Grid} section */
export function integrated(k, d, section) {
  const { p, cos } = d;
  const { cross, extrude, subtract, revolve } = k;
  const sheet = k.difference(cross([section.outer]), cross(section.holes));
  let body = extrude(sheet, p.height);
  const expected = gridVolume(section, p.height);
  if (Math.abs(k.volume(body) - expected) > Math.max(0.01, expected * 1e-4)) throw new ModelError('error.gridVolume');
  /** @type {Path} */
  const frontProfile = [
    [d.outerAt(0), p.height + p.frameDepth],
    // Circumscribe the grid clipping circle: this collar never clips another
    // sliver from a perimeter aperture and still preserves the radial frame.
    .../** @type {Path} */ (p.frameDepth ? [[d.openingRadius / cos, p.height + p.frameDepth], [d.openingRadius / cos, p.height]] : []),
    [0, p.height], [0, 0],
  ];
  let mount;
  if (!p.mountLength && (p.frameDepth || d.oRings)) {
    /** @type {Path} */
    const outside = [[d.outerAt(0), 0], ...grooveProfile(d.oRings)];
    const blank = revolve([...outside, ...frontProfile]);
    body = subtract(blank, extrude(cross(section.holes), p.height));
    if (d.oRings) mount = revolve([...outside, [d.outerAt(0), p.height],
      [d.openingRadius, p.height], [d.openingRadius, 0]]);
  }

  if (p.mountLength > 0) {
    const z0 = -p.mountLength;
    const nodes = new Set([z0, 0]);
    if (p.chamfer) nodes.add(z0 + p.chamfer);
    const supportA = -p.stopPosition, supportB = supportA + p.stopThickness;
    if (p.stop !== 'none') { nodes.add(supportA); nodes.add(supportB); }
    const band = clampBand(p);
    band.nodes.forEach(z => nodes.add(z));
    const sorted = [...nodes].sort((a, b) => a - b);
    /** @type {Path} */
    const outside = [];
    /** @type {Path} */
    const inside = [];
    for (const z of sorted) {
      const bevel = p.chamfer ? Math.max(0, p.chamfer - (z - z0)) : 0;
      const recess = band.depth(z);
      const out = d.outerAt(z) - (p.mode === 'insert' ? bevel : 0) - recess;
      const inn = d.innerAt(z) + (p.mode !== 'insert' ? bevel : 0);
      if (d.oRings && z === (p.stop === 'none' ? 0 : supportA)) {
        const surface = d.oRings.external ? outside : inside;
        surface.push(...grooveProfile(d.oRings));
      }
      if (p.stop === 'flange' && z === supportA) outside.push([out, z], [out + p.flangeWidth, z]);
      else if (p.stop === 'flange' && z === supportB) outside.push([out + p.flangeWidth, z], [out, z]);
      else outside.push([out + (p.stop === 'flange' && z > supportA && z < supportB ? p.flangeWidth : 0), z]);
      const shoulderRadius = p.stopOpening / (2 * cos);
      if (p.stop === 'shoulder' && z === supportA) inside.push([inn, z], [shoulderRadius, z]);
      else if (p.stop === 'shoulder' && z === supportB) inside.push([shoulderRadius, z], .../** @type {Path} */ (z === 0 ? [] : [[inn, z]]));
      else inside.push([p.stop === 'shoulder' && z > supportA && z < supportB ? shoulderRadius : inn, z]);
    }
    mount = bodyOf(k, d, [...outside, ...inside.reverse()]);
    // A single revolved blank avoids almost-coincident trig coordinates at the
    // grid/skirt seam. Only the hex apertures are subtracted from this blank.
    const blank = bodyOf(k, d, [...outside, ...frontProfile, ...inside]);
    body = subtract(blank, extrude(cross(section.holes), p.height));
    if (p.mode === 'slotted') {
      const cut = cutSlots(k, d, [mount, body]);
      mount = required(cut[0]);
      body = required(cut[1]);
    }
  }
  const sleeve = buildSleeve(d, k);
  return { body: engrave(k, body, d, d.outerAt(0), 0), mount, sleeve };
}
