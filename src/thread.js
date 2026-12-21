import { dimensions, ParameterError } from './validation.js';
import { entryChamfer } from './mount-profile.js';

export const THREAD_DEFAULTS = Object.freeze({
  threadPitch: 1, threadDepth: 0.35, threadAngle: 60, threadFlat: 0.2,
  threadStarts: 1, threadHand: 'right', threadRunout: 0.5, threadRelief: 1,
});

export const threaded = p => p.retention === 'threaded';
export const femaleDepth = p => threaded(p) && p.mode === 'outer' ? p.threadDepth : 0;

// The measurable crests of the optic are the roots of the mating part.
// Define the V in axial section after removing the slope of the reference cone.
export function solveThread(p) {
  if (!threaded(p)) return null;
  dimensions(p, 'diameter mountLength skirt threadPitch threadDepth threadFlat threadAngle threadRunout');
  dimensions(p, 'threadRelief clearance', 'nonnegative');
  if (p.shape === 'cone') dimensions(p, 'diameterEnd');
  if (p.stop !== 'none') dimensions(p, 'stopPosition');
  const male = p.mode === 'insert', pitch = p.threadPitch, depth = p.threadDepth;
  const last = p.shape === 'cone' ? p.diameterEnd : p.diameter;
  if (!['left', 'right'].includes(p.threadHand)) throw new ParameterError('error.choice', ['threadHand'], { field: 'threadHand' });
  if (!Number.isSafeInteger(p.threadStarts) || p.threadStarts < 1)
    throw new ParameterError('error.threadStarts', ['threadStarts']);
  const flank = depth * Math.tan(p.threadAngle * Math.PI / 360);
  const lowFlat = pitch - p.threadFlat - 2 * flank;
  if (p.threadAngle >= 180 || !(lowFlat > 0))
    throw new ParameterError('error.threadProfile', ['threadFlat', 'threadPitch', 'threadDepth', 'threadAngle']);
  if (p.clearance >= 2 * depth) throw new ParameterError('error.threadPlay', ['clearance', 'threadDepth']);
  if (!male && Math.min(last, p.diameter) <= 2 * depth)
    throw new ParameterError('error.threadBore', ['threadDepth', 'diameter', 'diameterEnd']);
  const bevel = entryChamfer(p);
  const start = -p.mountLength + bevel;
  const seat = p.stop === 'none' ? 0 : -p.stopPosition;
  const end = seat - p.threadRelief;
  const length = end - start, full = length - 2 * p.threadRunout;
  if (!(full > 0)) throw new ParameterError('error.threadSpan',
    ['mountLength', 'threadRunout', 'threadRelief', 'chamfer', 'stopPosition']);
  // During screw-in, phase is preserved. Compare the worst axial translation
  // on the linear taper, including the relieved tip before the first tooth.
  const rise = (last - p.diameter) / p.mountLength;
  const tipRelief = 2 * bevel * (male ? 1 : Math.cos(Math.PI / p.segments));
  if (rise * (seat - start) > p.clearance + 1e-8 || rise * (seat + p.mountLength) > p.clearance + tipRelief + 1e-8)
    throw new ParameterError('error.threadTaper', ['diameterEnd', 'diameter', 'clearance']);
  const lead = pitch * p.threadStarts;
  if (p.threadStarts * 4 > p.segments || (4 * Math.ceil(length / pitch) + 10) * p.segments > 100000)
    throw new ParameterError('error.threadBudget', ['threadPitch', 'mountLength', 'threadStarts', 'segments']);
  const precision = Math.max(1, p.mountLength) * 2 ** -22;
  if (Math.min(flank, lowFlat, p.threadFlat, p.threadRunout, full, p.threadRelief || Infinity) < precision ||
      Math.max(p.diameter, last) * 2 ** -22 >= depth)
    throw new ParameterError('error.threadResolution', ['threadDepth', 'threadPitch', 'threadFlat', 'threadRunout', 'threadRelief']);
  const minor = a => male ? a - p.clearance : a + p.clearance - 2 * depth;
  return { male, start, end, length, full, lead, flank, lowFlat, turns: full / lead,
    minorA: minor(p.diameter), majorA: minor(p.diameter) + 2 * depth,
    minorB: minor(last), majorB: minor(last) + 2 * depth };
}

export function checkThreadSeat(d) {
  const { p, thread: t, cos } = d;
  if (!t) return;
  const z = p.stop === 'none' ? 0 : -p.stopPosition;
  if (p.stop === 'flange' || (t.male && p.construction === 'retainer')) {
    if ((d.outerAt(z) + p.flangeWidth) * cos <= d.outerAt(z) + p.clearance / 2 + p.threadDepth)
      throw new ParameterError('error.threadFlange', ['flangeWidth', 'threadDepth', 'clearance']);
  }
  if (p.stop === 'shoulder' && p.stopOpening / cos >= d.fitAt(z) - p.clearance - 2 * p.threadDepth)
    throw new ParameterError('error.threadShoulder', ['stopOpening', 'threadDepth', 'clearance']);
  if (!t.male && p.construction === 'retainer' && 2 * d.supportRadius >= t.minorB - p.clearance)
    throw new ParameterError('error.threadSeat', ['cartridgeRim', 'opticalDiameter', 'cartDiameter', 'threadDepth']);
  if (t.male && p.construction === 'visor' && !p.threadRelief && !d.maxZ)
    throw new ParameterError('error.threadLand', ['threadRelief']);
  if (!t.male && p.construction === 'visor' && 2 * d.cartridgeRadius > Math.min(t.minorA, t.minorB))
    throw new ParameterError('error.threadTransit', ['cartDiameter', 'threadDepth', 'diameter', 'diameterEnd']);
}

// A helical crest can peak between X and Y, or at only one azimuth near a
// runout. The enclosing diameter is twice the greatest distance to the axis.
export function enclosingDiameter(parts) {
  let r2 = 0;
  for (const { positions: v } of parts) {
    for (let i = 0; i < v.length; i += 3) r2 = Math.max(r2, v[i] ** 2 + v[i + 1] ** 2);
  }
  return 2 * Math.sqrt(r2);
}
