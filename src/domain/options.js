/** @import { Draft, Input, Predicate, Rule } from './catalog-types.js' */
/** @import { Axes, PieceId } from './contracts.js' */

// One set of choices for selection, file decoding and solver validation.
export const AXES = Object.freeze({
  position: Object.freeze(['internal', 'external']),
  shape: Object.freeze(['cylinder', 'cone']),
  construction: Object.freeze(['integral', 'visor', 'retainer']),
  retention: Object.freeze(['direct', 'rings', 'sleeve', 'slotted', 'threaded']),
  stop: Object.freeze(['none', 'flange', 'shoulder']),
});
const sizing = Object.freeze(['auto', 'custom']);
export const VALUES = Object.freeze({
  ...AXES, frontFace: Object.freeze(['flush', 'measured']), threadHand: Object.freeze(['right', 'left']),
  slotSizing: sizing, clampSizing: sizing, chamferMode: sizing, shoulderSizing: sizing, openingMode: sizing,
  cartSizing: Object.freeze(['auto', 'fixed']), oRingCount: Object.freeze(['none', 'one', 'two']),
  perimeterPolicy: Object.freeze(['clip', 'close']), segments: Object.freeze([96, 192, 384]),
});

/** @param {readonly Input[]} inputs @param {Predicate} test @returns {Rule} */
export function rule(inputs, test) {
  return Object.freeze(Object.assign(test, { inputs: Object.freeze([...new Set(inputs)]) }));
}
/** @param {Rule[]} rules */
export function all(...rules) {
  return rule(rules.flatMap(r => r.inputs), p => rules.every(r => r(p)));
}
/** @param {Rule[]} rules */
export function any(...rules) {
  return rule(rules.flatMap(r => r.inputs), p => rules.some(r => r(p)));
}
/** @param {Rule} r */
export const not = r => rule(r.inputs, p => !r(p));

export const always = rule([], () => true);
export const cone = rule(['shape'], p => p.shape === 'cone');
export const insert = rule(['mode'], p => p.mode === 'insert');
export const sleeve = rule(['mode'], p => p.mode === 'sleeve');
export const slots = rule(['mode'], p => p.mode === 'slotted');
export const detachable = rule(['construction'], p => p.construction !== 'integral');
export const visor = rule(['construction'], p => p.construction === 'visor');
export const plug = rule(['construction'], p => p.construction === 'retainer');
export const mounted = rule(['mountLength'], p => p.mountLength > 0);
export const stopped = rule(['stop'], p => p.stop !== 'none');
export const shoulder = rule(['stop'], p => p.stop === 'shoulder');
export const threaded = rule(['retention'], p => p.retention === 'threaded');
export const metricAvailable = all(threaded, rule(['shape'], p => p.shape === 'cylinder'));
export const onRim = all(insert, not(cone), not(stopped), not(detachable), not(threaded),
  rule(['mountLength'], p => p.mountLength === 0));
export const extendedRing = all(detachable, rule(['calculation'], p => p.calculation === 'extendedRing'));
export const withRibs = all(sleeve, rule(['ribCount'], p => p.ribCount > 0));
/** @param {Pick<Draft, 'innerFit' | 'ribHeight'>} p */
export const crestFit = p => p.innerFit - 2 * p.ribHeight;
export const showInterference = all(sleeve, any(
  rule(['innerFit', 'outerFit', 'interference'], p => p.innerFit < 0 || p.outerFit < 0 || p.interference),
  all(cone, rule(['diameterEnd', 'diameter'], p => p.diameterEnd > p.diameter)),
  all(withRibs, rule(['innerFit', 'ribHeight'], p => crestFit(p) < 0)),
));
export const supportsORings = rule(['mode'], p => ['outer', 'insert', 'slotted'].includes(p.mode));
export const twoRings = rule(['oRingCount'], p => p.oRingCount === 'two');
export const withORings = all(supportsORings, rule(['oRingCount'], p => p.oRingCount === 'one' || p.oRingCount === 'two'));
export const secondRing = all(withORings, twoRings);
export const secondRingID = all(secondRing, cone);
export const needsRingStop = all(supportsORings, cone, not(detachable),
  rule(['stop', 'mode'], p => p.stop !== (insert(p) ? 'flange' : 'shoulder')));
/** @param {Pick<Draft, 'mode'>} p */
export const ringStopError = p => p.mode === 'insert' ? 'error.ringFlange'
  : p.mode === 'slotted' ? 'error.slotRingShoulder' : 'error.ringShoulder';
export const fullLengthCoupon = any(detachable, cone, slots, stopped, withORings, withRibs, threaded);

// Direct v3/v4 calculations carry the sleeve in mode, before v5 split the axes.
/** @param {Pick<Axes, 'construction'> & Partial<Pick<Axes, 'retention'>> & { mode?: import('./contracts.js').Mode }} p */
export function componentIds({ construction, retention, mode }) {
  /** @type {PieceId[]} */
  const ids = ['body'];
  if (construction !== 'integral') ids.push('cartridge');
  if (construction === 'retainer') ids.push('retainer');
  if ((retention ?? mode) === 'sleeve') ids.push('sleeve');
  return ids;
}

/** @typedef {Axes & Partial<Pick<Draft, 'oRingCount' | 'calculation'>>} Selection */
/** @type {readonly (keyof Selection)[]} */
export const choiceInputs = Object.freeze(['position', 'shape', 'construction', 'retention', 'stop', 'oRingCount', 'calculation']);
// Evaluate the target, including the strategy chosen for a new cartridge.
/** @param {Selection} p @param {keyof Selection} field @param {string} value */
export function choiceConflict(p, field, value) {
  if (field === 'position') return null;
  const { position, shape, construction, retention, stop, calculation, oRingCount } = p;
  const candidate = { position, shape, construction, retention, stop,
    ...(calculation && { calculation }), ...(oRingCount && { oRingCount }), [field]: value };
  if (field === 'construction' && p.construction === 'integral') candidate.calculation = 'extendedRing';
  if (field === 'retention' && value === 'slotted' && p.retention !== value) candidate.oRingCount = 'none';
  return conflict(candidate);
}

/** @param {Selection} p */
export function conflict(p) {
  const internal = p.position === 'internal', cartridge = p.construction !== 'integral';
  const adapter = p.retention === 'sleeve' || p.retention === 'slotted';
  if (p.retention === 'threaded' && cartridge && p.calculation && p.calculation !== 'extendedRing') return 'error.threadLegacy';
  if (cartridge && p.stop !== 'none') return 'error.cartridgeAxes';
  if (cartridge && (internal || p.shape === 'cone') && p.calculation && p.calculation !== 'extendedRing') return 'error.surfaceLegacy';
  if (cartridge && adapter && p.calculation && p.calculation !== 'extendedRing') return 'error.adapterLegacy';
  if (internal && adapter) return 'error.externalOnly';
  if (p.stop !== 'none' && p.stop !== (internal ? 'flange' : 'shoulder')) return 'error.stopMode';
  if (!cartridge && p.shape === 'cone' && p.stop === 'none' &&
      (p.retention === 'rings' || (p.retention === 'slotted' && p.oRingCount !== 'none')))
    return internal ? 'error.ringFlange' : adapter ? 'error.slotRingShoulder' : 'error.ringShoulder';
  return null;
}

/** @param {Selection} p */
export function validRingSelection(p) {
  const rings = p.oRingCount === 'one' || p.oRingCount === 'two';
  return rings ? p.retention === 'rings' || p.retention === 'slotted'
    : p.oRingCount === 'none' && p.retention !== 'rings';
}

/** @param {Pick<Axes, 'position' | 'retention'>} p @returns {import('./contracts.js').Mode} */
export function modeFor(p) {
  if (p.position === 'internal') return 'insert';
  return p.retention === 'sleeve' || p.retention === 'slotted' ? p.retention : 'outer';
}
