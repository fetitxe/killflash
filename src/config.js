import { outside, guide } from './limits.js';
import { assemblyFit } from './assembly-audit.js';
import { checkBearing, checkEntry, checkPrecision, faceLimit, lensClearance, lensDatum, seatDiameter } from './mount-checks.js';
import { sizeSlots } from './slotted.js';
import { dimensions as check, ParameterError } from './validation.js';
import { migrateConfig as migrateLegacy, validateConfig as validateLegacy } from './legacy-config.js';
import { DESIGNS, defaultsForDesign, designFor, fullLengthCoupon } from './designs.js';
import { solveCartridge } from './cartridge-solver.js';
import { O_RING_DEFAULTS, solveORings, supportsORings, withORings } from './o-ring.js';
import { automaticMark } from './branding.js';
import { RIB_DEFAULTS, withRibs } from './sleeve-ribs.js';
import { matrixDefaults, resolveMatrix, upgradeAxes, SCHEMA_VERSION } from './matrix.js';
import { THREAD_DEFAULTS, solveThread, checkThreadSeat, femaleDepth, threaded } from './thread.js';
import { entryChamfer, mountProfile } from './mount-profile.js';
import { DEFAULTS as ORIGINAL_FIELDS } from './geometry.js';
export { MODES, CONFIG_DEFAULTS, defaultsForMode } from './legacy-config.js';
export { DESIGNS, defaultsForDesign, designFor } from './designs.js';
export { SCHEMA_VERSION };
const GROUPS = {
  optic: ['shape', 'diameter', 'diameterEnd', 'frontFace', 'visorRimOpening', 'visorRimOuter', 'lensRecess'],
  grid: ['hexSize', 'wall', 'height', 'rim', 'cartridgeRim', 'openingMode', 'opticalDiameter', 'gridStandOff'],
  body: ['mountLength', 'skirt', 'frameDepth', 'chamferMode', 'chamfer', 'stop', 'stopPosition', 'stopThickness', 'stopOpening', 'shoulderSizing', 'flangeWidth', 'sleeveThickness', 'sleeveFrontGap', 'sleeveLip', 'lipWidth', 'lipThickness', 'slotCount', 'slotWidth', 'slotLength', 'slotSizing', 'bridge', 'clampPosition', 'clampWidth', 'clampRecess', 'clampSizing', 'cartSizing', 'cartDiameter', 'cartridgeOverlap', 'cartridgeBodyWall', 'cartridgeSeat', 'retainerThickness', 'retainerLength', 'retainerChamfer'],
  fit: ['clearance', 'innerFit', 'outerFit', 'interference', 'cartridgeClearance', 'cartridgeAxialPlay', 'retainerInterference'],
  printing: ['rotation', 'segments', 'perimeterPolicy', 'residualWidth', 'couponLength'],
};
function ringFields(p) {
  if (!withORings(p)) return [];
  return Object.keys(O_RING_DEFAULTS).filter(key => {
    if (key === 'oRingSecondPosition') return p.oRingCount === 'two';
    if (key === 'oRingSecondID') return p.shape === 'cone' && p.oRingCount === 'two';
    return true;
  });
}
export function serializeConfig(p) {
  // One public format, including direct library exports of historical records.
  if (p?.schemaVersion !== SCHEMA_VERSION || p.mount) p = validateConfig(toEditorConfig(p).config).p;
  const output = { schemaVersion: SCHEMA_VERSION, calculation: p.calculation };
  for (const [group, keys] of Object.entries(GROUPS)) output[group] = Object.fromEntries(keys.map(key => [key, p[key]]));
  resolveMatrix(p);
  output.mount = { position: p.position, surface: p.shape };
  output.construction = { type: p.construction === 'integral' ? 'integral' : 'cartridge',
    retainer: { integral: 'none', visor: 'visor', retainer: 'plug' }[p.construction] };
  const clamp = p.retention === 'slotted';
  output.retention = { body: clamp ? 'slotted' : 'rigid', clamp,
    interface: p.oRingCount !== 'none' ? 'rings' : clamp ? 'direct' : p.retention };
  if (threaded(p)) output.thread = Object.fromEntries(Object.keys(THREAD_DEFAULTS).map(key => [key, p[key]]));
  output.support = { type: p.stop };
  delete output.optic.shape;
  delete output.body.stop;
  if (withRibs(p)) for (const key of Object.keys(RIB_DEFAULTS)) output.body[key] = p[key];
  for (const key of ringFields(p)) output.fit[key] = p[key];
  output.derived = { mark: true, markHeight: p.markHeight, markDepth: p.markDepth };
  return output;
}
function decodeMatrix(raw) {
  // Flat records are used between the editor and its worker. Public files
  // group dimensions separately from the mounting decisions.
  const grouped = ['mount', 'support', ...Object.keys(GROUPS)].some(key => Object.hasOwn(raw, key));
  if (!grouped) return resolveMatrix(raw);
  const invalid = () => { throw new ParameterError('error.invalidConfig'); };
  for (const name of ['mount', 'support', 'construction', 'retention', ...Object.keys(GROUPS)])
    if (!raw[name] || typeof raw[name] !== 'object' || Array.isArray(raw[name])) invalid();
  if (['design', 'mode', 'position', 'shape', 'stop'].some(key => Object.hasOwn(raw, key)) ||
      Object.hasOwn(raw.optic, 'shape') || Object.hasOwn(raw.body, 'stop')) invalid();
  const { mount, support, retention: r, construction: build } = raw;
  if (!Object.hasOwn(raw, 'calculation') || typeof raw.body.sleeveLip !== 'boolean' ||
      typeof raw.fit.interference !== 'boolean') invalid();
  const construction = build.type === 'integral' && build.retainer === 'none' ? 'integral'
    : build.type === 'cartridge' && build.retainer === 'plug' ? 'retainer'
    : build.type === 'cartridge' && build.retainer === 'visor' ? 'visor' : invalid();
  if (!['rigid', 'slotted'].includes(r.body) || r.clamp !== (r.body === 'slotted') ||
      !['direct', 'sleeve', 'rings', 'threaded'].includes(r.interface) || (r.clamp && !['rings', 'direct'].includes(r.interface))) invalid();
  const oRingCount = Object.hasOwn(raw.fit, 'oRingCount') ? raw.fit.oRingCount : 'none';
  if ((r.interface === 'rings') !== (oRingCount !== 'none')) invalid();
  const axes = { position: mount.position, shape: mount.surface, construction, stop: support.type,
    retention: r.clamp ? 'slotted' : r.interface, oRingCount };
  resolveMatrix(axes);
  const p = matrixDefaults(axes);
  if (threaded(p)) {
    if (!raw.thread || Object.keys(raw.thread).length !== Object.keys(THREAD_DEFAULTS).length) invalid();
    for (const k of Object.keys(THREAD_DEFAULTS)) {
      if (!Object.hasOwn(raw.thread, k)) invalid();
      p[k] = raw.thread[k];
    }
  } else if (Object.hasOwn(raw, 'thread')) invalid();
  p.calculation = raw.calculation;
  resolveMatrix(p);
  for (const [group, keys] of Object.entries(GROUPS)) {
    for (const key of keys) {
      if (key === 'shape' || key === 'stop') continue;
      if (!Object.hasOwn(raw[group], key)) invalid();
      p[key] = raw[group][key];
    }
  }
  // Optional blocks, when active, must be complete. An absent size must
  // never turn into a different groove or rib via a default value.
  for (const key of ringFields(p)) {
    if (!Object.hasOwn(raw.fit, key)) invalid();
    p[key] = raw.fit[key];
  }
  if (Object.keys(RIB_DEFAULTS).some(key => Object.hasOwn(raw.body, key))) {
    if (p.mode !== 'sleeve' || !Number.isSafeInteger(raw.body.ribCount) || raw.body.ribCount <= 0) invalid();
    for (const key of Object.keys(RIB_DEFAULTS)) {
      if (!Object.hasOwn(raw.body, key)) invalid();
      p[key] = raw.body[key];
    }
  }
  return p;
}

function decodeInput(raw) {
  if (raw?.schemaVersion === SCHEMA_VERSION) return { config: decodeMatrix(raw), migrated: false, notice: { key: 'migration.v5' } };
  if (raw?.schemaVersion !== 4) return migrateLegacy(raw);
  if (!Object.hasOwn(DESIGNS, raw.design)) throw new ParameterError('error.design', ['design']);
  const p = defaultsForDesign(raw.design);
  const grouped = Object.keys(GROUPS).some(key => Object.hasOwn(raw, key));
  if (grouped && Object.keys(GROUPS).some(key => !raw[key] || typeof raw[key] !== 'object' || Array.isArray(raw[key]))) throw new ParameterError('error.invalidConfig');
  const input = grouped ? Object.assign({}, ...Object.keys(GROUPS).map(key => raw[key]), Object.hasOwn(raw, 'calculation') ? { calculation: raw.calculation } : {}) : raw;
  for (const key of Object.keys(p)) if (!['schemaVersion', 'design', 'mode', 'construction', 'mark'].includes(key) && Object.hasOwn(input, key)) p[key] = input[key];
  // Earlier v4 files have an independent measured front face and the original solver.
  if (!Object.hasOwn(input, 'frontFace')) p.frontFace = 'measured';
  if (!Object.hasOwn(input, 'calculation')) p.calculation = 'resolved';
  if (p.calculation !== 'extendedRing' && !Object.hasOwn(input, 'gridStandOff')) p.gridStandOff = 0;
  return { config: p, migrated: false, notice: { key: 'migration.v4' } };
}
// Reject unrelated files and values the browser would silently coerce to a
// different number, an empty optional measurement or a checked checkbox.
// Incomplete numeric fields still go to the editor for dimensional feedback.
export function toEditorConfig(raw) {
  if (raw?.schemaVersion === undefined &&
      (!raw || typeof raw !== 'object' || !Object.keys(ORIGINAL_FIELDS).some(key => Object.hasOwn(raw, key))))
    throw new ParameterError('error.invalidConfig');
  const result = importConfig(raw);
  const defaults = matrixDefaults(result.config);
  for (const [key, value] of Object.entries(result.config)) {
    if (value === null && (defaults[key] === null || typeof defaults[key] === 'number')) continue;
    const type = defaults[key] === null ? 'number' : typeof defaults[key];
    // The editor also passes flat drafts with NaN for empty numeric controls.
    // validateConfig checks these only when the corresponding field is active.
    if (type !== 'undefined' && (typeof value !== type || (type === 'number' && Math.abs(value) === Infinity)))
      throw new ParameterError('error.invalidConfig', [key]);
  }
  return result;
}
function importConfig(raw) {
  if (raw?.schemaVersion === SCHEMA_VERSION && !raw.mount) throw new ParameterError('error.invalidConfig');
  // A grouped file without its version is not a flat v1 insert.
  if (raw && (raw.schemaVersion == null || raw.schemaVersion < 4) &&
      ['mount', 'support', ...Object.keys(GROUPS)].some(key => Object.hasOwn(raw, key)))
    throw new ParameterError('error.invalidConfig');
  const migration = decodeInput(raw);
  if (raw.schemaVersion === SCHEMA_VERSION) return migration;
  if (raw.schemaVersion === 4) return { config: upgradeAxes(migration.config), migrated: true, notice: { key: 'migration.fromV4' } };
  const old = migration.config, design = designFor(old);
  const p = { ...defaultsForDesign(design), ...old, schemaVersion: 4, design, calculation: 'legacy',
    openingMode: old.opticalDiameter === 0 ? 'auto' : 'custom', chamferMode: 'custom',
    slotSizing: 'custom', clampSizing: 'custom', shoulderSizing: 'custom', cartSizing: 'fixed',
    frontFace: 'measured', visorRimOuter: old.diameter, gridStandOff: 0 };
  const reference = old.construction === 'visor' ? -old.cartridgeAxialPlay / 2 : old.construction === 'retainer' ? -old.cartridgeSeat : old.stop !== 'none' ? -old.stopPosition : 0;
  p.lensRecess = old.lensKnown ? old.lensDistance + reference : null;
  if (old.construction !== 'integral') {
    try { p.cartDiameter = 2 * validateLegacy(old).cartridgeRadius; }
    catch { if (old.opticalDiameter > 0) p.cartDiameter = 2 * (old.opticalDiameter / (2 * Math.cos(Math.PI / old.segments)) + old.cartridgeRim) / Math.cos(Math.PI / old.segments); }
  }
  return { config: upgradeAxes(p), migrated: true, notice: migration.notice };
}
export { toEditorConfig as migrateConfig };
function choice(p, key, values) {
  if (!values.includes(p[key])) throw new ParameterError('error.choice', [key], { field: key });
}
export function validateConfig(input) {
  if (![4, SCHEMA_VERSION].includes(input?.schemaVersion)) {
    const legacy = checkAssembly(validateLegacy(input));
    legacy.assemblyFit = assemblyFit(legacy);
    return legacy;
  }
  const p = decodeInput(input).config;
  choice(p, 'oRingCount', supportsORings(p) ? ['none', 'one', 'two'] : ['none']);
  if (outside('ribCount', p.ribCount, '≥', 0) || !Number.isSafeInteger(p.ribCount) || (p.mode !== 'sleeve' && p.ribCount !== 0))
    throw new ParameterError('error.ribCount', ['ribCount', 'design']);
  choice(p, 'calculation', p.construction !== 'integral' ? ['legacy', 'resolved', 'housing', 'extendedRing'] : ['legacy', 'resolved', 'housing']);
  choice(p, 'openingMode', ['auto', 'custom']);
  choice(p, 'frontFace', ['flush', 'measured']);
  if (p.construction === 'visor' && p.frontFace === 'flush')
    p.visorRimOuter = faceLimit(p);
  choice(p, 'chamferMode', ['auto', 'custom']); choice(p, 'slotSizing', ['auto', 'custom']);
  choice(p, 'clampSizing', ['auto', 'custom']); choice(p, 'shoulderSizing', ['auto', 'custom']);
  if (p.openingMode === 'custom') check(p, 'opticalDiameter');
  if (p.lensRecess !== null) check(p, 'lensRecess', p.calculation === 'legacy' ? 'signed' : 'nonnegative');
  else if (p.calculation !== 'legacy') guide('lensRecess', null, p.construction === 'integral' ? '>' : '≥', 0);
  const thread = solveThread(p);
  const d = p.construction !== 'integral' ? solveCartridge(p) : solveIntegrated(p);
  if (thread) {
    d.thread = thread;
    if (!thread.male) d.innerAt = mountProfile(d.p).innerAt;
    checkThreadSeat(d);
  }
  checkAssembly(d);
  d.oRings = solveORings(d);
  d.assemblyFit = assemblyFit(d);
  if (p.mode === 'insert' && p.construction === 'visor') {
    // The cartridge is inside the insertion length. Keep engraving off
    // the entry bevel, the O-ring seats and the change of slope at Z=0.
    const limits = [thread?.end ?? d.minZ + p.chamfer, ...(d.oRings?.grooves ?? []).flatMap(g => [g.start, g.end]), 0, 0, d.maxZ];
    let span = 0;
    for (let i = 0; i < limits.length; i += 2) {
      const length = limits[i + 1] - limits[i];
      if (length > span) { span = length; d.markZ = limits[i] + length / 2; }
    }
    const radius = Math.min(d.outerAt(d.markZ - span / 2), d.outerAt(d.markZ + span / 2));
    Object.assign(d.p, automaticMark({ height: span, radius, openingRadius: d.pocketRadius, cos: d.cos }));
  }
  if (d.oRings?.onRim) {
    // Keep the engraving on the widest uncut band, clear of the ring seats.
    const bands = d.oRings.grooves.flatMap(g => [g.start, g.end]);
    const limits = [0, ...bands, p.height];
    let height = 0;
    for (let i = 0; i < limits.length; i += 2) {
      const span = limits[i + 1] - limits[i];
      if (span <= height) continue;
      height = span;
      d.markZ = limits[i] + span / 2;
    }
    Object.assign(d.p, automaticMark({ height, radius: d.outerAt(0), openingRadius: d.openingRadius, cos: d.cos }));
  }
  return d;
}
function checkAssembly(d) {
  if (d.p.construction === 'integral') d.sleeveTransit = checkEntry(d.p, d, d.ribs);
  checkBearing(d);
  checkPrecision(d);
  d.lens = lensClearance(d);
  return d;
}
function solveIntegrated(p) {
  if (p.calculation !== 'legacy' && p.lensRecess !== null && outside('lensRecess', p.lensRecess, '>', 0, p.lensRecess === 0)) throw new ParameterError('error.lensContact', ['lensRecess']);
  const raw = { ...p, schemaVersion: 3, opticalDiameter: p.openingMode === 'auto' ? 0 : p.opticalDiameter };
  const sleeveRibs = withRibs(p) ? p : null;
  if (fullLengthCoupon(p) && !(Number.isFinite(raw.couponLength) && raw.couponLength > 0)) raw.couponLength = p.mountLength || p.height;
  if (p.shape === 'cylinder') raw.diameterEnd = p.diameter;
  if (p.perimeterPolicy === 'clip') raw.residualWidth = 0.8;
  raw.lensKnown = p.calculation === 'legacy' && p.lensRecess !== null;
  const reference = lensDatum(p);
  raw.lensDistance = p.lensRecess !== null ? p.lensRecess - reference : 15;
  raw.chamfer = entryChamfer(p);
  if (p.mode === 'slotted') sizeSlots(raw);
  if (p.stop === 'shoulder' && p.shoulderSizing === 'auto') {
    check(p, 'stopPosition stopThickness');
    const base = validateLegacy({ ...raw, stop: 'none', lensKnown: false, opticalDiameter: 0 }, { femaleDepth: femaleDepth(p) });
    let available = 2 * base.cos * Math.min(base.innerAt(-p.stopPosition), base.innerAt(-p.stopPosition + p.stopThickness));
    // Preserve an existing usable shoulder. If the skirt is wider than
    // the optic (notably with a liner), size from the real bearing face.
    const face = (seatDiameter(p) - 2 * femaleDepth(p)) * base.cos;
    const automatic = size => Math.max(size - 0.6, size / 2, raw.opticalDiameter / base.cos);
    if (threaded(p) || automatic(available) >= face) available = Math.min(available, face);
    raw.stopOpening = automatic(available);
  }
  try {
    const d = validateLegacy(raw, { sleeveRibs, femaleDepth: femaleDepth(p) });
    d.p = { ...p, ...d.p, schemaVersion: p.schemaVersion, design: p.design, calculation: p.calculation,
      openingMode: p.openingMode, opticalDiameter: p.opticalDiameter, lensRecess: p.lensRecess,
      lensKnown: p.lensRecess !== null, lensDistance: raw.lensDistance,
      diameterEnd: p.diameterEnd, residualWidth: p.residualWidth };
    return d;
  } catch (error) {
    if (error.fields?.includes('lensDistance')) error.fields = error.fields.map(k => k === 'lensDistance' ? 'lensRecess' : k);
    throw error;
  }
}
