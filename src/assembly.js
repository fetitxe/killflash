import { positiveSection, polygonsOf, extrudeSection, revolveSection } from './sections.js';
import { threadedBody } from './thread-mesh.js';
import { auditAssembly } from './assembly-audit.js';
import { fullLengthCoupon } from './designs.js';
import { enclosingDiameter } from './thread.js';
import { buildSleeve, sleeveDimensions, sleeveNote } from './sleeve.js';
import { clampBand, cutSlots } from './slotted.js';
import { ModelError } from './validation.js';
import { createSection, polygonArea, validateMesh } from './geometry.js';
import { validateConfig, MODES } from './config.js';
import { manadaSection } from './branding.js';
import { PALETTE } from './palette.js';
import { buildCartridge } from './cartridge.js';
import { grooveProfile } from './o-ring.js';

/** Every native handle, including transforms and slices, is owned until finally. */
export function generateAssembly(wasm, input) {
  const d = validateConfig(input), { p, cos } = d;
  const allocated = [];
  const own = object => { allocated.push(object); return object; };
  const cross = polygons => own(positiveSection(wasm, polygons));
  const extrude = (section, height) => own(extrudeSection(wasm, section, height));
  const revolve = profile => {
    const points = polygonArea(profile) < 0 ? [...profile].reverse() : profile;
    return own(revolveSection(wasm, cross([points]), p.segments));
  };
  const buildBody = d.thread ? profile => threadedBody(wasm, d, profile, own) : revolve;
  const subtract = (a, b) => own(a.subtract(b));
  const ring = (z0, z1, inner0, inner1, outer0, outer1) => revolve([[inner0, z0], [outer0, z0], [outer1, z1], [inner1, z1]]);
  function exportPiece(solid, id, labelKey, color) {
    if (solid.status() !== 'NoError' || solid.isEmpty()) throw new ModelError('error.pieceInvalid', { piece: labelKey });
    const raw = solid.getMesh();
    const positions = new Float32Array(raw.numVert * 3);
    if (raw.numProp === 3) positions.set(raw.vertProperties);
    else for (let i = 0; i < raw.numVert; i++) {
      for (let k = 0; k < 3; k++) positions[3 * i + k] = raw.vertProperties[i * raw.numProp + k];
    }
    const indices = new Uint32Array(raw.triVerts);
    const volume = validateMesh(positions, indices);
    // Independent comparison after float32 conversion, on the final boolean solid.
    if (Math.abs(volume - solid.volume()) > Math.max(0.01, volume * 1e-4)) throw new ModelError('error.piecePrecision', { piece: labelKey });
    const plan = polygonsOf(own(solid.project()));
    const rotated = own(solid.rotate([90, 0, 0]));
    const longitudinal = polygonsOf(own(rotated.slice(0))); // local Y = -Z
    let slotCut, sectorCut;
    if (p.mode === 'slotted' && labelKey === 'piece.body') {
      // The first cutter runs along +X. Section its straight part, then
      // bisect the adjacent sector to see the wall and the clamp recess.
      const z = -p.mountLength + (p.slotLength - p.slotWidth / 2) / 2;
      slotCut = polygonsOf(own(solid.slice(z)));
    }
    if (p.mode === 'slotted' && ['piece.body', 'piece.cartridge', 'piece.retainer'].includes(labelKey)) {
      const sector = own(solid.rotate([0, 0, -180 / p.slotCount]));
      sectorCut = polygonsOf(own(own(sector.rotate([90, 0, 0])).slice(0)));
    }
    return { id, labelKey, color, positions, indices, volume, triangles: indices.length / 3,
      bounds: solid.boundingBox(), plan, longitudinal, slotCut, sectorCut };
  }
  try {
    if (p.construction !== 'integral') return auditAssembly(wasm, d,
      buildCartridge(wasm, d, { own, cross, extrude, revolve, buildBody, subtract, ring, exportPiece }));
    const section = createSection(d.gridInput);
    const sheet = subtract(cross([section.outer]), cross(section.holes));
    let body = extrude(sheet, p.height);
    const expected = (polygonArea(section.outer) - section.holes.reduce((v, h) => v + polygonArea(h), 0)) * p.height;
    if (Math.abs(body.volume() - expected) > Math.max(0.01, expected * 1e-4)) throw new ModelError('error.gridVolume');
    const frontProfile = [
      [d.outerAt(0), p.height + p.frameDepth],
      // Circumscribe the grid clipping circle: this collar never clips another
      // sliver from a perimeter aperture and still preserves the radial frame.
      ...(p.frameDepth ? [[d.openingRadius / cos, p.height + p.frameDepth], [d.openingRadius / cos, p.height]] : []),
      [0, p.height], [0, 0],
    ];
    let mount;
    if (!p.mountLength && (p.frameDepth || d.oRings)) {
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
      const outside = [], inside = [];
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
        else if (p.stop === 'shoulder' && z === supportB) inside.push([shoulderRadius, z], ...(z === 0 ? [] : [[inn, z]]));
        else inside.push([p.stop === 'shoulder' && z > supportA && z < supportB ? shoulderRadius : inn, z]);
      }
      mount = buildBody([...outside, ...inside.reverse()]);
      // A single revolved blank avoids almost-coincident trig coordinates at the
      // grid/skirt seam. Only the hex apertures are subtracted from this blank.
      const blank = buildBody([...outside, ...frontProfile, ...inside]);
      body = subtract(blank, extrude(cross(section.holes), p.height));
      if (p.mode === 'slotted') [mount, body] = cutSlots(d, [mount, body], { own, cross, extrude, subtract });
    }
    const sleeve = buildSleeve(d, revolve);
    {
      // Mandatory product signature; no UI or imported configuration can skip it.
      // The planar silhouette is projected toward -Y and clipped to a radial
      // shell. It removes material only from the grid's exterior, Z=0..H,
      // leaving all optical apertures and the coupling/sleeve untouched.
      const radius = d.outerAt(0);
      const profile = cross([manadaSection(p.markHeight)]);
      const prism = own(own(extrude(profile, radius + 1).rotate([90, 0, 0])).translate([0, 0, d.markZ ?? p.height / 2]));
      const shell = ring(0, p.height, radius - p.markDepth, radius - p.markDepth, radius + 1, radius + 1);
      const engraving = own(prism.intersect(shell));
      if (engraving.isEmpty()) throw new ModelError('error.markIntersection');
      body = subtract(body, engraving);
    }
    const components = [exportPiece(body, 'body', 'piece.body', PALETTE.mineral)];
    if (sleeve) components.push(exportPiece(sleeve, 'sleeve', 'piece.sleeve', PALETTE.olive));

    // Cylinders can be sampled at the mouth. Cones, slots and stops need their
    // full functional length: shortening them would change contact or connectivity.
    const fullContact = fullLengthCoupon(p);
    let couponBody, couponSleeve, couponSpan;
    if (d.oRings || d.ribs || d.thread) {
      couponBody = mount;
      couponSleeve = sleeve;
      couponSpan = p.mountLength || p.height;
    } else if (mount) {
      // A sample shorter than the bevel would omit the nominal fit.
      const sample = p.couponLength > p.chamfer ? p.couponLength : (p.chamfer + p.mountLength) / 2;
      couponSpan = fullContact ? p.mountLength : Math.min(p.mountLength, sample);
      const a = -p.mountLength - (p.sleeveLip && sleeve ? p.lipThickness : 0), b = -p.mountLength + couponSpan;
      const extent = Math.max(...[mount, sleeve].filter(Boolean).flatMap(solid => {
        const { min, max } = solid.boundingBox();
        return [max[0], max[1], -min[0], -min[1]];
      })) * 2;
      const clip = own(own(wasm.Manifold.cube([2 * extent, 2 * extent, b - a])).translate([-extent, -extent, a]));
      couponBody = own(mount.intersect(clip));
      if (sleeve) couponSleeve = own(sleeve.intersect(clip));
    } else {
      couponSpan = Math.min(p.height, p.couponLength);
      couponBody = ring(0, couponSpan, d.openingRadius, d.openingRadius, d.outerAt(0), d.outerAt(0));
    }
    const coupons = [exportPiece(couponBody, 'body', 'piece.couponBody', PALETTE.mineral)];
    if (couponSleeve) coupons.push(exportPiece(couponSleeve, 'sleeve', 'piece.couponSleeve', PALETTE.olive));
    const slottedRings = p.mode === 'slotted' && d.oRings;
    const ringNote = slottedRings ? 'note.slottedRings' : d.oRings?.external ? 'note.insertRings' : 'note.integratedRings';
    const couponKey = slottedRings ? 'coupon.slottedRings' : d.oRings?.onRim ? 'coupon.rimRings' : d.oRings?.external ? 'coupon.insertRings' : 'coupon.rings';
    const notes = [sleeve ? sleeveNote(d) : { key: d.thread ? 'note.thread' : d.oRings ? ringNote : p.mode === 'insert' ? 'note.insert' : 'note.outer' }, { key: 'note.nominal' },
      { key: 'note.mark', params: { height: Number(p.markHeight.toFixed(3)), depth: Number(p.markDepth.toFixed(3)) } }];
    if (d.sleeveTransit > 1e-8) notes.push({ key: 'note.sleeveTransit', params: { amount: d.sleeveTransit } });
    if (d.lens?.tipGap != null && d.lens.tipGap <= 0) notes.push({ key: 'note.tipAtLens' });
    if (p.mode === 'slotted' && !slottedRings) notes.push({ key: 'note.slotted' });
    const diameter = d.thread ? enclosingDiameter(components)
      : Math.max(...components.flatMap(c => [c.bounds.max[0] - c.bounds.min[0], c.bounds.max[1] - c.bounds.min[1]]));
    const minZ = Math.min(...components.map(c => c.bounds.min[2])), maxZ = Math.max(...components.map(c => c.bounds.max[2]));
    return auditAssembly(wasm, d, { parameters: p, components, coupons,
      grid: { holes: section.holes, partial: section.partialCells, radius: section.p.innerRadius },
      stats: { diameter, height: p.height, mountLength: p.mountLength,
      totalLength: maxZ - minZ, minZ, maxZ, cells: section.holes.length, closedResiduals: section.closedResiduals,
      volume: components.reduce((s, c) => s + c.volume, 0), triangles: components.reduce((s, c) => s + c.triangles, 0) },
      dimensions: { mode: MODES[p.mode], lens: d.lens, fitEntrance: d.fitEntrance, fitEnd: d.fitEnd, thread: d.thread, oRings: d.oRings,
        opticalFree: d.opticalFree, skirtOuterEntrance: 2 * d.outerAt(-p.mountLength), skirtOuterEnd: 2 * d.outerAt(0),
        ...sleeveDimensions(d),
        taperDegrees: p.shape === 'cone' ? Math.atan((p.diameterEnd - p.diameter) / (2 * p.mountLength)) * 180 / Math.PI : 0 },
      notes, couponDescription: { key: d.thread ? 'coupon.thread' : d.ribs ? 'coupon.ribs' : d.oRings ? couponKey : fullContact ? 'coupon.full' : 'coupon.band', params: { length: couponSpan } } });
  } finally {
    for (const object of allocated.reverse()) object.delete();
  }
}
