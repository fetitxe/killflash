/** @import { SectionModel } from './section-types.js' */
/** @import { Translate } from './measurements.js' */
/** @import { Projection, Piece } from '../application/ports.js' */
import { formProjection } from './form.js';
import { sectionDimensions } from './section.js';
import { lensDatum } from '../domain/resolution/mount-checks.js';

/** @typedef {SectionModel & {stats:{cells:number,closedResiduals:number,totalLength:number,volume:number},dimensions:{skirtOuterEntrance:number,skirtOuterEnd:number,taperDegrees:number,sleeveOuterEnd?:number},components:readonly Piece[]}} Model */
/** @typedef {{id:string,label:string,group:string,kind:'input'|'derived',value:number|string|boolean|null,unit:string,text?:string}} Metric */

export const groups = ['assembly', 'optic', 'grid', 'body', 'mount'];

/** @param {string} title */
function category(title) {
  switch (title) {
    case 'group.mode': return 'assembly';
    case 'group.diameter': case 'group.reference': return 'optic';
    case 'group.hexSize': case 'group.perimeterPolicy': return 'grid';
    case 'group.fits': return 'body';
    default: return 'mount';
  }
}

// Match stable concepts, never diagram letters, translated strings or column indices.
/** @param {Model} model @param {Translate} t */
export function describeDesign(model, t) {
  const { parameters: p, stats, dimensions } = model;
  /** @type {Metric[]} */
  const rows = [];
  /** @param {string} id @param {string} key @param {number} value @param {string} unit @param {string} group */
  function add(id, key, value, unit, group) {
    rows.push({ id, label: t(key), value, unit, group, kind: 'derived' });
  }
  add('diameter', 'compare.diameter', stats.diameter, 'mm', 'assembly');
  add('total', 'inspect.total', stats.totalLength, 'mm', 'assembly');
  add('parts', 'compare.parts', model.components.length, '', 'assembly');
  add('volume', 'compare.volume', stats.volume / 1000, 'cm³', 'assembly');
  for (const piece of model.components)
    add('volume.' + piece.id, 'piece.' + piece.id, piece.volume / 1000, 'cm³', 'assembly');
  add('cells', 'compare.cells', stats.cells, '', 'grid');
  add('free', 'compare.free', dimensions.opticalFree, 'mm', 'optic');
  add('closed', 'compare.closed', stats.closedResiduals, '', 'grid');
  if (p.shape === 'cone') add('taper', 'compare.taper', dimensions.taperDegrees, '°', 'optic');
  if (p.mode !== 'insert' && p.mountLength) {
    add('skirtOuterEntrance', 'compare.skirtOuterEntrance', dimensions.skirtOuterEntrance, 'mm', 'body');
    add('skirtOuterEnd', 'compare.skirtOuterEnd', dimensions.skirtOuterEnd, 'mm', 'body');
  }
  for (const key of /** @type {const} */ (['sleeveInnerEntrance','sleeveOuterEntrance','sleeveInnerEnd','sleeveOuterEnd','plugDiameter'])) {
    const n = dimensions[key];
    if (n != null && n > 0) add(key, 'compare.' + key, n, 'mm', 'mount');
  }
  if (dimensions.thread) {
    const thread = dimensions.thread;
    for (const key of /** @type {const} */ (['lead','turns','minorA','majorA','minorB','majorB'])) {
      if (key.endsWith('B') && p.shape !== 'cone') continue;
      const side = thread.male ? 'male' : 'female';
      const name = key.startsWith('minor') || key.startsWith('major');
      add(name ? side + '.' + key : key, 'compare.' + key, thread[key], key === 'turns' ? '' : 'mm', 'mount');
      if (name) {
        const last = rows.at(-1);
        if (last) last.label += ' · ' + t('thread.' + side);
      }
    }
  }
  for (const [i,g] of (dimensions.oRings?.grooves ?? []).entries()) {
    for (const [key, value] of /** @type {const} */ ([['groove',g.depth],['ring',g.id]]))
      rows.push({ id: key + i, label: t('compare.' + key) + ' ' + (i + 1), value, unit: 'mm', group: 'mount', kind: 'derived' });
  }
  const { items } = sectionDimensions(model);
  // Keep the effective measurement comparable when only one side uses automatic sizing.
  const effective = new Map(Object.entries({
    cartDiameter: 'cart', gridBore: 'opening', cartridgeRim: 'rim', chamfer: 'bevel',
    visorRimOuter: 'face', slotLength: 'slots', clampPosition: 'band', stopOpening: 'stopBore',
    oRingPosition: 'ring1', oRingSecondPosition: 'ring2',
  }));
  for (const item of items) {
    const title = item.title ?? effective.get(item.id);
    if (!title || title === 'total') continue;
    const group = ['gridGap','tipGap','limited','shifted','face'].includes(title) ? 'optic'
      : ['opening','cart','rim'].includes(title) ? 'grid'
      : ['bevel','pocket','continuous'].includes(title) ? 'body' : 'mount';
    add('dim.' + title, 'inspect.' + title, item.value, 'mm', group);
  }
  for (const { title, controls } of formProjection(p, t).groups) {
    for (const { field, text, choices, placeholder } of controls) {
      if (!text) continue;
      const value = p[field.key] ?? null;
      const choice = choices.find(c => c.value === String(value));
      const display = choice?.label ?? (value === null ? placeholder :
        typeof value === 'boolean' ? t(value ? 'compare.yes' : 'compare.no') : String(value));
      rows.push({ id: 'input.' + field.key + '.' + text.labelKey, group: field.key === 'couponLength' ? 'mount' : category(title),
        kind: 'input', label: t(text.labelKey), value, text: display,
        unit: text.unit === 'percent' ? '%' : text.unit ? 'unit.' + text.unit : '' });
    }
  }
  return rows;
}

/** @param {Projection<number>} r @param {Translate} t @param {Model} model */
export function describeOptics(r, t, model) {
  /** @type {Metric[]} */
  const rows = [];
  /** @param {string} label @param {number} value @param {string} [unit] */
  function add(label, value, unit = 'mm²') {
    rows.push({ id: label + '.' + unit, group: 'optic', kind: 'derived', label: t(label), value, unit });
  }
  add('compare.ref', r.aperture);
  add('opt.net', r.net);
  add('opt.net', 100 * r.net / r.aperture, '%');
  add('opt.angular', r.angular);
  add('opt.angular', 100 * r.angular / r.aperture, '%');
  add('opt.web', r.web);
  add('opt.normal', r.open);
  add('compare.loss', r.extra);
  // The audit omits negligible shadows. A present part can have no additional
  // obstruction, even when it overlaps the shadow of an earlier part.
  const { parameters: p, dimensions: d } = model;
  const applicable = new Set(r.losses.map(loss => loss.key));
  if (r.rim) applicable.add('rim');
  for (const piece of model.components) applicable.add(piece.id);
  if (p.stop === 'shoulder') applicable.add('shoulder');
  if (d.thread && !d.thread.male) applicable.add('thread');
  if (p.construction !== 'retainer' && p.frameDepth) applicable.add('frame');
  if (p.construction === 'retainer') applicable.add('seat');
  if (d.ribs) applicable.add('ribs');
  for (const key of applicable)
    add('opt.' + key, r.losses.find(loss => loss.key === key)?.area ?? 0);
  return rows;
}

/** @param {readonly Metric[]} a @param {readonly Metric[]} b */
export function compareRows(a, b) {
  /** @param {readonly Metric[]} rows */
  const index = rows => new Map(rows.map(m => [m.id + ':' + m.unit, m]));
  const first = index(a), second = index(b);
  return [...new Set([...first.keys(), ...second.keys()])].map(key => {
    const left = first.get(key), right = second.get(key);
    const metric = /** @type {Metric} */ (left ?? right);
    const x = left?.value, y = right?.value;
    const diff = typeof x === 'number' && typeof y === 'number' ? y - x : null;
    const delta = diff !== null && Math.abs(diff) < 1e-10 ? 0 : diff;
    const relative = delta !== null && typeof x === 'number' && x && metric.unit !== '%' ? 100 * delta / Math.abs(x) : null;
    const changed = delta !== null ? delta !== 0 : x !== y;
    return { ...metric, left, right, changed, delta, relative };
  });
}

/** @param {SectionModel[]} models @param {boolean} mounting */
export function sharedFrame(models, mounting) {
  const available = models.every(({ parameters: p }) => p.mountLength > 0 || p.stop !== 'none');
  const origins = models.map(m => mounting && available ? lensDatum(m.parameters) : m.stats.maxZ);
  const low = Math.min(...models.map((m, i) => m.stats.minZ - (origins[i] ?? 0)));
  const high = Math.max(...models.map((m, i) => m.stats.maxZ - (origins[i] ?? 0)));
  const diameter = Math.max(...models.map(m => m.stats.diameter));
  const span = Math.hypot(diameter, high - low) * 1.06;
  return { available, offsets: origins.map(z => -z - (high + low) / 2), span };
}
