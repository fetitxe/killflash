/** @import { OpticalInput, Projection, Sample } from '../application/ports.js' */
/** @import { Inspect, Ray, Point, Matrix, Path, Loss } from './ports.js' */
import { polygonArea } from '../domain/polygon.js';
import { radians, direction, opticalOffset } from './rays.js';
import { cellIndex, throughCell, countHidden } from './cells.js';
import { featureMasks } from './features.js';

// The worker owns these immutable solids for one optical inspection. Neither
// their projection nor the cart translation modifies the STL buffers.
/** @param {Inspect} inspect @param {OpticalInput} model */
export function opticalAudit(inspect, model) {
  const { grid, parameters: p, reference, dimensions: d } = model;
  const aperture = p.segments * grid.radius ** 2 * Math.sin(2 * Math.PI / p.segments) / 2;
  // Use the same coordinates as the exported faces. Mixing double-precision
  // cutters and Float32 triangles produces artificial slivers at every wall.
  /** @type {Path[]} */
  const holes = grid.holes.map(poly => poly.map(([x, y]) => [Math.fround(x), Math.fround(y)]));
  const open = holes.reduce((area, poly) => area + polygonArea(poly), 0);
  const candidates = cellIndex(holes, grid.radius);
  const tip = Math.fround((d.gridStart ?? 0) + p.height);
  const depth = tip - Math.fround(d.gridStart ?? 0);
  const cutoff = Math.atan2(2 * p.hexSize / Math.sqrt(3), depth) / radians;
  const { project, dispose } = inspect(model.components);

  /** @overload @param {Ray} [options] @param {true} [detailed] @param {boolean} [attributeLosses] @returns {Projection<number>} */
  /** @overload @param {Ray} options @param {false} detailed @param {boolean} [attributeLosses] @returns {Sample<number>} */
  /** @param {Ray} [options] @param {boolean} [detailed] @param {boolean} [attributeLosses] */
  function measure(options = {}, detailed = true, attributeLosses = true) {
    const { angle = 0, azimuth = 0 } = options;
    if (!(angle >= 0 && angle < 90) || !Number.isFinite(azimuth)) throw new RangeError('angle');
    const offset = opticalOffset(model.travel, options);
    const [u, v] = direction(Math.tan(angle * radians), azimuth);
    /** @param {number} z @returns {Point} */
    const shift = z => [(z - tip - offset.z) * u - offset.x, (z - tip - offset.z) * v - offset.y];
    const rim = reference && { center: shift(reference.z), radius: reference.innerRadius };
    const cells = angle >= cutoff ? [] : holes.map(h => throughCell(h, depth * u, depth * v))
      .filter(poly => poly.length >= 3 && polygonArea(poly) > 1e-12);
    /** @type {Loss[]} */
    const losses = [];
    return project(ops => {
      let clear = cells.length ? ops.cross(cells) : null;
      const angular = angle ? Math.min(open, clear ? ops.area(clear) : 0) : open;
      const epsilon = 1e-8 * open;
      // Subtract each obstacle once. Values are incremental in this order;
      // overlapping shadows never sum to more than the obscured region.
      if (rim && clear && !ops.isEmpty(clear)) {
        const disk = ops.disk(rim.center, rim.radius, 4096);
        const next = ops.intersect(clear, disk);
        if (detailed && attributeLosses && ops.area(clear) - ops.area(next) > epsilon)
          losses.push({ key: 'rim', area: ops.area(clear) - ops.area(next) });
        clear = next;
      }
      for (const [index, part] of model.components.entries()) {
        if (!clear || ops.isEmpty(clear)) break;
        const cart = part.id === 'cartridge';
        if (cart && !p.gridStandOff) continue;
        if (part.id === 'body' && p.construction === 'integral' && !p.frameDepth && !p.mountLength) continue;
        const [x, y] = cart ? [-tip * u, -tip * v] : shift(0);
        /** @type {Matrix} */
        const projection = [1, 0, 0, 0, 0, 1, 0, 0, u, v, 1, 0, x, y, 0, 1];
        const projected = ops.project(index, projection);
        const next = ops.subtract(clear, projected);
        if (detailed && attributeLosses && ops.area(clear) - ops.area(next) > epsilon) {
          let removed = ops.intersect(clear, projected);
          for (const [key, mask] of featureMasks(model, part, projection)) {
            const rest = ops.subtract(removed, ops.cross(mask));
            const area = ops.area(removed) - ops.area(rest);
            if (area > epsilon) losses.push({ key, area });
            removed = rest;
          }
          if (ops.area(removed) > epsilon) losses.push({ key: part.id, area: ops.area(removed) });
        }
        clear = next;
      }
      const net = clear ? Math.min(angular, Math.max(0, ops.area(clear))) : 0;
      if (![net, angular, open, aperture].every(Number.isFinite)) throw new Error('area');
      if (!detailed) return /** @satisfies {Sample<number>} */ ({ angle, net, angular });
      const visible = clear ? ops.polygons(clear) : [];
      return /** @satisfies {Projection<number>} */ ({ angle, azimuth, offset, aperture, open, angular, net, web: aperture - open,
        extra: angular - net, rim, losses, visible, cells, hidden: countHidden(candidates, holes.length, visible),
        gridHidden: grid.holes.length - cells.length, partial: grid.partial, total: grid.holes.length,
        rimArea: rim ? Math.PI * rim.radius ** 2 : null });
    });
  }
  /** @param {Ray} [options] */
  function curve(options) {
    // At the longest hexagonal chord no cell can transmit a finite area.
    // This is a geometric upper bound, not a predicted field of view.
    return Array.from({ length: 17 }, (_, i) =>
      measure({ ...options, angle: Math.min(89.999999999, cutoff * i / 16) }, false));
  }
  return { measure, curve, dispose, cutoff };
}
