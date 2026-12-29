/** @import { Plan, Checks } from './types.js' */
import { ParameterError, required } from './validation.js';
import { quiet } from './limits.js';
import { seatDiameter, sleeveLimits } from './mount-checks.js';

// Reference surfaces are not printable solids. Check straight loading through
// the rigid envelope before adding an optional flexible liner or O-rings.
/** @param {Plan} d @param {Checks} [ctx] */
export function assemblyFit(d, ctx = quiet) {
  const { outside } = ctx;
  const { p, cos, oRings, thread } = d;
  /** @type {import('./types.js').AssemblyFit} */
  const fit = {};
  if (thread) fit.thread = { turns: thread.turns, lead: thread.lead, overlap: thread.crestOverlap };
  else if (p.mountLength) {
    const z = -p.mountLength, h = p.chamfer;
    const insert = p.mode === 'insert';
    const seat = seatDiameter(p);
    const entry = insert ? 2 * Math.max(d.outerAt(z) - h, d.outerAt(z + h))
      : 2 * cos * Math.min(d.innerAt(z) + h, d.innerAt(z + h));
    fit.entry = (insert ? seat - entry : entry - seat) / 2;
  }
  const seatZ = p.stop === 'none' ? 0 : -p.stopPosition;
  const seat = seatDiameter(p);
  if (p.stop === 'flange' || (p.mode === 'insert' && p.construction === 'retainer'))
    fit.flange = (d.outerAt(seatZ) + p.flangeWidth) * cos - seat / 2 - (thread ? required(p.threadDepth) : 0);
  if (p.stop === 'shoulder')
    fit.shoulder = seat / 2 - (thread ? required(p.threadDepth) : 0) - p.stopOpening / (2 * cos);
  if (oRings) fit.land = Math.min(...oRings.lands);
  if (p.mode === 'slotted') {
    fit.bandMargin = Math.min(p.clampPosition - p.chamfer,
      p.slotLength - p.slotWidth / 2 - p.clampPosition - p.clampWidth);
  }
  if (p.mode === 'sleeve' && d.sleeveTransit !== undefined && d.sleeveTransit > 0) fit.transit = d.sleeveTransit;
  if (p.construction === 'integral') return fit;

  const back = p.construction === 'visor';
  const diameter = 2 * required(d.cartridgeRadius);
  const pocket = 2 * required(d.pocketRadius) * cos;
  let passage = pocket;
  if (back && p.mode !== 'insert') {
    // At a linear taper the minimum is at an endpoint or at the end of
    // the bevel. A female thread must clear the smallest crest circle.
    const z = -p.mountLength;
    passage = thread ? Math.min(thread.minorA, thread.minorB) :
      2 * cos * Math.min(d.innerAt(z) + p.chamfer, d.innerAt(z + p.chamfer), d.innerAt(0));
    if (outside('cartDiameter', diameter, '≤', passage, diameter > passage + 1e-8))
      throw new ParameterError('error.loadingPath',
        ['cartDiameter', 'cartridgeClearance', 'diameter', 'diameterEnd', 'chamfer', 'clearance'],
        { diameter, passage, excess: diameter - passage });
  }
  const axial = p.cartridgeAxialPlay, radial = p.cartridgeClearance / 2;
  const low = back ? -axial / 2 : 0;
  // This displacement clears the inscribed polygon in any angular
  // orientation. The larger drift used for bearing checks is not travel.
  fit.travel = { radial, low, high: low + axial };
  fit.loading = /** @type {import('./types.js').Loading} */ ({ back, diameter, passage, radial: Math.max(0, (passage - diameter) / 2) });
  if (back && p.mode === 'sleeve') {
    fit.loading.linerGap = (sleeveLimits(p, d, d.ribs ?? null).minimum - diameter) / 2;
    fit.loading.first = fit.loading.linerGap <= 0 ? 'sleeve' : null;
  }
  if (back && oRings && !oRings.external) {
    fit.loading.ringGap = (required(oRings.passage) - diameter) / 2;
    fit.loading.first = oRings.cartridgeFirst ? 'rings' : null;
  }
  if (!back) {
    fit.plug = { straight: p.retainerLength - p.retainerChamfer,
      entry: (required(d.pocketRadius) - required(d.plugRadius) + p.retainerChamfer) * cos };
  }
  return fit;
}
