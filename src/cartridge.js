import { enclosingDiameter } from './thread.js';
import { sleeveDimensions, sleeveNote } from './sleeve.js';

export function describeCartridge(d, section, components, coupons) {
  const { p } = d, visor = p.construction === 'visor';
  const insert = p.mode === 'insert', recessed = insert && visor;
  const sleeve = p.mode === 'sleeve', slotted = p.mode === 'slotted';
  const gridStart = d.gridStart || 0, ringStart = d.ringStart || 0, standOff = p.gridStandOff || 0;
  const z0 = d.minZ, zb = d.supportZ;
  const notes = [{ key: recessed ? 'note.recessed' : visor ? (sleeve ? 'note.visorSleeve' : d.oRings || slotted || d.thread ? 'note.visorRings' : 'note.cartridgeVisor') : 'note.cartridgeRetainer' }];
  if (insert && !visor) notes.push({ key: 'note.insertPlug' });
  if (p.lensKnown && p.lensRecess === 0)
    notes.push({ key: 'note.seatAtLens' });
  if (!recessed && d.lens?.tipGap != null && d.lens.tipGap <= 0)
    notes.push({ key: 'note.tipAtLens' });
  if (!insert && p.shape === 'cone' && !d.thread) notes.push({ key: 'note.cartCone' });
  if (slotted) notes.push({ key: 'note.clampCartridge' });
  if (sleeve) {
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
