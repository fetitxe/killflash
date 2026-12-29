import { t, formatNumber } from './i18n.js';
import { validateConfig } from './io/config.js';
import { METRIC_PITCHES, metricProfile } from './thread.js';
import { formProjection, openGuide } from './ui/form.js';
import { createMeasurementGuides, updateMeasurementGuides } from './measurement-guide.js';
import { extendedRing } from './domain/options.js';
import { FIELDS, bankFields, parseValue } from './domain/catalog.js';
export { FIELDS, GROUPS, groupsFor } from './domain/catalog.js';

const states = new WeakMap();
// Keep the full derived dimension until the user edits its rounded display.
const derivedSizes = new WeakMap();
export function writeCorrection(input, value) {
  derivedSizes.delete(input);
  input.value = String(value);
}
function writeMetricDepth(input, depth) {
  // Keep the full irrational depth until the user edits the displayed value.
  input.value = Number(depth.toFixed(5));
  derivedSizes.set(input, depth);
}
export function switchRingSizing(form) {
  const p = readControls(form);
  if (!extendedRing(p)) return;
  const byDiameter = p.openingMode === 'custom';
  const key = byDiameter ? 'opticalDiameter' : 'cartridgeRim';
  let value;
  try {
    value = validateConfig({ ...p, openingMode: byDiameter ? 'auto' : 'custom' }).p[key];
  } catch (error) {
    // An invalid previous dimension need not prevent editing the other one.
    if (error.fields) return;
    throw error;
  }
  const input = form.elements[key];
  input.value = Number(value.toFixed(4));
  derivedSizes.set(input, value);
}
export function renderControls(form, p) {
  const expanded = new Map(Array.from(form.querySelectorAll('details[data-control-group]:not([hidden])'),
    section => [section.dataset.controlGroup, section.open]));
  const previous = states.get(form)?.parameters;
  const sameGuide = previous && bankFields.every(k => previous[k] === p[k]);
  const showGuide = sameGuide ? form.querySelector('[data-measure-group="group.diameter"]').open
    : openGuide(p);
  const view = formProjection(p, t);
  states.set(form, { parameters: p });
  form.replaceChildren(); form.noValidate = true;
  for (const { title, controls, advanced } of view.groups) {
    const group = document.createElement(advanced ? 'details' : 'fieldset');
    group.dataset.controlGroup = title;
    const heading = document.createElement(advanced ? 'summary' : 'legend');
    const caption = document.createElement('span');
    caption.dataset.groupLabel = title;
    heading.append(caption); group.append(heading);
    const contents = advanced ? document.createElement('fieldset') : group;
    if (advanced) {
      group.className = 'advanced-options';
      group.open = expanded.get(title) ?? (title === 'group.thread');
      const summary = document.createElement('span');
      summary.className = 'setting-values';
      const flag = document.createElement('span');
      flag.className = 'invalid-setting';
      heading.append(summary, flag);
      group.append(contents);
    }
    for (const { field: f, choices, min, hasHelp } of controls) {
      const wrap = document.createElement('div'); wrap.dataset.field = f.key;
      if (f.segmented) {
        const segment = document.createElement('fieldset');
        const legend = document.createElement('legend'); legend.dataset.controlLabel = f.key;
        const row = document.createElement('div'); row.className = 'matrix-options';
        for (const { value } of choices) {
          const label = document.createElement('label'), input = document.createElement('input');
          input.type = 'radio'; input.name = f.key; input.value = value; input.checked = value === p[f.key];
          const text = document.createElement('span');
          label.append(input, text); row.append(label);
        }
        segment.append(legend, row); wrap.append(segment); contents.append(wrap);
        continue;
      }
      const label = document.createElement('label'); label.htmlFor = f.key;
      const caption = document.createElement('span'); caption.dataset.controlLabel = f.key; label.append(caption);
      let input;
      if (f.options) {
        input = document.createElement('select');
        for (const { value } of choices) input.append(new Option('', value));
      } else {
        input = document.createElement('input'); input.type = f.checkbox ? 'checkbox' : 'number';
        if (!f.checkbox) {
          if (min !== null) input.min = min;
          input.step = f.step; input.inputMode = f.integer ? 'numeric' : 'decimal';
        }
      }
      input.id = input.name = f.key;
      // A partial number (badInput) cannot be written back to a native
      // numeric control. Keep it invalid until edited, even if optional.
      if (f.nullable && Number.isNaN(p[f.key])) {
        derivedSizes.set(input, NaN);
        input.addEventListener('input', () => derivedSizes.delete(input), { once: true });
      }
      if (f.key === 'threadDepth' || (extendedRing(p) && ['opticalDiameter', 'cartridgeRim'].includes(f.key))) {
        input.addEventListener('input', () => derivedSizes.delete(input));
      }
      if (f.checkbox) { input.checked = p[f.key]; label.prepend(input); wrap.append(label); }
      else {
        input.value = p[f.key] ?? '';
        if (f.key === 'threadDepth' && view.metric) writeMetricDepth(input, p.threadDepth);
        wrap.append(label, input);
      }
      if (hasHelp) {
        const hint = document.createElement('p');
        hint.className = 'hint'; hint.id = 'hint-' + f.key;
        input.setAttribute('aria-describedby', hint.id);
        const help = document.createElement('button');
        help.type = 'button'; help.className = 'field-help'; help.textContent = '?';
        help.setAttribute('aria-controls', hint.id);
        help.setAttribute('aria-expanded', 'false');
        help.addEventListener('click', () => {
          hint.hidden = !hint.hidden;
          help.setAttribute('aria-expanded', String(!hint.hidden));
        });
        wrap.append(help, hint);
      }
      if (f.key === 'mountLength') {
        const note = document.createElement('p');
        note.className = 'hint'; note.id = 'zero-length';
        wrap.append(note);
      }
      contents.append(wrap);
    }
    form.append(group);
  }
  const description = document.createElement('p'); description.id = 'matrix-help'; description.className = 'matrix-help';
  form.firstElementChild.append(description);
  for (const input of form.firstElementChild.querySelectorAll('input,select')) input.setAttribute('aria-describedby', description.id);
  createMeasurementGuides(form, showGuide);
  const preset = document.createElement('div');
  preset.className = 'metric-preset';
  const label = document.createElement('label'), select = document.createElement('select');
  label.htmlFor = select.id = 'metric-pitch';
  const note = document.createElement('p');
  note.id = 'metric-info'; note.className = 'hint';
  select.setAttribute('aria-describedby', note.id);
  select.addEventListener('input', event => {
    // Apply the whole profile before the single form invalidation and regeneration.
    if (!select.value) {
      event.stopPropagation();
      form.elements.threadPitch.focus({ preventScroll: true });
      return;
    }
    for (const [key, value] of Object.entries(metricProfile(Number(select.value)))) {
      if (key === 'threadDepth') writeMetricDepth(form.elements[key], value);
      else form.elements[key].value = value;
    }
  });
  preset.append(label, select, note);
  form.querySelector('[data-field="threadPitch"]').before(preset);
  translatePreset(form);
  const actions = document.createElement('div'); actions.className = 'form-actions';
  const reset = document.createElement('button'); reset.type = 'button'; reset.id = 'reset-parameters'; reset.className = 'secondary'; reset.textContent = t('controls.reset');
  const submit = document.createElement('button'); submit.type = 'submit'; submit.className = 'primary'; submit.textContent = t('controls.update');
  actions.append(reset, submit); form.append(actions); updateControls(form, p, view);
}
function translatePreset(form) {
  const preset = form.querySelector('.metric-preset');
  preset.querySelector('label').textContent = t('controls.metric');
  preset.querySelector('p').textContent = t('controls.metricHint');
  const custom = new Option(t('controls.manualProfile'), '');
  preset.querySelector('select').replaceChildren(custom, ...METRIC_PITCHES.map(pitch =>
    new Option(formatNumber(pitch) + ' mm', String(pitch))));
}
export function readControls(form) {
  const p = { ...states.get(form).parameters };
  for (const f of FIELDS) {
    const input = form.elements[f.key];
    if (derivedSizes.has(input)) { p[f.key] = derivedSizes.get(input); continue; }
    p[f.key] = f.checkbox ? input.checked : parseValue(f, input.value, !!input.validity?.badInput);
  }
  return p;
}

export function controlLabel(form, key) {
  return states.get(form).captions.get(key);
}
export function updateControls(form, p, view = formProjection(p, t)) {
  states.get(form).captions = view.captions;
  form.querySelector('.metric-preset').hidden = !view.showMetric;
  form.querySelector('#metric-pitch').value = view.metric;
  const zeroLength = form.querySelector('#zero-length');
  zeroLength.hidden = !view.showZeroLength;
  zeroLength.textContent = t('controls.zeroLength');
  const description = form.querySelector('#matrix-help');
  description.textContent = view.notes;
  description.hidden = !view.notes;
  for (const { title, controls, advanced, visible, label, summary } of view.groups) {
    const group = form.querySelector('[data-control-group="' + title + '"]');
    group.hidden = !visible;
    group.querySelector('[data-group-label]').textContent = label;
    if (advanced && visible) {
      group.querySelector('fieldset').setAttribute('aria-label', label);
      group.querySelector('.setting-values').textContent = summary;
      group.querySelector('.invalid-setting').textContent = t('controls.fix');
    }
    for (const { field, text, choices, pinned, helpLabel, placeholder } of controls) {
      const wrap = group.querySelector('[data-field="' + field.key + '"]');
      const input = form.elements[field.key];
      wrap.hidden = !text;
      if (!field.segmented) input.disabled = !text;
      if (!text) continue;
      wrap.querySelector('[data-control-label]').textContent = text.label;
      if (choices.length) {
        const nodes = Array.from(field.segmented ? input : input.options);
        for (const choice of choices) {
          const node = nodes.find(option => option.value === choice.value);
          const caption = field.segmented ? node.nextElementSibling : node;
          if (caption.textContent !== choice.label) caption.textContent = choice.label;
          node.disabled = choice.disabled;
          node.title = choice.title;
        }
      }
      const help = wrap.querySelector('.field-help');
      if (!help) continue;
      const hint = wrap.querySelector('.hint');
      hint.textContent = text.hint;
      help.hidden = pinned;
      help.setAttribute('aria-label', helpLabel);
      hint.hidden = !pinned && help.getAttribute('aria-expanded') !== 'true';
      if (field.nullable) input.placeholder = placeholder;
    }
  }
  updateMeasurementGuides(form, p, view.guide);
}
export function translateControls(form) {
  translatePreset(form);
  form.querySelector('#reset-parameters').textContent = t('controls.reset'); form.querySelector('[type="submit"]').textContent = t('controls.update');
  updateControls(form, readControls(form));
}
