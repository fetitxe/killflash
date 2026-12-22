import { outside, guide } from './limits.js';
import { dimensions, ParameterError } from './validation.js';
import { entryChamfer } from './mount-profile.js';

export const THREAD_DEFAULTS = Object.freeze({
  threadPitch: 1, threadDepth: 0.35, threadAngle: 60, threadFlat: 0.2,
  threadStarts: 1, threadHand: 'right', threadRunout: 0.5, threadRelief: 1,
});

export const threaded = p => p.retention === 'threaded';
// ISO 68-1 basic profile. Pitches are shortcuts, not nominal optic diameters.
export const METRIC_PITCHES = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]);
export function metricProfile(pitch) {
  if (!METRIC_PITCHES.includes(pitch)) throw new RangeError('pitch');
  return { threadPitch: pitch, threadAngle: 60, threadFlat: pitch / 8,
    threadDepth: 5 * Math.sqrt(3) * pitch / 16, threadStarts: 1 };
}
export function metricSelection(p) {
  if (p.shape !== 'cylinder' || !threaded(p) || !METRIC_PITCHES.includes(p.threadPitch)) return '';
  return Object.entries(metricProfile(p.threadPitch)).every(([key, value]) => p[key] === value)
    ? String(p.threadPitch) : '';
}
export const femaleDepth = p => threaded(p) && p.mode === 'outer' ? p.threadDepth : 0;

export function threadSection(p) {
  const flank = p.threadDepth * Math.tan(p.threadAngle * Math.PI / 360);
  return { flank, lowFlat: p.threadPitch - p.threadFlat - 2 * flank };
}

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
  if (outside('threadStarts', p.threadStarts, '≥', 1) || !Number.isSafeInteger(p.threadStarts))
    throw new ParameterError('error.threadStarts', ['threadStarts']);
  const { flank, lowFlat } = threadSection(p);
  const slope = 2 * Math.tan(p.threadAngle * Math.PI / 360);
  if (p.threadAngle < 180) {
    guide('threadAngle', p.threadAngle, '<', Math.atan((pitch - p.threadFlat) / (2 * depth)) * 360 / Math.PI);
    guide('threadFlat', p.threadFlat, '<', pitch - 2 * flank);
    guide('threadPitch', pitch, '>', p.threadFlat + 2 * flank);
    guide('threadDepth', depth, '>', p.clearance / 2);
  }
  if (outside('threadAngle', p.threadAngle, '<', 180) ||
      outside('threadDepth', depth, '<', (pitch - p.threadFlat) / slope, !(lowFlat > 0)))
    throw new ParameterError('error.threadProfile', ['threadFlat', 'threadPitch', 'threadDepth', 'threadAngle']);
  if (outside('clearance', p.clearance, '<', 2 * depth)) throw new ParameterError('error.threadPlay', ['clearance', 'threadDepth']);
  if (!male && outside('threadDepth', depth, '<', Math.min(last, p.diameter) / 2))
    throw new ParameterError('error.threadBore', ['threadDepth', 'diameter', 'diameterEnd']);
  const bevel = entryChamfer(p);
  const start = -p.mountLength + bevel;
  const seat = p.stop === 'none' ? 0 : -p.stopPosition;
  const end = seat - p.threadRelief;
  const length = end - start, full = length - 2 * p.threadRunout;
  if (p.stop !== 'none') guide('stopPosition', p.stopPosition, '<', -start - p.threadRelief - 2 * p.threadRunout);
  guide('threadRelief', p.threadRelief, '<', seat - start - 2 * p.threadRunout);
  guide('mountLength', p.mountLength, '>', bevel - seat + p.threadRelief + 2 * p.threadRunout);
  guide('chamfer', bevel, '<', p.mountLength + seat - p.threadRelief - 2 * p.threadRunout);
  if (outside('threadRunout', p.threadRunout, '<', length / 2, !(full > 0))) throw new ParameterError('error.threadSpan',
    ['mountLength', 'threadRunout', 'threadRelief', 'chamfer', 'stopPosition']);
  // During screw-in, phase is preserved. Compare the worst axial translation
  // on the linear taper, including the relieved tip before the first tooth.
  const rise = (last - p.diameter) / p.mountLength;
  const tipRelief = 2 * bevel * (male ? 1 : Math.cos(Math.PI / p.segments));
  if (outside('clearance', p.clearance, '≥', Math.max(rise * (seat - start), rise * (seat + p.mountLength) - tipRelief),
      rise * (seat - start) > p.clearance + 1e-8 || rise * (seat + p.mountLength) > p.clearance + tipRelief + 1e-8))
    throw new ParameterError('error.threadTaper', ['diameterEnd', 'diameter', 'clearance']);
  const lead = pitch * p.threadStarts;
  const maxSteps = Math.floor((100000 / p.segments - 10) / 4);
  if (outside('threadStarts', p.threadStarts, '≤', Math.floor(p.segments / 4)) ||
      outside('threadPitch', pitch, '≥', length / maxSteps, (4 * Math.ceil(length / pitch) + 10) * p.segments > 100000))
    throw new ParameterError('error.threadBudget', ['threadPitch', 'mountLength', 'threadStarts', 'segments']);
  const precision = Math.max(1, p.mountLength) * 2 ** -22;
  if (Math.min(flank, lowFlat, p.threadFlat, p.threadRunout, full, p.threadRelief || Infinity) < precision ||
      Math.max(p.diameter, last) * 2 ** -22 >= depth)
    throw new ParameterError('error.threadResolution', ['threadDepth', 'threadPitch', 'threadFlat', 'threadRunout', 'threadRelief']);
  const minor = a => male ? a - p.clearance : a + p.clearance - 2 * depth;
  // Compare crest envelopes at the widest full-depth plane. Flat-to-vertex
  // variation can exhaust a small nominal engagement even with c < 2h.
  const widest = Math.max(...[start + p.threadRunout, end - p.threadRunout].map(z =>
    p.diameter + rise * (male ? -z : z + p.mountLength)));
  const k = Math.cos(Math.PI / p.segments);
  const crestOverlap = (male ? (minor(widest) + 2 * depth) * k - widest : widest - minor(widest) / k) / 2;
  return { male, start, end, length, full, lead, flank, lowFlat, turns: full / lead, crestOverlap,
    minorA: minor(p.diameter), majorA: minor(p.diameter) + 2 * depth,
    minorB: minor(last), majorB: minor(last) + 2 * depth };
}

export function checkThreadSeat(d) {
  const { p, thread: t } = d;
  if (t.male && p.construction === 'visor' && !d.maxZ && outside('threadRelief', p.threadRelief, '>', 0))
    throw new ParameterError('error.threadLand', ['threadRelief']);
  if (!t.male && p.construction === 'visor' && outside('cartDiameter', 2 * d.cartridgeRadius, '≤', Math.min(t.minorA, t.minorB)))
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
