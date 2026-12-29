/** @import { Work } from '../domain/resolution/types.js' */
/** @import { Field, Option } from '../domain/catalog-types.js' */
/** @import { Translate } from './measurements.js' */
import { groupsFor, minimum, optionsFor, ringDisabled } from '../domain/catalog.js';
import { AXES, choiceConflict, needsRingStop, slots, detachable, visor, plug, withORings,
  metricAvailable, onRim, threaded, insert, cone, stopped } from '../domain/options.js';
import { metricSelection } from '../domain/resolution/thread.js';
import { fieldPresentation, guideProjection, groupLabel, groupSummary } from './measurements.js';
import { constructionLabel } from './summary.js';

/** @param {Work} p */
export const openGuide = p => cone(p) || visor(p) || threaded(p) || stopped(p) || (insert(p) && plug(p));

/** @param {Work} p @param {Translate} t */
function matrix(p, t) {
  /** @type {Set<string>} */
  const notes = new Set();

  /** @param {Field} field @param {Option} option */
  function choice(field, [raw, key]) {
    const value = String(raw), id = field.key;
    let label = t(key), disabled = false, title = '';
    if (id === 'construction' && (value === 'integral' || value === 'visor' || value === 'retainer'))
      label = constructionLabel({ ...p, construction: value }, t);
    if (id === 'oRingCount') {
      disabled = ringDisabled(value, p);
      if (value === 'none') label = t(slots(p) ? 'option.clampOnly' : insert(p) ? 'option.noInsertRing' : 'option.noRing');
      if (value === 'two') label = t(cone(p) ? 'option.twoConeRings' : 'option.twoRings');
    }
    if (id === 'frontFace' && value === 'flush')
      label = t(threaded(p) && !insert(p) ? 'option.threadFace' : cone(p) ? 'option.frontFaceFlushCone' : 'option.frontFaceFlush');
    if (id === 'construction' || id === 'retention' || id === 'shape' || id === 'stop') {
      let reason = choiceConflict(p, id, value);
      if (reason && id === 'construction' && value === 'integral' && detachable(p) && withORings(p))
        reason = slots(p) ? 'hint.toIntegralClamped' : 'hint.toIntegral';
      if (reason && value !== p[id]) {
        disabled = true;
        title = t(reason);
        if (!(reason === 'error.cartridgeAxes' && needsRingStop({ ...p, stop: 'none' }) && withORings(p)))
          notes.add(id === 'stop' ? 'hint.removeRings'
            : reason === 'error.cartridgeAxes' && !detachable(p) ? 'hint.forCartridge' : reason);
      }
    }
    return { value, label, disabled, title };
  }

  function help() {
    if (threaded(p)) notes.add(p.position === 'internal' ? 'hint.maleThread' : 'hint.femaleThread');
    if (p.position === 'internal') {
      notes.delete('error.externalOnly');
      notes.add(visor(p) ? 'hint.insertCaptured' : plug(p) ? 'hint.insertPlug' : 'hint.externalOptions');
    }
    if (p.position === 'external' && cone(p) && detachable(p) && !threaded(p)) notes.add('hint.cartCone');
    if (p.retention === 'sleeve') notes.add('hint.separateSleeve');
    return [...notes].map(key => t(key)).join(' ');
  }
  return { choice, help };
}

/** @param {Work} p @param {Translate} t */
export function formProjection(p, t) {
  const { choice, help } = matrix(p, t);
  /** @type {Map<Field, ReturnType<typeof fieldPresentation>>} */
  const labels = new Map();
  /** @param {Field} field */
  function present(field) {
    const label = labels.get(field) ?? fieldPresentation(field, p, t);
    labels.set(field, label);
    return label;
  }
  const groups = groupsFor(p).map(([title, fields, advanced]) => {
    const controls = fields.map(field => {
      const key = field.key, visible = field.show(p);
      const hasHelp = !!field.hint && !Object.hasOwn(AXES, key);
      const pinned = key === 'interference' || key === 'ribHeight' || (key === 'oRingCount' && needsRingStop(p));
      const text = visible ? present(field) : null;
      const choices = optionsFor(field, p).map(option => visible ? choice(field, option) :
        { value: String(option[0]), label: t(option[1]), disabled: false, title: '' });
      return { field, text, choices, hasHelp, pinned, min: field.numeric ? minimum(field, p) : null,
        helpLabel: text && hasHelp ? t('controls.help', { label: text.label }) : '',
        placeholder: field.nullable ? t(key === 'lensRecess' ? 'controls.unknown' : 'controls.auto') : '' };
    });
    const visible = controls.some(control => control.text);
    return { title, controls, advanced, visible, label: visible ? groupLabel(title, p, t) : '',
      summary: advanced && visible ? groupSummary(title, p, t) : '' };
  });
  const captions = new Map(Array.from(labels, ([field, text]) => [field.key, text.label]));
  return { groups, captions, notes: help(), showZeroLength: onRim(p), showMetric: metricAvailable(p),
    metric: metricSelection(p), guide: guideProjection(p, t, present) };
}
