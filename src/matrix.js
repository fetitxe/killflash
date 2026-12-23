import { baseParameters, designFor } from './designs.js';
import { O_RING_DEFAULTS } from './o-ring.js';
import { THREAD_DEFAULTS, threaded } from './thread.js';
import { ParameterError } from './validation.js';

export const SCHEMA_VERSION = 5;

// The UI and the file decoder use the same compatibility rules. A disabled
// combination must never fall back to another solid in the worker.
export const AXES = {
  position: ['internal', 'external'],
  shape: ['cylinder', 'cone'],
  construction: ['integral', 'visor', 'retainer'],
  retention: ['direct', 'rings', 'sleeve', 'slotted', 'threaded'],
  stop: ['none', 'flange', 'shoulder'],
};

// Only printable components count here. Commercial rings and clamps are
// listed separately in the assembly summary.
export function componentIds({ construction, retention }) {
  const ids = ['body'];
  if (construction !== 'integral') ids.push('cartridge');
  if (construction === 'retainer') ids.push('retainer');
  if (retention === 'sleeve') ids.push('sleeve');
  return ids;
}

// Evaluate the new construction/interface, not the outgoing solver or grooves.
export function choiceConflict(p, field, value) {
  if (field === 'position') return null;
  const candidate = { ...p, [field]: value };
  if (field === 'construction' && p.construction === 'integral') candidate.calculation = 'extendedRing';
  if (field === 'retention' && value === 'slotted' && p.retention !== value) candidate.oRingCount = 'none';
  return conflict(candidate);
}

export function conflict(p) {
  const internal = p.position === 'internal', cartridge = p.construction !== 'integral';
  const adapter = p.retention === 'sleeve' || p.retention === 'slotted';
  if (threaded(p) && cartridge && p.calculation && p.calculation !== 'extendedRing') return 'error.threadLegacy';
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

export function resolveMatrix(p) {
  for (const [field, values] of Object.entries(AXES)) {
    if (!values.includes(p[field])) throw new ParameterError('error.choice', [field], { field });
  }
  const reason = conflict(p);
  if (reason) throw new ParameterError(reason, ['retention', 'construction', 'shape', 'stop']);
  const rings = p.oRingCount === 'one' || p.oRingCount === 'two';
  if ((!rings && p.oRingCount !== 'none') || (p.retention === 'rings' && !rings) ||
      (rings && !['rings', 'slotted'].includes(p.retention)))
    throw new ParameterError('error.matrixRings', ['retention', 'oRingCount']);
  const mode = p.position === 'internal' ? 'insert'
    : ['sleeve', 'slotted'].includes(p.retention) ? p.retention : 'outer';
  // These two internal identifiers keep the geometry, filenames and analytics compatible.
  return { ...p, mode, design: designFor({ mode, construction: p.construction }) };
}

export function upgradeAxes(p) {
  const position = p.mode === 'insert' ? 'internal' : 'external';
  const retention = ['sleeve', 'slotted'].includes(p.mode) ? p.mode : p.oRingCount === 'none' ? 'direct' : 'rings';
  return resolveMatrix({ ...p, schemaVersion: SCHEMA_VERSION, position, retention });
}

export function matrixDefaults({ position = 'internal', shape = 'cylinder', construction = 'integral',
  retention = 'direct', stop = 'none', oRingCount = retention === 'rings' ? 'one' : 'none' } = {}) {
  const axes = resolveMatrix({ position, shape, construction, retention, stop, oRingCount });
  const p = { ...baseParameters(axes), ...axes, schemaVersion: SCHEMA_VERSION };
  if (threaded(p)) Object.assign(p, THREAD_DEFAULTS);
  if (shape === 'cone') p.diameterEnd = 38;
  if (position === 'internal' && (threaded(p) || construction !== 'integral' || shape === 'cone' || stop !== 'none')) p.mountLength = 14;
  if (position === 'internal' && construction === 'visor') p.frameDepth = 1;
  if (stop === 'shoulder' && retention === 'sleeve') p.sleeveFrontGap = p.stopPosition;
  if (stop === 'shoulder' && retention === 'slotted') p.bridge += p.stopPosition;
  if (retention === 'slotted' && oRingCount === 'two') p.bridge += 2;
  return p;
}

// Keep independent drafts per construction and mounting surface. In particular
// A for a bore is never copied into A for an outside diameter.
const bankKey = p => [p.position, p.shape, p.construction, p.retention].join('/');
const shared = ['diameter', 'diameterEnd', 'mountLength', 'hexSize', 'wall', 'height', 'skirt',
  'rotation', 'segments', 'perimeterPolicy', 'residualWidth', 'chamferMode', 'chamfer'];
const integrated = ['stop', 'stopPosition', 'stopThickness', 'stopOpening', 'shoulderSizing', 'flangeWidth',
  'rim', 'frameDepth', 'openingMode', 'opticalDiameter', 'lensRecess', 'couponLength'];
const cartridge = ['cartridgeRim', 'cartridgeAxialPlay', 'cartridgeClearance', 'gridStandOff',
  'cartridgeBodyWall', 'cartridgeOverlap', 'openingMode', 'opticalDiameter'];
const liner = ['sleeveThickness', 'sleeveLip', 'lipWidth', 'lipThickness', 'sleeveFrontGap',
  'innerFit', 'outerFit', 'interference', 'ribCount', 'ribHeight', 'ribWidth'];
const slots = ['slotCount', 'slotWidth', 'slotLength', 'slotSizing', 'bridge', 'clampPosition',
  'clampWidth', 'clampRecess', 'clampSizing'];

function copyFields(to, from, fields) {
  for (const key of fields) to[key] = from[key];
}

export function createDrafts() {
  let drafts = new Map(), positions = new Map();
  // Only untouched example dimensions may follow a change of stop or ring count.
  // An explicit edit is significant even if it equals the example value.
  let protectedSizes = new Set();
  // Records are replaced, never edited in place. Copy the bank indexes so
  // earlier configurations can share their unchanged parameter records.
  function snapshot() {
    return { drafts: new Map(drafts), positions: new Map(positions), protectedSizes: new Set(protectedSizes) };
  }
  function restore(bank) {
    drafts = new Map(bank.drafts);
    positions = new Map(bank.positions);
    protectedSizes = new Set(bank.protectedSizes);
  }
  function protect(p) { protectedSizes.add(bankKey(p)); }
  function updateExample(from, to) {
    const key = to.retention === 'slotted' ? 'bridge' : to.retention === 'sleeve' ? 'sleeveFrontGap' : null;
    if (!key || protectedSizes.has(bankKey(from)) || from[key] !== matrixDefaults(from)[key]) return to;
    return { ...to, [key]: matrixDefaults(to)[key] };
  }
  function remember(p) {
    drafts.set(bankKey(p), p);
    positions.set(p.position, p);
  }
  function change(p, field, value) {
    remember(p);
    if (field === 'position') return positions.get(value) ?? matrixDefaults({ position: value });
    const target = { ...p, [field]: value };
    if (field === 'stop' || field === 'oRingCount') return updateExample(p, target);
    const previous = drafts.get(bankKey(target));
    if (field === 'retention') {
      target.oRingCount = value === 'rings' ? previous?.oRingCount ?? 'one'
        : value === 'slotted' && (p.construction !== 'integral' || p.shape === 'cylinder' || p.stop !== 'none') ? previous?.oRingCount ?? 'none' : 'none';
    }
    const next = { ...(previous ?? matrixDefaults(target)) };
    if (field === 'shape') {
      // The second measurement and axial reference belong to this surface.
      if (previous) return next;
      if (protectedSizes.has(bankKey(p))) protect(target);
      return { ...target, diameterEnd: p.diameter === next.diameter ? next.diameterEnd : p.diameter,
        mountLength: p.mountLength === 0 && value === 'cone' ? next.mountLength : p.mountLength };
    }
    copyFields(next, p, shared);
    if (p.mode !== 'sleeve' && next.mode !== 'sleeve') next.clearance = p.clearance;
    if (field === 'construction') {
      // L is a measured shoulder depth for a captured insert, a chosen
      // engagement for a plug, and can be zero only for an integrated grid.
      if (p.position === 'internal') {
        if (previous) next.mountLength = previous.mountLength;
        else if (p.mountLength === 0 && value !== 'integral') next.mountLength = matrixDefaults(target).mountLength;
      }
      if (threaded(p)) copyFields(next, p, Object.keys(THREAD_DEFAULTS));
      if (['rings', 'slotted'].includes(p.retention)) copyFields(next, p, Object.keys(O_RING_DEFAULTS));
      if (['sleeve', 'slotted'].includes(p.retention)) {
        const key = p.retention === 'slotted' ? 'bridge' : 'sleeveFrontGap';
        copyFields(next, p, p.retention === 'sleeve' ? liner : slots);
        if (protectedSizes.has(bankKey(p))) protect(next);
        else if (previous && protectedSizes.has(bankKey(previous))) {
          next[key] = previous[key];
          return next;
        }
        // A stored integrated body can restore a shoulder absent on the cartridge.
        if (next.stop !== p.stop) return updateExample(p, next);
      }
      if (!previous && p.calculation === 'extendedRing' && next.calculation === 'extendedRing')
        copyFields(next, p, cartridge);
    } else if (field === 'retention') {
      // Changing direct contact to rings only changes the grooves. Preserve
      // custom cartridge fits, imported references and all other dimensions.
      if (['direct', 'rings'].includes(value) && ['direct', 'rings'].includes(p.retention)) {
        const result = { ...p, retention: value, oRingCount: target.oRingCount };
        if (value === 'rings' && previous) copyFields(result, previous, Object.keys(O_RING_DEFAULTS));
        return result;
      }
      if (p.construction !== 'integral') {
        const result = { ...p, mode: next.mode, retention: value, oRingCount: target.oRingCount };
        if (threaded(next)) copyFields(result, next, Object.keys(THREAD_DEFAULTS));
        copyFields(result, next, liner);
        if (value === 'slotted') copyFields(result, next, slots);
        copyFields(result, next, Object.keys(O_RING_DEFAULTS));
        return result;
      }
      copyFields(next, p, integrated);
      if (threaded(next) && !p.mountLength) next.mountLength = previous?.mountLength ?? matrixDefaults(target).mountLength;
      if (threaded(p) && previous && (previous.mountLength || next.stop === 'none'))
        next.mountLength = previous.mountLength;
      next.oRingCount = target.oRingCount;
      if (previous) return updateExample(previous, next);
    }
    return next;
  }
  function reset(p) {
    const fresh = matrixDefaults(p);
    protectedSizes.delete(bankKey(p));
    remember(fresh);
    return fresh;
  }
  return { change, remember, reset, protect, snapshot, restore };
}
