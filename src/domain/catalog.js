/** @import { Draft, Field, Group, Metadata, Option, Rule, Transfer, Input } from './catalog-types.js' */
/** @import { FieldId } from './contracts.js' */
import {
  AXES, VALUES, all, any, always, choiceInputs, cone, detachable, extendedRing, fullLengthCoupon, insert,
  mounted, needsRingStop, not, plug, rule, shoulder, showInterference, sleeve, slots, stopped, onRim,
  threaded, visor, withORings, withRibs, secondRing, secondRingID,
} from './options.js';
import { pathsFor, persistenceRule } from './bindings.js';

const byDiameter = rule(['openingMode'], p => p.openingMode === 'custom');
const flush = rule(['frontFace'], p => p.frontFace === 'flush');
const bySize = rule(['cartSizing'], p => p.cartSizing === 'fixed');
const customClamp = rule(['clampSizing'], p => p.clampSizing === 'custom');
const customSlots = rule(['slotSizing'], p => p.slotSizing === 'custom');
// Direct pre-v4 designs supply a measured chamfer without a sizing mode.
const autoChamfer = rule(['chamferMode'], p => p.chamferMode === 'auto');
const customShoulder = rule(['shoulderSizing'], p => p.shoulderSizing === 'custom');
const lip = all(sleeve, rule(['sleeveLip'], p => p.sleeveLip));
const stopSize = all(mounted, stopped);
const byOpening = all(extendedRing, byDiameter);

/** @param {keyof typeof VALUES} key @param {string[]} [labels] @returns {readonly Option[]} */
function choices(key, labels) {
  const values = VALUES[key];
  if (labels && labels.length !== values.length) throw Error('Missing option label ' + key);
  return Object.freeze(values.map((value, i) => /** @type {Option} */ (Object.freeze([
    value, 'option.' + (labels?.[i] ?? key + '.' + value),
  ]))));
}

/** @param {FieldId} key @param {number | true | readonly Option[]} control
 * @param {Rule} [show] @param {Metadata} [meta] */
function field(key, control, show = always, meta = {}) {
  const numeric = typeof control === 'number' || key === 'segments';
  const unit = meta.unit ?? (numeric ? 'mm' : null);
  const integer = unit === 'ribs' || unit === 'slots' || unit === 'starts';
  const widget = typeof control === 'number' ? { step: control }
    : control === true ? { checkbox: true } : { options: control };
  if (meta.transfer) Object.freeze(meta.transfer);
  if (meta.automatic) Object.freeze(meta.automatic);
  const persist = persistenceRule(key);
  const inputs = new Set([...show.inputs, ...persist.inputs, ...(meta.automatic?.when.inputs ?? [])]);
  // Available choices, input bounds and diagnostic targets can depend on
  // other measurements even when the field itself remains visible.
  if (meta.context) Object.freeze(meta.context).forEach(k => inputs.add(k));
  if (key !== 'position' && Object.hasOwn(AXES, key)) choiceInputs.forEach(k => inputs.add(k));
  // Mode is derived from these two axes. Keep it as a valid legacy input too.
  if (inputs.has('mode')) { inputs.add('position'); inputs.add('retention'); }
  const dependencies = Object.freeze([...inputs]);
  return { key, show, persist, dependencies, ...widget, numeric, integer, label: 'field.' + key,
    hint: 'hint.' + key, paths: pathsFor(key), ...meta, ...(unit ? { unit } : {}) };
}

/** @param {string} group @param {ReturnType<typeof field>[]} fields
 * @param {boolean} [advanced] @returns {Group} */
function section(group, fields, advanced = true) {
  return Object.freeze([group, Object.freeze(fields.map(f => Object.freeze({ ...f, group }))), advanced]);
}

// Group order is presentation order. The file adapter has its own stable order.
// Automatic values link the control used in the inspector and the possible
// sources of a diagnostic. Numeric constraints stay with the relevant solver.
export const GROUPS = Object.freeze([
  section('group.mode', [
    field('position', choices('position'), always, { segmented: true }),
    field('shape', choices('shape'), always, { segmented: true }),
    field('construction', choices('construction'), always, { segmented: true }),
    field('retention', choices('retention')),
    field('stop', choices('stop'), any(all(not(detachable), mounted), stopped),
      { transfer: ['integrated'], context: insert.inputs }),
  ], false),
  section('group.diameter', [
    field('diameter', 0.1, always, { symbol: 'A', measured: true, transfer: ['shared'] }),
    field('diameterEnd', 0.1, cone, { symbol: 'A2', measured: true, transfer: ['shared'] }),
    field('mountLength', 0.1, always, { hint: 'hint.engagement', symbol: 'L', transfer: ['shared'] }),
    field('frontFace', choices('frontFace', ['frontFaceFlush', 'frontFaceMeasured']), visor),
    field('visorRimOuter', 0.1, all(visor, not(flush)), {
      symbol: 'B', measured: true, context: cone.inputs,
      automatic: { when: all(visor, flush), control: 'frontFace', sources: p => [cone(p) ? 'diameterEnd' : 'diameter', 'frontFace'] },
    }),
    field('visorRimOpening', 0.1, visor, { hint: 'hint.frontOpening', symbol: 'C', measured: true }),
  ], false),
  section('group.hexSize', [
    field('hexSize', 0.1, always, { transfer: ['shared'] }),
    field('wall', 0.05, always, { transfer: ['shared'] }),
    field('height', 0.1, always, { transfer: ['shared'] }),
  ], false),
  section('group.thread', [
    field('threadPitch', 0.05, threaded, { symbol: 'T' }),
    field('threadDepth', 0.01, threaded, { symbol: 'h' }),
    field('threadAngle', 1, threaded, { symbol: 'α', unit: 'degrees' }),
    field('threadFlat', 0.01, threaded, { symbol: 'F' }),
    field('threadStarts', 1, threaded, { unit: 'starts' }),
    field('threadHand', choices('threadHand', ['threadRight', 'threadLeft']), threaded),
    field('threadRunout', 0.05, threaded),
    field('threadRelief', 0.1, threaded),
  ]),
  section('group.sleeve', [
    field('sleeveThickness', 0.1, sleeve, { transfer: ['liner'] }),
    field('innerFit', 0.05, sleeve, { signed: true, transfer: ['liner'] }),
    field('outerFit', 0.05, sleeve, { signed: true, transfer: ['liner'] }),
    field('ribCount', 1, sleeve, { unit: 'ribs', transfer: ['liner'] }),
    field('ribHeight', 0.05, withRibs, { transfer: ['liner'] }),
    field('ribWidth', 0.1, withRibs, { transfer: ['liner'] }),
    field('interference', true, showInterference, { transfer: ['liner'] }),
    field('sleeveFrontGap', 0.1, sleeve, { protectsSize: true, exampleSize: 'sleeve', transfer: ['liner'] }),
    field('sleeveLip', true, sleeve, { transfer: ['liner'] }),
    field('lipWidth', 0.1, lip, { transfer: ['liner'] }),
    field('lipThickness', 0.1, lip, { transfer: ['liner'] }),
  ]),
  section('group.slots', [
    field('slotCount', 1, slots, { unit: 'slots', transfer: ['slots'] }),
    field('slotWidth', 0.1, slots, { transfer: ['slots'] }),
    field('slotSizing', choices('slotSizing', ['automatic', 'custom']), slots, { protectsSize: true, transfer: ['slots'] }),
    field('bridge', 0.1, slots, { protectsSize: true, exampleSize: 'slotted', transfer: ['slots'] }),
    field('slotLength', 0.1, all(slots, customSlots), {
      protectsSize: true, transfer: ['slots'],
      automatic: { when: all(slots, not(customSlots)), control: 'bridge', sources: () => ['mountLength', 'bridge', 'slotWidth', 'slotSizing'] },
    }),
    field('clampWidth', 0.1, slots, { hint: 'hint.hardwareWidth', symbol: 'W', transfer: ['slots'] }),
    field('clampSizing', choices('clampSizing', ['automatic', 'custom']), slots, { transfer: ['slots'] }),
    field('clampPosition', 0.1, all(slots, customClamp), {
      transfer: ['slots'],
      automatic: { when: all(slots, not(customClamp)), control: 'clampSizing', sources: () => ['mountLength', 'clampWidth', 'clampSizing'] },
    }),
    field('clampRecess', 0.1, slots, { transfer: ['slots'] }),
  ]),
  section('group.retention', [
    field('oRingCount', choices('oRingCount', ['noRing', 'oneRing', 'twoRings']), any(slots, withORings),
      { context: needsRingStop.inputs }),
    field('oRingSection', 0.1, withORings, { symbol: 'd' }),
    field('oRingID', 0.1, withORings, { symbol: 'J', nullable: true }),
    field('oRingSecondID', 0.1, secondRingID, { symbol: 'J2', nullable: true }),
    field('oRingSqueeze', 1, withORings, { unit: 'percent' }),
    field('oRingPosition', 0.1, withORings, { nullable: true }),
    field('oRingSecondPosition', 0.1, secondRing, { nullable: true }),
  ]),
  section('group.cartridge', [
    field('cartridgeRim', 0.1, all(detachable, not(byOpening)), {
      label: 'field.minimumFrame', hint: 'hint.minimumFrame', transfer: ['cartridge'],
      automatic: { when: byOpening, control: 'opticalDiameter', sources: () => ['opticalDiameter', 'openingMode'] },
    }),
    field('gridStandOff', 0.01, detachable, { transfer: ['cartridge'] }),
    field('cartSizing', choices('cartSizing', ['automatic', 'fixedDiameter']), detachable),
    field('cartDiameter', 0.1, all(detachable, bySize), {
      automatic: { when: all(detachable, not(bySize)), control: 'cartSizing', sources: () => ['cartSizing', 'cartridgeClearance', 'diameter'] },
    }),
    field('cartridgeOverlap', 0.1, detachable, { transfer: ['cartridge'] }),
    field('cartridgeClearance', 0.05, detachable, { transfer: ['cartridge'] }),
    field('cartridgeAxialPlay', 0.05, detachable, { transfer: ['cartridge'] }),
  ]),
  section('group.plugMount', [
    field('cartridgeSeat', 0.1, plug),
    field('retainerThickness', 0.1, plug),
    field('retainerLength', 0.1, plug),
    field('retainerInterference', 0.01, plug),
    field('retainerChamfer', 0.05, plug),
  ]),
  section('group.fits', [
    field('clearance', 0.05, not(sleeve)),
    field('skirt', 0.1, mounted, { transfer: ['shared'] }),
    field('rim', 0.1, not(detachable), { transfer: ['integrated'] }),
    field('frameDepth', 0.1, not(plug), { transfer: ['integrated'] }),
    field('cartridgeBodyWall', 0.1, all(detachable, not(all(visor, insert))), { transfer: ['cartridge'] }),
    field('chamferMode', choices('chamferMode', ['automatic', 'custom']), mounted, { hint: 'hint.autoChamfer', transfer: ['shared'] }),
    field('chamfer', 0.05, all(mounted, not(autoChamfer)), {
      transfer: ['shared'],
      automatic: { when: all(mounted, autoChamfer), control: 'chamferMode', sources: () => ['chamferMode', 'skirt', 'mountLength'] },
    }),
  ]),
  section('group.stop', [
    field('stopPosition', 0.1, stopSize, { symbol: 'P', transfer: ['integrated'] }),
    field('stopThickness', 0.1, stopSize, { transfer: ['integrated'] }),
    field('shoulderSizing', choices('shoulderSizing', ['automatic', 'custom']), shoulder, { transfer: ['integrated'] }),
    field('stopOpening', 0.1, all(shoulder, customShoulder), {
      transfer: ['integrated'],
      automatic: { when: all(shoulder, not(customShoulder)), control: 'shoulderSizing', sources: () => ['shoulderSizing', 'stopPosition', 'opticalDiameter'] },
    }),
    field('flangeWidth', 0.1, any(rule(['stop'], p => p.stop === 'flange'), all(insert, plug)), { transfer: ['integrated'] }),
  ]),
  section('group.reference', [
    field('openingMode', choices('openingMode', ['automatic', 'custom']), always, {
      transfer: ['integrated', 'cartridge'], context: extendedRing.inputs,
    }),
    field('opticalDiameter', 0.1, byDiameter, {
      transfer: ['integrated', 'cartridge'], context: extendedRing.inputs,
      automatic: { when: not(byDiameter), control: 'openingMode', sources: p => ['openingMode', detachable(p) ? 'cartridgeRim' : 'rim'] },
    }),
    field('lensRecess', 0.1, always, {
      hint: 'hint.lensOptional', symbol: 'R', nullable: true, measured: true, transfer: ['integrated'], context: ['calculation'],
    }),
  ]),
  section('group.perimeterPolicy', [
    field('perimeterPolicy', choices('perimeterPolicy'), always, { transfer: ['shared'] }),
    field('residualWidth', 0.1, rule(['perimeterPolicy'], p => p.perimeterPolicy === 'close'), { transfer: ['shared'] }),
    field('rotation', 1, always, { unit: 'degrees', signed: true, transfer: ['shared'] }),
    field('segments', choices('segments'), always, { unit: 'segments', transfer: ['shared'] }),
    field('couponLength', 0.1, not(fullLengthCoupon), { transfer: ['integrated'] }),
  ]),
]);
export const FIELDS = Object.freeze(GROUPS.flatMap(([, fields]) => fields));
const index = new Map(FIELDS.map(f => [f.key, f]));
if (index.size !== FIELDS.length) throw Error('Duplicate parameter');

/** @param {FieldId} key */
export function fieldFor(key) {
  const value = index.get(key);
  if (!value) throw Error('Unknown field ' + key);
  return value;
}

/** @param {FieldId} key */
export const fieldUnit = key => index.get(key)?.unit ?? null;
/** @param {FieldId} key */
export const isCount = key => index.get(key)?.integer ?? false;
/** @param {FieldId} key */
export const isMeasurement = key => index.get(key)?.measured ?? false;
/** @param {FieldId} key @param {Draft} p */
export const automatic = (key, p) => index.get(key)?.automatic?.when(p) ?? false;
/** @param {FieldId} key @param {Draft} p */
export function editableField(key, p) {
  const spec = fieldFor(key).automatic;
  return spec?.when(p) ? spec.control : key;
}

/** @param {FieldId | 'mode' | 'design' | 'lensDistance'} key @param {Draft} p */
export function errorSources(key, p) {
  if (key === 'mode') return ['position'];
  if (key === 'design') return ['construction'];
  if (key === 'lensDistance') return ['lensRecess'];
  const spec = index.get(key)?.automatic;
  return spec?.when(p) ? spec.sources(p) : [key];
}

// Preserve the distinction between an unknown measurement, an automatic
// size, and an unfinished number. The DOM adapter retains raw text/precision.
/** @param {Field} f @param {string} value @param {boolean} badInput */
export function parseValue(f, value, badInput) {
  if (!f.numeric) return value;
  if (badInput) return NaN;
  if (value === '') return f.nullable ? null : NaN;
  return Number(value);
}

/** @param {Field} f @param {Draft} p */
export function minimum(f, p) {
  if (f.key === 'lensRecess') return p.calculation === 'legacy' ? null : 0;
  if (f.signed || !f.step) return null;
  return f.integer && f.key !== 'ribCount' ? 1 : 0;
}

/** @param {Field} f @param {Draft} p */
export function optionsFor(f, p) {
  if (!f.options) return [];
  if (f.key === 'openingMode' && extendedRing(p)) return choices('openingMode', ['byRing', 'byGrid']);
  if (f.key === 'oRingCount' && !slots(p) && withORings(p)) return f.options.filter(([value]) => value !== 'none');
  if (f.key === 'stop') return f.options.filter(([value]) => value !== (insert(p) ? 'shoulder' : 'flange'));
  return f.options;
}

/** @param {string} value @param {Draft} p */
export const ringDisabled = (value, p) => value !== 'none' && needsRingStop(p);

export const MEASUREMENT_SYMBOLS = Object.freeze(Object.fromEntries(
  FIELDS.filter(f => f.symbol).map(f => [f.key, f.symbol])));
/** @param {Draft} p */
export const measurementSymbols = p => ({
  ...MEASUREMENT_SYMBOLS, diameter: cone(p) ? 'A1' : 'A',
  oRingID: cone(p) && p.oRingCount === 'two' ? 'J1' : 'J',
});

/** @param {Draft} p @returns {readonly Group[]} */
export function groupsFor(p) {
  /** @type {Map<FieldId, string>} */
  const targets = new Map();
  if (extendedRing(p)) {
    targets.set('openingMode', 'group.cartridge');
    targets.set('opticalDiameter', 'group.cartridge');
  }
  if (threaded(p)) targets.set('clearance', 'group.thread');
  return GROUPS.map(([title, items, advanced]) => {
    const own = items.filter(f => !targets.has(f.key));
    const moved = FIELDS.filter(f => targets.get(f.key) === title);
    return [title, title === 'group.thread' ? [...own, ...moved] : [...moved, ...own], advanced];
  });
}

/** @param {Transfer} scope */
export const transferKeys = scope => Object.freeze(FIELDS.filter(f => f.transfer?.includes(scope)).map(f => f.key));
export const bankFields = Object.freeze(['position', 'shape', 'construction', 'retention']);
/** @param {import('./catalog-types.js').Draft} p */
export const bankKey = p => bankFields.map(key => p[/** @type {keyof Draft} */ (key)]).join('/');
export const exampleSizes = Object.freeze(FIELDS.filter(f => f.exampleSize).map(f => f.key));
/** @param {Draft} p */
export const exampleSize = p => exampleSizes.find(key => fieldFor(key).exampleSize === p.retention);

/** @param {Input} key */
export const affectedBy = key => FIELDS.filter(f => f.dependencies.includes(key)).map(f => f.key);

// Position in the drawing is independent of form order. Applicability and
// the symbol come from the same fields as the corresponding controls.
/** @type {readonly FieldId[]} */
const guideOrder = ['diameter', 'diameterEnd', 'mountLength', 'visorRimOuter', 'visorRimOpening', 'stopPosition'];
/** @type {readonly FieldId[]} */
const detailOrder = ['lensRecess', 'threadPitch', 'threadDepth', 'threadFlat', 'threadAngle',
  'clampWidth', 'oRingID', 'oRingSecondID', 'oRingSection'];
/** @param {Draft} p */
export const guideFields = p => guideOrder.map(fieldFor).filter(f =>
  f.show(p) && !(f.key === 'mountLength' && onRim(p)));

/** @param {Draft} p */
export function detailFields(p) {
  /** @type {Record<string, FieldId[]>} */
  const groups = {};
  for (const key of detailOrder) {
    const f = fieldFor(key);
    if (f.show(p)) (groups[f.group] ??= []).push(key);
  }
  return groups;
}
