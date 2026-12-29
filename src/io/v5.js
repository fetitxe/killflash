/** @import { Draft } from '../domain/catalog-types.js' */
/** @typedef {Draft & {markHeight?:number, markDepth?:number}} WritableDesign */
/** @import { Axes, Rings } from '../domain/contracts.js' */
/** @import { RecordData } from './records.js' */
/** @import { FileV5 } from '../application/ports.js' */
import { SCHEMA_VERSION } from '../domain/defaults.js';
import { FILE_GROUPS, RIB_FIELDS, THREAD_FIELDS, ringFields } from '../domain/bindings.js';
import { matrixDefaults, resolveMatrix } from '../domain/resolution/selection.js';
import { withRibs, threaded } from '../domain/options.js';
import { invalid, record, copyKeys } from './records.js';

const groups = Object.keys(FILE_GROUPS);
/** @param {RecordData} raw */
export const grouped = raw => ['mount', 'support', ...groups].some(key => Object.hasOwn(raw, key));

/** @param {RecordData} raw */
export function readV5(raw) {
  const mount = record(raw.mount), support = record(raw.support);
  const r = record(raw.retention), build = record(raw.construction);
  /** @type {Record<string, RecordData>} */
  const blocks = {};
  for (const name of groups) blocks[name] = record(raw[name]);
  const { optic, body, fit } = blocks;
  if (!optic || !body || !fit) invalid();
  if (['design', 'mode', 'position', 'shape', 'stop'].some(key => Object.hasOwn(raw, key)) ||
      Object.hasOwn(optic, 'shape') || Object.hasOwn(body, 'stop')) invalid();
  if (!Object.hasOwn(raw, 'calculation') || typeof body.sleeveLip !== 'boolean' ||
      typeof fit.interference !== 'boolean') invalid();
  const construction = build.type === 'integral' && build.retainer === 'none' ? 'integral'
    : build.type === 'cartridge' && build.retainer === 'plug' ? 'retainer'
    : build.type === 'cartridge' && build.retainer === 'visor' ? 'visor' : invalid();
  if ((r.body !== 'rigid' && r.body !== 'slotted') || r.clamp !== (r.body === 'slotted') ||
      (r.interface !== 'direct' && r.interface !== 'rings' &&
        (r.clamp || (r.interface !== 'sleeve' && r.interface !== 'threaded')))) invalid();
  const oRingCount = Object.hasOwn(fit, 'oRingCount') ? fit.oRingCount : 'none';
  if ((r.interface === 'rings') !== (oRingCount !== 'none')) invalid();
  // Check all axes before applying defaults, even when a property is missing.
  const axes = /** @type {Axes & Pick<Rings,'oRingCount'>} */ ({
    position: mount.position, shape: mount.surface, construction, stop: support.type,
    retention: r.clamp ? 'slotted' : r.interface, oRingCount,
  });
  resolveMatrix(axes);
  const p = matrixDefaults(axes);
  if (threaded(p)) {
    const thread = record(raw.thread);
    if (Object.keys(thread).length !== THREAD_FIELDS.length) invalid();
    copyKeys(p, thread, THREAD_FIELDS);
  } else if (Object.hasOwn(raw, 'thread')) invalid();
  copyKeys(p, raw, ['calculation']);
  resolveMatrix(p);
  for (const [name, keys] of Object.entries(FILE_GROUPS)) copyKeys(p, blocks[name] ?? invalid(), keys);
  copyKeys(p, fit, ringFields(p));
  if (RIB_FIELDS.some(key => Object.hasOwn(body, key))) {
    if (p.mode !== 'sleeve' || typeof body.ribCount !== 'number' ||
        !Number.isSafeInteger(body.ribCount) || body.ribCount <= 0) invalid();
    copyKeys(p, body, RIB_FIELDS);
  }
  return p;
}

/** Write fields in the established v5 order, independent of the order of the input.
 * @param {WritableDesign} p @returns {FileV5}
 */
export function writeV5(p) {
  resolveMatrix(p);
  /** @param {string} key */
  const entry = key => [key, p[/** @type {keyof WritableDesign} */ (key)]];
  const blocks = Object.fromEntries(Object.entries(FILE_GROUPS).map(([name, keys]) =>
    [name, Object.fromEntries(keys.map(entry))]));
  const clamp = p.retention === 'slotted';
  const output = {
    schemaVersion: SCHEMA_VERSION, calculation: p.calculation, ...blocks,
    mount: { position: p.position, surface: p.shape },
    construction: { type: p.construction === 'integral' ? 'integral' : 'cartridge',
      retainer: { integral: 'none', visor: 'visor', retainer: 'plug' }[p.construction] },
    retention: { body: clamp ? 'slotted' : 'rigid', clamp,
      interface: p.oRingCount !== 'none' ? 'rings' : clamp ? 'direct' : p.retention },
    ...(threaded(p) ? { thread: Object.fromEntries(THREAD_FIELDS.map(entry)) } : {}),
    support: { type: p.stop },
    derived: { mark: true, markHeight: p.markHeight, markDepth: p.markDepth },
  };
  if (withRibs(p)) Object.assign(blocks.body, Object.fromEntries(RIB_FIELDS.map(entry)));
  Object.assign(blocks.fit, Object.fromEntries(ringFields(p).map(entry)));
  return /** @type {FileV5} */ (output);
}
