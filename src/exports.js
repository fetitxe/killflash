import { serializeConfig } from './config.js';
import { packageNotes } from './model-text.js';
import { encodeSTL } from './stl.js';
import { encodeZIP } from './zip.js';

// Only the validated assembly owns exportable coordinates. Viewer visibility,
// camera transforms and the selected preview never participate in this API.
export function exportFile(model, action, language) {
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
  const stl = piece => ({
    name: prefix + '_' + piece.id + '.stl', data: encodeSTL(piece.positions, piece.indices),
  });
  if (!packed) {
    const piece = coupon ? pieces[0] : pieces.find(c => c.id === action);
    return piece ? { ...stl(piece), type: 'model/stl', kind: action } : null;
  }
  const files = pieces.map(stl);
  files.push({ name: 'configuracion_v' + p.schemaVersion + '.json', data: json() },
    { name: 'LEEME.txt', data: packageNotes(model, label, language) });
  return { name: prefix + '.zip', data: encodeZIP(files), type: 'application/zip',
    kind: coupon ? 'coupon' : 'assembly' };
}

export function saveFile({ data, name, type }) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  try { anchor.click(); }
  finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}
