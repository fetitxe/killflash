/** @import { Mode, Axes } from './contracts.js' */
export const SCHEMA_VERSION = 5;
export const LEGACY_VERSION = 3;

// Frozen historical seeds retain the decoding semantics of unversioned
// designs and v1–v4. New selections apply their own overrides below.
export const DEFAULTS = Object.freeze({ hexSize: 3, diameter: 40, height: 8, wall: 0.6, rim: 1.2, clearance: 0.2, rotation: 0, segments: 192 });
export const CARTRIDGE_DEFAULTS = Object.freeze({
  construction: 'integral', cartridgeRim: 1.2, cartridgeClearance: 0.2,
  cartridgeAxialPlay: 0.2, cartridgeOverlap: 0.4, cartridgeBodyWall: 1.2,
  cartridgeSeat: 1, retainerThickness: 0.8, retainerLength: 3,
  retainerInterference: 0.1, retainerChamfer: 0.3,
  visorRimOpening: 33,
});
export const CONFIG_DEFAULTS = Object.freeze({
  ...DEFAULTS, ...CARTRIDGE_DEFAULTS, schemaVersion: LEGACY_VERSION, mode: 'insert', shape: 'cylinder', diameterEnd: 40,
  mountLength: 0, skirt: 1.6, opticalDiameter: 0, frameDepth: 0, chamfer: 0,
  stop: 'none', stopPosition: 2, stopThickness: 1, stopOpening: 32, flangeWidth: 2,
  sleeveThickness: 1.2, innerFit: 0.2, outerFit: 0.2, interference: false,
  sleeveFrontGap: 1, sleeveLip: false, lipWidth: 1.5, lipThickness: 1,
  slotCount: 6, slotWidth: 1.2, slotLength: 9, bridge: 2,
  clampPosition: 2, clampWidth: 4, clampRecess: 0,
  lensKnown: false, lensDistance: 15,
  perimeterPolicy: 'clip', residualWidth: 0.8, couponLength: 5,
  mark: true,
});
export const THREAD_DEFAULTS = Object.freeze({
  threadPitch: 1, threadDepth: 0.35, threadAngle: 60, threadFlat: 0.2,
  threadStarts: 1, threadHand: 'right', threadRunout: 0.5, threadRelief: 1,
});
export const O_RING_DEFAULTS = Object.freeze({
  oRingCount: 'none', oRingID: null, oRingSecondID: null, oRingSection: 1, oRingSqueeze: 15,
  oRingPosition: null, oRingSecondPosition: null,
});
export const RIB_DEFAULTS = Object.freeze({ ribCount: 0, ribHeight: 0.1, ribWidth: 1.2 });

/** @param {Mode} mode */
export function modeDefaults(mode) {
  return { ...CONFIG_DEFAULTS, mode, ...(mode === 'insert' ? {} : { mountLength: 14, opticalDiameter: 32, frameDepth: 1, chamfer: 0.4 }) };
}

/** @param {{mode: Mode, construction: Axes['construction']}} input */
export function baseParameters({ mode, construction }) {
  const detachable = construction !== 'integral';
  return { ...modeDefaults(mode), construction, calculation: detachable ? 'extendedRing' : 'resolved',
    openingMode: 'auto', opticalDiameter: 32, chamferMode: 'auto', slotSizing: 'auto', clampSizing: 'auto', shoulderSizing: 'auto',
    cartSizing: 'auto', cartDiameter: 35, frontFace: construction === 'visor' ? 'flush' : 'measured', visorRimOuter: construction === 'visor' ? null : 40,
    gridStandOff: detachable ? 0.6 : 0, lensRecess: null, ...O_RING_DEFAULTS, ...RIB_DEFAULTS };
}

/** @param {Axes & {mode: Mode, design: string, oRingCount: 'none' | 'one' | 'two'}} axes */
export function selectionDefaults(axes) {
  const { position, shape, construction, retention, stop, oRingCount } = axes;
  const base = baseParameters(axes);
  const longInsert = position === 'internal' &&
    (retention === 'threaded' || construction !== 'integral' || shape === 'cone' || stop !== 'none');
  const allowance = retention === 'slotted'
    ? (stop === 'shoulder' ? base.stopPosition : 0) + (oRingCount === 'two' ? 2 : 0) : 0;
  return {
    ...base, ...axes, schemaVersion: SCHEMA_VERSION,
    diameterEnd: shape === 'cone' ? 38 : base.diameterEnd,
    mountLength: longInsert ? 14 : base.mountLength,
    frameDepth: position === 'internal' && construction === 'visor' ? 1 : base.frameDepth,
    sleeveFrontGap: stop === 'shoulder' && retention === 'sleeve' ? base.stopPosition : base.sleeveFrontGap,
    bridge: base.bridge + allowance,
    ...(retention === 'threaded' ? THREAD_DEFAULTS : {}),
  };
}
