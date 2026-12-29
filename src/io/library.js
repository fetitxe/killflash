/** @import { FileV5 } from '../application/ports.js' */
/** @typedef {{id:string, name:string, createdAt:number, updatedAt:number, config:FileV5}} Design */
/** @typedef {{design:Design, match?: Design, same:boolean, replaceable:boolean}} Candidate */
import { record, invalid } from './records.js';
import { serializeConfig, toEditorConfig, validateConfig } from './config.js';

export const LIBRARY_VERSION = 1;
export const FORMAT = 'killflash-library';

/** @param {unknown} name */
export function cleanName(name) {
  if (typeof name !== 'string' || /[\u0000-\u001f\u007f]/.test(name)) invalid();
  const normalized = name.trim().normalize('NFC');
  if (!normalized || normalized.length > 100) invalid();
  return normalized;
}

/** @param {string} name */
export const nameKey = name => cleanName(name).toLowerCase();

/** @param {unknown} time */
function timestamp(time) {
  if (typeof time !== 'number' || !Number.isSafeInteger(time) || time < 0 || time > 8.64e15) invalid();
  return time;
}

/** Rebuild in public field order and drop foreign properties, including previews.
 * @param {unknown} raw @returns {FileV5}
 */
export function canonicalConfig(raw) {
  const { config } = toEditorConfig(raw);
  return serializeConfig(validateConfig(config).p);
}

/** @param {unknown} value @returns {Design} */
export function readDesign(value) {
  const raw = record(value);
  const { id } = raw;
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) invalid();
  const createdAt = timestamp(raw.createdAt), updatedAt = timestamp(raw.updatedAt);
  if (updatedAt < createdAt || record(raw.config).schemaVersion !== 5) invalid();
  return { id, name: cleanName(raw.name), createdAt, updatedAt, config: canonicalConfig(raw.config) };
}

/** @param {Design[]} designs */
export function backup(designs) {
  return JSON.stringify({ format: FORMAT, version: LIBRARY_VERSION,
    designs: designs.map(({ id, name, createdAt, updatedAt, config }) => ({ id, name, createdAt, updatedAt, config })) }, null, 2);
}

/** @param {unknown} input @param {{name:string, id:string, now:number}} single @returns {Design[]} */
export function readBackup(input, single) {
  const data = record(input);
  if (!('format' in data) && !('designs' in data)) {
    return [readDesign({ id: single.id, name: single.name, createdAt: single.now,
      updatedAt: single.now, config: canonicalConfig(data) })];
  }
  if (data.format !== FORMAT || data.version !== LIBRARY_VERSION) throw new RangeError('libraryVersion');
  if (!Array.isArray(data.designs) || !data.designs.length) invalid();
  const designs = data.designs.map(readDesign);
  if (new Set(designs.map(d => d.id)).size !== designs.length ||
      new Set(designs.map(d => nameKey(d.name))).size !== designs.length) invalid();
  return designs;
}

/** Match a stable ID first, then a name, then identical dimensions.
 * @param {Design[]} incoming @param {Design[]} existing @returns {Candidate[]}
 */
export function candidates(incoming, existing) {
  const ids = new Map(existing.map(d => [d.id, d]));
  const names = new Map(existing.map(d => [nameKey(d.name), d]));
  const configs = new Map(existing.map(d => [JSON.stringify(d.config), d]));
  return incoming.map(design => {
    const byId = ids.get(design.id), byName = names.get(nameKey(design.name));
    const key = JSON.stringify(design.config);
    const match = byId ?? byName ?? configs.get(key);
    if (!match) return { design, same: false, replaceable: false };
    return { design, match, same: JSON.stringify(match.config) === key,
      replaceable: !!(byId || byName) && !(byId && byName && byId !== byName) };
  });
}

/** @param {string} name @param {Set<string>} taken */
export function copyName(name, taken) {
  let index = 2, next = name;
  while (taken.has(nameKey(next))) {
    const suffix = ' (' + index++ + ')';
    next = name.slice(0, 100 - suffix.length).trimEnd() + suffix;
  }
  return next;
}

/** Resolve every choice before opening a single write transaction.
 * @param {Candidate[]} rows @param {string[]} actions @param {Design[]} existing
 * @param {() => string} newId @param {number} now @returns {Design[]}
 */
export function planRestore(rows, actions, existing, newId, now) {
  const taken = new Set(existing.map(d => nameKey(d.name)));
  const ids = new Set();
  /** @type {Design[]} */
  const result = [];
  if (rows.length !== actions.length) invalid();
  // Reserve original names before assigning suffixes to copies.
  for (const [i, { design }] of rows.entries()) {
    if (actions[i] === 'add' || actions[i] === 'replace') taken.add(nameKey(design.name));
  }
  for (const [i, { design, match, replaceable }] of rows.entries()) {
    const action = actions[i];
    if (action === 'skip') continue;
    let next;
    if (action === 'add' && !match) next = design;
    else if (action === 'replace' && match && replaceable) {
      next = { ...design, id: match.id, createdAt: match.createdAt, updatedAt: Math.max(now, match.updatedAt) };
    } else if (action === 'copy') {
      next = { ...design, id: newId(), name: copyName(design.name, taken), createdAt: now, updatedAt: now };
    } else invalid();
    if (ids.has(next.id)) invalid();
    ids.add(next.id);
    taken.add(nameKey(next.name));
    result.push(next);
  }
  return result;
}
