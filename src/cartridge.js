import { extendedRing } from './designs.js';
import { enclosingDiameter } from './thread.js';
import { grooveProfile } from './o-ring.js';
import { createSection } from './geometry.js';
import { manadaSection } from './branding.js';
import { PALETTE } from './palette.js';
import { ModelError } from './validation.js';
import { buildSleeve, sleeveDimensions, sleeveNote, linerColor } from './sleeve.js';
import { clampBand, cutSlots } from './slotted.js';

function insertProfile(d) {
  const { p, minZ, outerAt, innerAt, bodyRadius, pocketRadius, supportRadius, maxZ, lipZ } = d;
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
    [pocketRadius, d.bodyFront], [pocketRadius, d.seatTop], [supportRadius, d.seatTop],
    [supportRadius, 0], [innerAt(0), 0], [innerAt(minZ), minZ]];
}

/** Separate printable solids, all in their nominal assembled coordinates. */
export function buildCartridge(wasm, d, { own, cross, extrude, revolve, buildBody, subtract, ring, exportPiece }) {
  const { p } = d, visor = p.construction === 'visor';
  const section = createSection(d.gridInput);
  const gridStart = d.gridStart || 0, ringStart = d.ringStart || 0, standOff = p.gridStandOff || 0;
  const at = (solid, z) => z ? own(solid.translate([0, 0, z])) : solid;
  let cartridge = at(extrude(subtract(cross([section.outer]), cross(section.holes)), p.height), gridStart);
  const annulus = subtract(cross([section.outer]), cross([Array.from({ length: p.segments }, (_, i) => {
    const a = i * 2 * Math.PI / p.segments;
    const radius = standOff || extendedRing(p) ? d.openingRadius / d.cos : d.openingRadius;
    return [radius * Math.cos(a), radius * Math.sin(a)];
  })]));
  const couponCartridge = at(extrude(annulus, p.height + standOff), ringStart);
  if (standOff) cartridge = own(cartridge.add(at(extrude(annulus, standOff), ringStart)));
  const insert = p.mode === 'insert', recessed = insert && visor;
  const rin = d.innerAt(0), rout = d.bodyRadius, z0 = d.minZ, zb = d.supportZ;
  const entry = p.chamfer ? [[d.innerAt(z0 + p.chamfer), z0 + p.chamfer], [d.innerAt(z0) + p.chamfer, z0]] : [[d.innerAt(z0), z0]];
  const skirt = [[rin, zb], ...grooveProfile(d.oRings).reverse(), ...entry];
  const slotted = p.mode === 'slotted', band = clampBand(p);
  const outside = [[d.outerAt(z0), z0], ...band.nodes.map(z => [d.outerAt(z) - band.depth(z), z])];
  if (p.shape === 'cone') outside.push([rout, 0]);
  const profile = insert ? insertProfile(d) : visor ? [
    ...outside, [rout, d.maxZ], [d.supportRadius, d.maxZ], [d.supportRadius, d.lipZ],
    [d.pocketRadius, d.lipZ], [d.pocketRadius, zb], ...skirt,
  ] : [
    ...outside, [rout, d.bodyFront],
    [d.pocketRadius, d.bodyFront], [d.pocketRadius, d.seatTop || 0], [d.supportRadius, d.seatTop || 0],
    [d.supportRadius, zb], ...skirt,
  ];
  let body = buildBody(profile);
  if (slotted) [body] = cutSlots(d, [body], { own, cross, extrude, subtract });
  const retainer = visor ? null : revolve([
    [d.supportRadius, d.retainerZ], [d.plugRadius - p.retainerChamfer, d.retainerZ],
    [d.plugRadius, d.retainerZ + p.retainerChamfer], [d.plugRadius, d.bodyFront],
    [rout, d.bodyFront], [rout, d.maxZ], [d.supportRadius, d.maxZ],
  ]);
  const couponBody = body;
  const mark = cross([manadaSection(p.markHeight)]);
  const markZ = d.markZ ?? gridStart + p.height / 2;
  // Extend the cutting shell beyond both tips of the stencil to avoid
  // coincident cap edges after conversion to Float32. The mark uses ≤65% of its band.
  const a = recessed ? markZ - p.markHeight * 0.65 : gridStart;
  const b = recessed ? markZ + p.markHeight * 0.65 : gridStart + p.height;
  const ra = recessed ? d.outerAt(a) : rout, rb = recessed ? d.outerAt(b) : rout;
  const reach = Math.max(ra, rb) + 1;
  const prism = own(own(extrude(mark, reach).rotate([90, 0, 0])).translate([0, 0, markZ]));
  const shell = ring(a, b, ra - p.markDepth, rb - p.markDepth, reach, reach);
  const engraving = own(prism.intersect(shell));
  if (engraving.isEmpty()) throw new ModelError('error.markIntersection');
  body = subtract(body, engraving);
  const sleeve = buildSleeve(d, revolve);
  // Neither intentional plug interference nor sleeve compression may load the grid.
  if (own(body.intersect(cartridge)).volume() > 1e-6
    || (sleeve && own(sleeve.intersect(cartridge)).volume() > 1e-6)
    || (retainer && own(retainer.intersect(cartridge)).volume() > 1e-6)) throw new ModelError('error.cartridgeCollision');
  if (sleeve && p.outerFit >= 0 && own(body.intersect(sleeve)).volume() > 1e-6)
    throw new ModelError('error.sleeveCollision');
  const components = [exportPiece(body, 'body', 'piece.body', PALETTE.mineral), exportPiece(cartridge, 'cartridge', 'piece.cartridge', PALETTE.olive)];
  const coupons = [exportPiece(couponBody, 'body', 'piece.couponBody', PALETTE.mineral), exportPiece(couponCartridge, 'cartridge', 'piece.couponCartridge', PALETTE.olive)];
  if (retainer) {
    components.push(exportPiece(retainer, 'retainer', 'piece.retainer', PALETTE.oxide));
    coupons.push(exportPiece(retainer, 'retainer', 'piece.couponRetainer', PALETTE.oxide));
  }
  const notes = [{ key: recessed ? 'note.recessed' : visor ? (sleeve ? 'note.visorSleeve' : d.oRings || slotted || d.thread ? 'note.visorRings' : 'note.cartridgeVisor') : 'note.cartridgeRetainer' }];
  if (insert && !visor) notes.push({ key: 'note.insertPlug' });
  if (p.lensKnown && p.lensRecess === 0)
    notes.push({ key: 'note.seatAtLens' });
  if (!recessed && d.lens?.tipGap != null && d.lens.tipGap <= 0)
    notes.push({ key: 'note.tipAtLens' });
  if (!insert && p.shape === 'cone' && !d.thread) notes.push({ key: 'note.cartCone' });
  if (slotted) notes.push({ key: 'note.clampCartridge' });
  if (sleeve) {
    components.push(exportPiece(sleeve, 'sleeve', 'piece.sleeve', linerColor));
    coupons.push(exportPiece(sleeve, 'sleeve', 'piece.couponSleeve', linerColor));
    notes.push(sleeveNote(d), { key: 'note.sleevePlay' });
    if (d.sleeveTransit > 1e-8) notes.push({ key: 'note.sleeveTransit', params: { amount: d.sleeveTransit } });
  }
  if (d.oRings) {
    const r = d.oRings;
    notes.push({ key: insert ? 'note.insertRings' : slotted ? 'note.slottedRings' : 'note.oRings' });
    if (visor && !insert) notes.push({ key: r.cartridgeFirst ? 'note.ringBlocked' : 'note.ringPassage', params: { passage: r.passage } });
  } else if (!sleeve && !slotted) notes.push({ key: d.thread ? 'note.thread' : insert ? 'note.insert' : 'note.outer' });
  notes.push({ key: 'note.cartridgeProcess' }, { key: 'note.nominal' });
  if (!p.lensKnown) notes.push({ key: 'note.lensUnknown' });
  const flushContact = visor && standOff === 0 && d.openingRadius + (d.shift ?? d.drift) >= p.visorRimOpening / 2;
  if (flushContact) notes.push({ key: 'note.flushGrid' });
  if (p.cartridgeClearance === 0 || p.cartridgeAxialPlay === 0) notes.push({ key: 'note.zeroPlay' });
  const reference = visor ? { z: zb, innerRadius: p.visorRimOpening / 2, outerRadius: (p.visorRimOuter || p.diameter) / 2 } : null;
  const minZ = sleeve && p.sleeveLip ? d.minZ - p.lipThickness : d.minZ;
  const diameter = d.thread ? enclosingDiameter(components)
    : Math.max(2 * d.bodyRadius, ...components.map(c => c.bounds.max[0] - c.bounds.min[0]));
  return { parameters: p, components, coupons, reference,
    grid: { holes: section.holes, partial: section.partialCells, radius: section.p.innerRadius },
    stats: { diameter, height: p.height, mountLength: p.mountLength,
      totalLength: d.maxZ - minZ, minZ, maxZ: d.maxZ, cells: section.holes.length,
      closedResiduals: section.closedResiduals, volume: components.reduce((sum, c) => sum + c.volume, 0),
      triangles: components.reduce((sum, c) => sum + c.triangles, 0) },
    dimensions: { mode: 'mode.' + p.mode, lens: d.lens, fitEntrance: d.fitEntrance, fitEnd: d.fitEnd, thread: d.thread, oRings: d.oRings,
      ...sleeveDimensions(d), sleevePlay: d.sleevePlay,
      opticalFree: d.opticalFree, skirtOuterEntrance: 2 * d.outerAt(z0), skirtOuterEnd: 2 * d.outerAt(0),
      cartridgeDiameter: 2 * d.cartridgeRadius, pocketDiameter: 2 * d.pocketRadius * d.cos,
      flushContact, frameActual: d.frameActual, gridDiameter: d.gridDiameter, gridStart, ringStart,
      supportZ: zb, shiftedOpticalFree: d.shiftedOpticalFree,
      plugDiameter: visor ? undefined : 2 * d.plugRadius * d.cos,
      seatBearing: d.seatBearing, tipBearing: d.tipBearing, frontBearing: d.frontBearing, rearBearing: d.rearBearing,
      bodyFront: visor ? undefined : d.bodyFront,
      taperDegrees: p.shape === 'cone' ? Math.atan((p.diameterEnd - p.diameter) / (2 * p.mountLength)) * 180 / Math.PI : 0 },
    notes, couponDescription: { key: d.thread ? 'coupon.threadCart' : sleeve ? 'coupon.cartridgeSleeve' : slotted ? 'coupon.cartridgeSlots' : 'coupon.cartridge' } };
}
