import { defaultsForMode } from './legacy-config.js';
import { O_RING_DEFAULTS } from './o-ring.js';
import { RIB_DEFAULTS } from './sleeve-ribs.js';
export const DESIGNS = Object.freeze({
  insert: { mode: 'insert', construction: 'integral' }, outer: { mode: 'outer', construction: 'integral' },
  sleeve: { mode: 'sleeve', construction: 'integral' }, slotted: { mode: 'slotted', construction: 'integral' },
  captured: { mode: 'outer', construction: 'visor' }, plug: { mode: 'outer', construction: 'retainer' },
});
export const designFor = p => p.construction === 'visor' ? 'captured' : p.construction === 'retainer' ? 'plug' : p.mode;
export const extendedRing = p => p.construction !== 'integral' && p.calculation === 'extendedRing';
export function defaultsForDesign(design) {
  const type = DESIGNS[design];
  if (!type) throw new Error('Unknown design');
  return { ...baseParameters(type), schemaVersion: 4, design };
}
export function baseParameters({ mode, construction }) {
  const detachable = construction !== 'integral';
  return { ...defaultsForMode(mode), construction, calculation: detachable ? 'extendedRing' : 'resolved',
    openingMode: 'auto', opticalDiameter: 32, chamferMode: 'auto', slotSizing: 'auto', clampSizing: 'auto', shoulderSizing: 'auto',
    cartSizing: 'auto', cartDiameter: 35, frontFace: construction === 'visor' ? 'flush' : 'measured', visorRimOuter: construction === 'visor' ? null : 40,
    gridStandOff: detachable ? 0.6 : 0, lensRecess: null, ...O_RING_DEFAULTS, ...RIB_DEFAULTS };
}
