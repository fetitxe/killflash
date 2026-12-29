import { matrixDefaults, resolveMatrix } from './domain/resolution/selection.js';
import { bankFields, exampleSize, transferKeys } from './domain/catalog.js';
import { RING_FIELDS, THREAD_FIELDS } from './domain/bindings.js';
import { SCHEMA_VERSION } from './domain/defaults.js';
import { threaded } from './domain/options.js';

export { SCHEMA_VERSION, resolveMatrix };
export { AXES, choiceConflict, conflict, componentIds } from './domain/options.js';

export { matrixDefaults };
export { upgradeAxes } from './domain/resolution/selection.js';

// Keep independent drafts per construction and mounting surface. In particular
// A for a bore is never copied into A for an outside diameter.
const bankKey = p => bankFields.map(key => p[key]).join('/');
const shared = transferKeys('shared'), integrated = transferKeys('integrated');
const cartridge = transferKeys('cartridge'), liner = transferKeys('liner'), slots = transferKeys('slots');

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
    const key = exampleSize(to);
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
      if (threaded(p)) copyFields(next, p, THREAD_FIELDS);
      if (['rings', 'slotted'].includes(p.retention)) copyFields(next, p, RING_FIELDS);
      if (['sleeve', 'slotted'].includes(p.retention)) {
        const key = exampleSize(p);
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
        if (value === 'rings' && previous) copyFields(result, previous, RING_FIELDS);
        return result;
      }
      if (p.construction !== 'integral') {
        const result = { ...p, mode: next.mode, retention: value, oRingCount: target.oRingCount };
        if (threaded(next)) copyFields(result, next, THREAD_FIELDS);
        copyFields(result, next, liner);
        if (value === 'slotted') copyFields(result, next, slots);
        copyFields(result, next, RING_FIELDS);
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
