/** @import { Action, Assembly, Download, Mesh } from '../application/ports.js' */
/** @import { Entry } from './zip.js' */
import { serializeConfig } from './config.js';
import { encodeSTL } from './stl.js';

/** @typedef {{ pack: (files:Entry[]) => ArrayBuffer,
 *   notes: (model:Assembly, kind:'probeta'|'conjunto', language:'es'|'en') => string }} Packaging */

// Only the validated assembly owns exportable coordinates. Viewer visibility,
// camera transforms and the selected preview never participate in this API.
/** @param {Assembly|null} model @param {Action} action @param {'es'|'en'} language
 * @param {Packaging} packaging @returns {Download|null} */
export function prepareDownload(model, action, language, packaging) {
  if (!model) return null;
  const p = model.parameters;
  const base = `killflash_v${p.schemaVersion}_${p.mode}_${p.construction}${p.retention === 'threaded' ? '_threaded' : ''}`;
  const json = () => JSON.stringify(serializeConfig(p), null, 2);
  if (action === 'config') return {
    name: base + '_configuracion_mm.json', data: json(), type: 'application/json', kind: action,
  };
  const coupon = action === 'coupon';
  const pieces = coupon ? model.coupons : model.components;
  const packed = action === 'all' || (coupon && pieces.length > 1);
  const label = coupon ? 'probeta' : packed ? 'conjunto' : 'completo';
  const prefix = base + '_' + label + '_mm';
  /** @param {Mesh} piece */
  const stl = piece => ({
    name: prefix + '_' + piece.id + '.stl', data: encodeSTL(piece.positions, piece.indices),
  });
  if (!packed) {
    const piece = coupon ? pieces[0] : pieces.find(c => c.id === action);
    return piece ? { ...stl(piece), type: 'model/stl', kind: action } : null;
  }
  /** @type {Entry[]} */
  const files = pieces.map(stl);
  files.push({ name: 'configuracion_v' + p.schemaVersion + '.json', data: json() },
    { name: 'LEEME.txt', data: packaging.notes(model, coupon ? 'probeta' : 'conjunto', language) });
  return { name: prefix + '.zip', data: packaging.pack(files), type: 'application/zip',
    kind: coupon ? 'coupon' : 'assembly' };
}
