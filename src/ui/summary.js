/** @import { Work } from '../domain/resolution/types.js' */
/** @import { PieceId } from '../domain/contracts.js' */
/** @import { Translate } from './measurements.js' */
import { componentIds } from '../domain/options.js';

/** @param {Parameters<typeof componentIds>[0]} p @param {Translate} translate */
export function constructionLabel(p, translate) {
  const count = componentIds(p).length;
  return translate(count === 1 ? 'option.onePart' : 'option.manyParts',
    { count, name: translate('option.construction.' + p.construction) });
}

/**
 * @param {{parameters: {mode: string}, dimensions: {oRings?: {grooves: readonly unknown[]} | null},
 *   components: readonly { labelKey: string }[]}} model
 * @param {Translate} t
 */
export function partsList(model, t) {
  const hardware = [];
  if (model.parameters.mode === 'slotted') hardware.push(t('summary.clampItem'));
  const count = model.dimensions.oRings?.grooves.length ?? 0;
  if (count) hardware.push(t('summary.ringItem', { count }));
  const total = model.components.length + count + Number(model.parameters.mode === 'slotted');
  const lines = [t('summary.printed', { count: model.components.length,
    parts: model.components.map(piece => t(piece.labelKey)).join(' + ') })];
  if (hardware.length) lines.push(t('summary.hardware', { parts: hardware.join(' + '), total }));
  return lines;
}

/**
 * @param {{parameters:Work, components:readonly {id:PieceId}[], coupons:readonly unknown[],
 *   dimensions:{oRings?:{external:boolean} | null},
 *   stats:{diameter:number, totalLength:number, cells:number, volume:number}}} model
 * @param {(n:number, digits?:number) => string} fmt
 */
export function summaryProjection(model, fmt) {
  const { parameters: p, stats, dimensions: { oRings } } = model;
  const clamp = p.mode === 'slotted';
  const rings = clamp ? 'ui.sectionSlottedRings' : oRings?.external ? 'ui.sectionInsertRings'
    : p.construction === 'integral' ? 'ui.sectionIntegratedRings' : 'ui.sectionRings';
  const cartSection = p.construction !== 'integral' && {
    sleeve: 'ui.sectionCartridgeSleeve', slotted: 'ui.sectionCartSlots', outer: null,
    insert: p.construction === 'visor' ? 'ui.sectionRecess' : 'ui.sectionInsertPlug',
  }[p.mode];
  return {
    diameter: fmt(stats.diameter) + ' mm', length: fmt(stats.totalLength) + ' mm',
    cells: fmt(stats.cells, 0), volume: fmt(stats.volume / 1000) + ' cm³',
    clamp, rings: !!oRings, separate: model.components.length > 1,
    parts: model.components.map(piece => piece.id),
    coupon: model.coupons.length > 1 ? 'ZIP' : 'STL',
    help: cartSection || (oRings ? rings : 'ui.sectionHelp'),
  };
}
