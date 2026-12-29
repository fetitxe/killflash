/** @import { Checkpoint } from '../application/session/types.js' */
/** @import { Draft } from '../domain/catalog-types.js' */
import { FIELDS, bankFields, bankKey } from '../domain/catalog.js';
import { SCHEMA_VERSION } from '../domain/defaults.js';
import { AXES } from '../domain/options.js';
import { resolveMatrix } from '../domain/resolution/selection.js';
import { invalid, record } from './records.js';

// This is the first private storage format. Its version is independent of JSON v5.
// IndexedDB's structured clone preserves Maps, Sets, partial numbers (NaN) and null.
export const STORAGE_VERSION = 1;
const keys = new Set(['schemaVersion', 'mode', 'design', 'mark', 'lensKnown', 'lensDistance',
  'calculation', ...FIELDS.map(f => f.key)]);
const axisValues = bankFields.map(k => AXES[/** @type {keyof AXES} */ (k)]);
const possible = axisValues.reduce((n, values) => n * values.length, 1);

/** @param {unknown} value @returns {Draft} */
function parameters(value) {
  const raw = record(value);
  if (Object.keys(raw).some(k => !keys.has(k)) || raw.schemaVersion !== SCHEMA_VERSION ||
      !['resolved', 'extendedRing', 'legacy', 'housing'].some(c => raw.calculation === c) ||
      raw.mark !== true || typeof raw.lensKnown !== 'boolean' || typeof raw.lensDistance !== 'number') invalid();
  for (const f of FIELDS) {
    const x = raw[f.key];
    if (f.key.startsWith('thread') && raw.retention !== 'threaded' &&
        (x === undefined || (f.key === 'threadHand' && x === ''))) continue;
    if (f.options ? !f.options.some(([option]) => x === option)
      : f.checkbox ? typeof x !== 'boolean'
      : x !== null && (typeof x !== 'number' || Math.abs(x) === Infinity)) invalid();
  }
  const p = /** @type {Draft} */ (raw);
  const selection = resolveMatrix(p);
  if (selection.mode !== raw.mode || selection.design !== raw.design) invalid();
  return p;
}

/** Validate structure, never repair dimensions or silently substitute defaults.
 * @param {unknown} value @returns {Checkpoint}
 */
export function readCheckpoint(value) {
  const raw = record(value);
  const bank = record(raw.bank);
  const { drafts, positions, protectedSizes } = bank;
  if (!(drafts instanceof Map) || !(positions instanceof Map) || !(protectedSizes instanceof Set) ||
      drafts.size > possible || positions.size > AXES.position.length || protectedSizes.size > possible) invalid();
  for (const [k, p] of drafts) if (k !== bankKey(parameters(p))) invalid();
  for (const [k, p] of positions) if (k !== parameters(p).position) invalid();
  for (const k of protectedSizes) {
    if (typeof k !== 'string') invalid();
    const parts = k.split('/');
    if (parts.length !== bankFields.length || axisValues.some((values, i) => !values.some(x => x === parts[i]))) invalid();
  }
  const field = FIELDS.find(f => f.key === raw.lastEditedField);
  if (!field && raw.lastEditedField !== undefined) invalid();
  let notice;
  if (raw.notice !== undefined) {
    const { key } = record(raw.notice);
    if (typeof key !== 'string' || !/^migration\.(v[1235]|fromV4)$/.test(key)) invalid();
    notice = { key };
  }
  return { parameters: parameters(raw.parameters), bank: { drafts, positions, protectedSizes },
    lastValid: raw.lastValid === undefined ? undefined : parameters(raw.lastValid),
    lastEditedField: field?.key, notice };
}

/** @param {unknown} raw */
function safeCheckpoint(raw) {
  try { return readCheckpoint(raw); } catch { return undefined; }
}

/** Decode the two records independently. Never open a future format for writing.
 * @param {unknown} metadata @param {unknown} draft @param {unknown} valid
 */
export function readRecovery(metadata, draft, valid) {
  if (metadata === undefined && draft === undefined && valid === undefined)
    return { enabled: true, revision: 0, savedAt: 0, verified: false };
  const meta = record(metadata);
  if (meta.version !== STORAGE_VERSION) throw new RangeError('storageVersion');
  const { enabled, revision, savedAt, verified } = meta;
  if (typeof enabled !== 'boolean' || typeof verified !== 'boolean' ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision <= 0 ||
      typeof savedAt !== 'number' || !Number.isSafeInteger(savedAt) || savedAt < 0 || savedAt > 8.64e15) invalid();
  const current = safeCheckpoint(draft), backup = safeCheckpoint(valid);
  const damaged = (!!savedAt && !current) || (!backup && (verified || valid !== undefined)) ||
    (!savedAt && (draft !== undefined || valid !== undefined));
  return { enabled, revision, savedAt, verified, current, backup, damaged };
}
