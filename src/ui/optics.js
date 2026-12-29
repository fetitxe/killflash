/** @import { Projection, Sample } from '../application/ports.js' */
/** @import { Translate } from './measurements.js' */

/**
 * Use the same denominator for both layers, even if the optic rim is known.
 * Only the two supplementary ratios in the report use a different reference.
 * @param {Projection<number>} r
 * @param {boolean} isolated
 */
export function opticalProjection(r, isolated) {
  const clear = isolated ? r.angular : r.net;
  const losses = [
    { key: 'walls', area: r.web },
    { key: 'inclined', area: r.open - r.angular },
  ];
  if (!isolated) losses.push({ key: 'loss', area: r.extra });
  return {
    clear, reference: r.aperture, losses, hidden: isolated ? r.gridHidden : r.hidden,
    total: r.total, delta: r.net - (r.centered ?? r.net),
    open: isolated ? r.cells : r.visible,
    obstruction: isolated ? null : r.cells,
    rim: isolated ? null : r.rim,
    explanation: isolated ? 'opt.readGrid' : 'opt.readAssembly',
  };
}

/**
 * @param {Projection<number>} r
 * @param {boolean} isolated
 * @param {Translate} t
 * @param {(n:number) => string} area
 * @param {(n:number, total:number) => string} percent
 */
export function opticalReport(r, isolated, t, area, percent) {
  /** @type {{label:string, value:string}[]} */
  const rows = [];
  /** @param {string} key @param {string} value */
  const row = (key, value) => rows.push({ label: t('opt.' + key), value });
  row('aperture', area(r.aperture));
  row('web', area(r.web) + ' · ' + percent(r.web, r.aperture));
  row('normal', area(r.open) + ' · ' + percent(r.open, r.aperture));
  row('complete', String(r.total - r.partial));
  row('partial', String(r.partial));
  row('angular', area(r.angular));
  if (!isolated) {
    for (const loss of r.losses) row(loss.key, '−' + area(loss.area));
    if (r.angular > 0) row('relative', percent(r.extra, r.angular));
    row('net', area(r.net));
    if (r.rimArea) row('rimRatio', percent(r.net, r.rimArea));
  }
  const notes = [];
  if (!r.angular) notes.push(t('opt.blocked'));
  if (!isolated && r.losses.length) {
    const main = r.losses.reduce((a, b) => a.area > b.area ? a : b);
    notes.push(t('opt.limiter', { component: t('opt.' + main.key) }), t('opt.order'));
  }
  if (!isolated) notes.push(t(r.rim ? 'opt.outline' : 'opt.unknown'));
  return { rows, notes };
}

/** @param {readonly Sample<number>[]} samples @param {Projection<number>} result */
export function curveProjection(samples, result) {
  const points = [...samples.filter(s => s.angle !== result.angle), result].sort((a, b) => a.angle - b.angle);
  return { points, end: points.at(-1)?.angle || 1 };
}
