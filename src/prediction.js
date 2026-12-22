import { validateConfig } from './config.js';
import { fieldLimits, observeLimits } from './limits.js';

const counts = new Set(['ribCount', 'slotCount', 'threadStarts']);
const measurements = new Set(['diameter', 'diameterEnd', 'visorRimOpening', 'visorRimOuter', 'lensRecess']);
const lower = op => op === '>' || op === '≥';
const strict = op => op === '<' || op === '>';
const tidy = x => Number(x.toPrecision(14));
const violates = (x, r) => lower(r.op) ? x < r.bound || (strict(r.op) && x === r.bound)
  : x > r.bound || (strict(r.op) && x === r.bound);

// Always probe a fresh editor record. In particular automatic sizes must be
// recomputed, not copied from the preceding solved geometry.
export function assess(p) {
  return { ...observeLimits(() => validateConfig(p)), input: p };
}

function check(p, field) {
  const tried = new Map();
  return value => {
    if (!Number.isFinite(value)) return false;
    if (!tried.has(value)) {
      try {
        validateConfig({ ...p, [field]: value });
        tried.set(value, true);
      } catch (error) {
        if (!error.code) throw error;
        tried.set(value, false);
      }
    }
    return tried.get(value);
  };
}

// A numerical search gives a local reference, never a proof that every
// intervening dimension is possible. Keep the tested side of the bracket.
function boundary(ok, good, bad, integer) {
  for (let i = 0; i < 32; i++) {
    if (Math.abs(good - bad) <= (integer ? 1 : 1e-8)) break;
    const middle = integer ? Math.floor((good + bad) / 2) : (good + bad) / 2;
    if (middle === good || middle === bad) break;
    if (ok(middle)) good = middle;
    else bad = middle;
  }
  if (integer) return good;
  const inward = good > bad ? Math.ceil : Math.floor;
  const rounded = inward(good * 1e6);
  // A Float32 comparison on a moving surface can change on either
  // side of a decimal rounding. Revalidate the actual displayed number.
  for (const units of [0, 1, 2, 4, 8, 16]) {
    const value = (rounded + Math.sign(good - bad) * units) / 1e6;
    if (ok(value)) return value;
  }
  return good;
}

// Validate each end with the other controls fixed. A chamfer, an automatic
// pocket or a tapered groove can move the limiting surface as we edit.
export function predictField(draft, field) {
  const p = draft.input, value = p[field], integer = counts.has(field);
  const known = fieldLimits(draft.limits, field);
  if (!draft.result || field === 'rotation') return [];
  const ok = check(p, field);
  const current = value ?? known.find(r => Number.isFinite(r.actual))?.actual;
  // An unknown lens has a constraint on its input but no measured position.
  if (field === 'lensRecess' && value === null) return known;
  if (!Number.isFinite(current) || !ok(current)) return [];
  const result = [];
  for (const sign of [-1, 1]) {
    const side = r => lower(r.op) === (sign < 0);
    const rule = known.find(side);
    let end;
    if (rule) {
      end = tidy(rule.bound);
      if (strict(rule.op)) {
        const inset = integer ? 1 : Math.min(Math.abs(end - current) / 2, 1e-5);
        end -= sign * inset;
      }
      if (sign * (end - current) < -1e-10) continue;
      if (ok(end)) {
        // Ignore a moving bound that can already be exceeded.
        const beyond = rule.bound + sign * (integer ? 1 : Math.max(1e-5, Math.abs(rule.bound) * 1e-6));
        if (!ok(beyond)) {
          // A rounded inclusive dimension must still work when typed back.
          const shown = Number(end.toFixed(6));
          if (!strict(rule.op) && !ok(shown)) {
            const inward = sign < 0 ? Math.ceil : Math.floor;
            const reference = inward(end * 1e6) / 1e6;
            if (ok(reference)) result.push({ ...rule, bound: reference, reference: true });
          } else result.push({ ...rule, bound: tidy(rule.bound) });
          continue;
        }
        // A shrinking automatic bevel may have removed the apparent
        // constraint. Check the original zero constraint separately.
        const zero = draft.limits.find(r => r.field === field && !r.quantity && side(r) && r.bound === 0);
        if (zero && ok(strict(zero.op) ? -sign * 1e-5 : 0) && !ok(sign * 1e-5)) {
          result.push(zero);
          continue;
        }
        end = undefined;
      }
    }
    if (end === undefined) {
      // Search only at the scale of this assembly. A search horizon must
      // never become a user-facing constraint.
      const scale = Math.max(1, Math.abs(current), p.diameter, p.mountLength);
      const offsets = integer ? [1, 4, 16, 64, 256, 1024] : [scale / 8, scale, 4 * scale];
      end = offsets.map(d => current + sign * d).find(x => !ok(x));
      if (end === undefined) continue;
    }
    const bound = boundary(ok, current, end, integer);
    if (!integer && !ok(Number(bound.toFixed(6)))) continue;
    result.push({ field, actual: current, bound, op: sign < 0 ? '≥' : '≤', reference: !integer });
  }
  return result;
}

function correction(draft, control, previous) {
  const { input: p } = draft, field = control.key, actual = p[field];
  const integer = counts.has(field), step = control.step;
  if (!Number.isFinite(actual)) return;
  const ok = check(p, field);
  const rules = fieldLimits(draft.limits, field).filter(r => violates(actual, r));
  if (integer && !Number.isInteger(actual)) {
    const value = Math.round(actual);
    if (ok(value)) return { field, value };
  }
  for (const r of rules) {
    const direction = lower(r.op) ? 1 : -1;
    const limit = tidy(r.bound);
    // Strict inequalities have no nearest admissible real value. Offer
    // a point on the editor's step grid, not a fabricated tolerance.
    const grid = direction > 0 ? Math.floor(limit / step) + 1 : Math.ceil(limit / step) - 1;
    const values = strict(r.op) || integer ? [] : [Number(limit.toFixed(6)), limit];
    values.push(tidy(grid * step), tidy((grid + direction) * step));
    if (integer && !strict(r.op)) values.unshift(direction > 0 ? Math.ceil(limit) : Math.floor(limit));
    for (const value of values) {
      if (value === actual || violates(value, r)) continue;
      if (ok(value)) return { field, value, rule: { ...r, actual, bound: limit } };
    }
  }

  // Compounded constraints may fail before the inverse is evaluated.
  // Search along one axis only, starting with the previous good dimension.
  const seeds = [previous?.[field]];
  if (control.nullable) {
    const auto = assess({ ...p, [field]: null });
    if (auto.result) {
      const implicit = auto.limits.find(r => r.field === field && Number.isFinite(r.actual));
      if (implicit) seeds.push(implicit.actual);
    }
  }
  for (const factor of [1, 5, 20, 100, 500]) seeds.push(tidy(actual - factor * step), tidy(actual + factor * step));
  for (const seed of seeds) {
    if (seed === actual || !ok(seed)) continue;
    const edge = boundary(ok, seed, actual, integer);
    const round = seed > actual ? Math.ceil : Math.floor;
    const value = tidy(round(edge / step) * step);
    const candidate = ok(value) ? value : seed;
    return { field, value: candidate, rule: { field, actual, bound: edge,
      op: seed > actual ? '≥' : '≤', reference: !integer } };
  }
}

// Candidates still need the mesh check in the generation worker. Never edit
// measured optic dimensions or turn on interference to make another field fit.
export function planCorrections(draft, preferred, fields, previous) {
  const { input: p, error, conflict } = draft;
  if (!error?.fields?.length) return { conflict, choices: [] };
  const keys = new Set([preferred, conflict?.field, ...error.fields]);
  const choices = [];
  let diagnostic = conflict;
  for (const key of keys) {
    const control = fields.find(f => f.key === key);
    if (!control?.step || !control.show(p) || (measurements.has(key) && key !== preferred)) continue;
    const choice = correction(draft, control, previous);
    if (!choice) continue;
    if (key === preferred && choice.rule) {
      // The first failing comparison can mask a tighter constraint.
      // Re-evaluate from a compatible point on the very same axis.
      const restored = assess({ ...p, [key]: choice.value });
      const nearest = predictField(restored, key).find(r => violates(p[key], r));
      diagnostic = nearest ? { ...nearest, actual: p[key] } : choice.rule;
    }
    if (measurements.has(key)) continue;
    choices.push(choice);
    if (choices.length === 4) break;
  }
  return { conflict: diagnostic, choices };
}
