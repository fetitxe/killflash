import { withKernel, pieceLabel } from './adapters/manifold.js';
import { buildPieces } from './kernel/build.js';
import { auditAssembly } from './assembly-audit.js';
import { enclosingDiameter } from './thread.js';
import { linerColor, sleeveDimensions, sleeveNote } from './sleeve.js';
import { createSection } from './geometry.js';
import { validateConfig } from './io/config.js';
import { MODES } from './io/legacy.js';
import { PALETTE } from './palette.js';
import { describeCartridge } from './cartridge.js';

export function generateAssembly(wasm, input) {
  const d = validateConfig(input), { p } = d;
  const section = createSection(d.gridInput);
  const pieces = withKernel(wasm, p, k => buildPieces(k, d, section));
  // The native construction tree is now gone. Both the audit and the
  // viewer work exclusively from the independently checked mesh copies.
  const integral = p.construction === 'integral';
  const colors = { body: PALETTE.mineral, cartridge: PALETTE.olive, retainer: PALETTE.oxide,
    sleeve: integral ? PALETTE.olive : linerColor };
  const display = (list, coupon) => list.map(({ id, ...mesh }) => ({
    id, labelKey: pieceLabel(id, coupon), color: colors[id], ...mesh,
  }));
  const components = display(pieces.components, false), coupons = display(pieces.coupons, true);
  const model = integral
    ? describeIntegrated(d, section, components, coupons, pieces)
    : describeCartridge(d, section, components, coupons);
  return auditAssembly(wasm, d, model);
}

function describeIntegrated(d, section, components, coupons, { couponSpan, fullContact }) {
  const { p } = d, sleeve = p.mode === 'sleeve';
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
  return { parameters: p, components, coupons,
    grid: { holes: section.holes, partial: section.partialCells, radius: section.p.innerRadius },
    stats: { diameter, height: p.height, mountLength: p.mountLength,
    totalLength: maxZ - minZ, minZ, maxZ, cells: section.holes.length, closedResiduals: section.closedResiduals,
    volume: components.reduce((s, c) => s + c.volume, 0), triangles: components.reduce((s, c) => s + c.triangles, 0) },
    dimensions: { mode: MODES[p.mode], lens: d.lens, fitEntrance: d.fitEntrance, fitEnd: d.fitEnd, thread: d.thread, oRings: d.oRings,
      opticalFree: d.opticalFree, skirtOuterEntrance: 2 * d.outerAt(-p.mountLength), skirtOuterEnd: 2 * d.outerAt(0),
      ...sleeveDimensions(d),
      taperDegrees: p.shape === 'cone' ? Math.atan((p.diameterEnd - p.diameter) / (2 * p.mountLength)) * 180 / Math.PI : 0 },
    notes, couponDescription: { key: d.thread ? 'coupon.thread' : d.ribs ? 'coupon.ribs' : d.oRings ? couponKey : fullContact ? 'coupon.full' : 'coupon.band', params: { length: couponSpan } } };
}
