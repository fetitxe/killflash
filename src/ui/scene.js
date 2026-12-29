/** @import { PieceId } from '../domain/contracts.js' */
/** @typedef {{id:PieceId, bounds:{max:readonly number[]}}} Part */
/** @typedef {Readonly<Record<PieceId, boolean> & {separated:boolean}>} Visibility */

/**
 * Positions are display offsets. Keep each slot even when its part is hidden.
 * @template {Part} P
 * @param {{pieces:readonly P[], stats:{diameter:number}}} model
 * @param {Visibility} options
 */
export function sceneProjection(model, options) {
  const { pieces, stats } = model;
  const step = options.separated ? stats.diameter * 1.15 : 0;
  const slots = pieces.map((piece, index) => ({
    piece, index, visible: options[piece.id], x: step * index,
  }));
  return { slots, span: Math.max(0, slots.length - 1) * step };
}

/**
 * In the assembled SVG, paint the part closest to the observer last.
 * @template {Part} P
 * @param {{pieces:readonly P[], stats:{diameter:number}}} model
 * @param {Visibility} options
 */
export function planProjection(model, options) {
  const { slots, span } = sceneProjection(model, options);
  const radius = model.stats.diameter / 2, extent = radius + radius * 0.2;
  const layers = slots.filter(slot => slot.visible);
  if (!options.separated) layers.sort((a, b) => (a.piece.bounds.max[2] ?? 0) - (b.piece.bounds.max[2] ?? 0));
  return { radius, layers, viewBox: [-extent, -extent, 2 * extent + span, 2 * extent].join(' ') };
}
