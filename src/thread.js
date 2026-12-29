export { THREAD_DEFAULTS, threaded, METRIC_PITCHES, metricProfile, metricSelection, femaleDepth, threadSection, solveThread, checkThreadSeat } from './domain/resolution/thread.js';

// A helical crest can peak between X and Y, or at only one azimuth near a
// runout. The enclosing diameter is twice the greatest distance to the axis.
export function enclosingDiameter(parts) {
  let r2 = 0;
  for (const { positions: v } of parts) {
    for (let i = 0; i < v.length; i += 3) r2 = Math.max(r2, v[i] ** 2 + v[i + 1] ** 2);
  }
  return 2 * Math.sqrt(r2);
}
