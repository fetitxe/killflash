import { t, formatNumber } from './i18n.js';
import { validateConfig } from './config.js';
import { threaded, METRIC_PITCHES, metricProfile, metricSelection } from './thread.js';
import { AXES, choiceConflict } from './matrix.js';
import { constructionLabel } from './model-text.js';
import { extendedRing, fullLengthCoupon } from './designs.js';
import { createMeasurementGuides, updateMeasurementGuides } from './measurement-guide.js';
import { fieldPresentation, groupLabel, groupSummary } from './field-text.js';
import { withORings, needsRingStop } from './o-ring.js';
import { crestFit, withRibs } from './sleeve-ribs.js';
const sleeve = p => p.mode === 'sleeve', slots = p => p.mode === 'slotted';
const detachable = p => p.construction !== 'integral', visor = p => p.construction === 'visor', plug = p => p.construction === 'retainer';
const mounted = p => p.mountLength > 0;
const number = (key, label, step, hint = '', show = () => true, nullable = false) => ({ key, label, step, hint: hint || 'hint.' + key, show, nullable });
const choice = (key, label, options, hint = '', show = () => true) => ({ key, label, options, hint: hint || 'hint.' + key, show });
const axis = (key, segmented = false, show) => ({
  ...choice(key, 'field.' + key, AXES[key].map(value => [value, 'option.' + key + '.' + value]), '', show), segmented,
});
const check = (key, label, hint, show) => ({ key, label, checkbox: true, hint, show });
const sizing = (key, label, hint, show = () => true) => choice(key, label, [['auto', 'option.automatic'], ['custom', 'option.custom']], hint, show);
export const GROUPS = [
  ['group.mode', [
    axis('position', true),
    axis('shape', true),
    axis('construction', true),
    axis('retention'),
    axis('stop', false, p => (!detachable(p) && mounted(p)) || p.stop !== 'none'),
  ]],
  ['group.diameter', [
    number('diameter', 'field.diameter', 0.1),
    number('diameterEnd', 'field.diameterEnd', 0.1, 'hint.diameterEnd', p => p.shape === 'cone'),
    number('mountLength', 'field.mountLength', 0.1, 'hint.engagement'),
    choice('frontFace', 'field.frontFace', [['flush', 'option.frontFaceFlush'], ['measured', 'option.frontFaceMeasured']], 'hint.frontFace', visor),
    number('visorRimOuter', 'field.visorRimOuter', 0.1, 'hint.visorRimOuter', p => visor(p) && p.frontFace !== 'flush'),
    number('visorRimOpening', 'field.visorRimOpening', 0.1, 'hint.frontOpening', visor),
  ]],
  ['group.hexSize', [
    number('hexSize', 'field.hexSize', 0.1),
    number('wall', 'field.wall', 0.05),
    number('height', 'field.height', 0.1, 'hint.height'),
  ]],
  ['group.thread', [
    number('threadPitch', 'field.threadPitch', 0.05, '', threaded),
    number('threadDepth', 'field.threadDepth', 0.01, '', threaded),
    number('threadAngle', 'field.threadAngle', 1, '', threaded),
    number('threadFlat', 'field.threadFlat', 0.01, '', threaded),
    number('threadStarts', 'field.threadStarts', 1, '', threaded),
    choice('threadHand', 'field.threadHand', [['right', 'option.threadRight'], ['left', 'option.threadLeft']], '', threaded),
    number('threadRunout', 'field.threadRunout', 0.05, '', threaded),
    number('threadRelief', 'field.threadRelief', 0.1, '', threaded),
  ], true],
  ['group.sleeve', [
    number('sleeveThickness', 'field.sleeveThickness', 0.1, 'hint.sleeveThickness', sleeve),
    number('innerFit', 'field.innerFit', 0.05, 'hint.innerFit', sleeve),
    number('outerFit', 'field.outerFit', 0.05, 'hint.outerFit', sleeve),
    number('ribCount', 'field.ribCount', 1, '', sleeve),
    number('ribHeight', 'field.ribHeight', 0.05, '', withRibs),
    number('ribWidth', 'field.ribWidth', 0.1, '', withRibs),
    check('interference', 'field.interference', 'hint.interference', p => sleeve(p) && (p.innerFit < 0 || p.outerFit < 0 || p.interference || (p.shape === 'cone' && p.diameterEnd > p.diameter) || (withRibs(p) && crestFit(p) < 0))),
    number('sleeveFrontGap', 'field.sleeveFrontGap', 0.1, 'hint.sleeveFrontGap', sleeve),
    check('sleeveLip', 'field.sleeveLip', 'hint.sleeveLip', sleeve),
    number('lipWidth', 'field.lipWidth', 0.1, '', p => sleeve(p) && p.sleeveLip),
    number('lipThickness', 'field.lipThickness', 0.1, '', p => sleeve(p) && p.sleeveLip),
  ], true],
  ['group.slots', [
    number('slotCount', 'field.slotCount', 1, '', slots),
    number('slotWidth', 'field.slotWidth', 0.1, 'hint.slotWidth', slots),
    sizing('slotSizing', 'field.slotSizing', 'hint.slotSizing', slots),
    number('bridge', 'field.bridge', 0.1, 'hint.bridge', slots),
    number('slotLength', 'field.slotLength', 0.1, 'hint.slotLength', p => slots(p) && p.slotSizing === 'custom'),
    number('clampWidth', 'field.clampWidth', 0.1, 'hint.hardwareWidth', slots),
    sizing('clampSizing', 'field.clampSizing', 'hint.clampSizing', slots),
    number('clampPosition', 'field.clampPosition', 0.1, '', p => slots(p) && p.clampSizing === 'custom'),
    number('clampRecess', 'field.clampRecess', 0.1, 'hint.clampRecess', slots),
  ], true],
  ['group.retention', [
    choice('oRingCount', 'field.oRingCount', [['none', 'option.noRing'], ['one', 'option.oneRing'], ['two', 'option.twoRings']], '', p => slots(p) || withORings(p)),
    number('oRingSection', 'field.oRingSection', 0.1, '', withORings),
    number('oRingID', 'field.oRingID', 0.1, '', withORings, true),
    number('oRingSecondID', 'field.oRingSecondID', 0.1, '', p => withORings(p) && p.shape === 'cone' && p.oRingCount === 'two', true),
    number('oRingSqueeze', 'field.oRingSqueeze', 1, '', withORings),
    number('oRingPosition', 'field.oRingPosition', 0.1, '', withORings, true),
    number('oRingSecondPosition', 'field.oRingSecondPosition', 0.1, '', p => withORings(p) && p.oRingCount === 'two', true),
  ], true],
  ['group.cartridge', [
    number('cartridgeRim', 'field.minimumFrame', 0.1, 'hint.minimumFrame', p => detachable(p) && (!extendedRing(p) || p.openingMode === 'auto')),
    number('gridStandOff', 'field.gridStandOff', 0.01, 'hint.gridStandOff', detachable),
    choice('cartSizing', 'field.cartSizing', [['auto', 'option.automatic'], ['fixed', 'option.fixedDiameter']], 'hint.cartSizing', detachable),
    number('cartDiameter', 'field.cartDiameter', 0.1, '', p => detachable(p) && p.cartSizing === 'fixed'),
    number('cartridgeOverlap', 'field.cartridgeOverlap', 0.1, 'hint.cartridgeOverlap', detachable),
    number('cartridgeClearance', 'field.cartridgeClearance', 0.05, 'hint.cartridgeClearance', detachable),
    number('cartridgeAxialPlay', 'field.cartridgeAxialPlay', 0.05, 'hint.cartridgeAxialPlay', detachable),
  ], true],
  ['group.plugMount', [
    number('cartridgeSeat', 'field.cartridgeSeat', 0.1, 'hint.cartridgeSeat', plug),
    number('retainerThickness', 'field.retainerThickness', 0.1, 'hint.retainerThickness', plug),
    number('retainerLength', 'field.retainerLength', 0.1, 'hint.retainerLength', plug),
    number('retainerInterference', 'field.retainerInterference', 0.01, 'hint.retainerInterference', plug),
    number('retainerChamfer', 'field.retainerChamfer', 0.05, 'hint.retainerChamfer', plug),
  ], true],
  ['group.fits', [
    number('clearance', 'field.clearance', 0.05, 'hint.clearance', p => !sleeve(p)),
    number('skirt', 'field.skirt', 0.1, 'hint.skirt', mounted),
    number('rim', 'field.rim', 0.1, '', p => !detachable(p)),
    number('frameDepth', 'field.frameDepth', 0.1, 'hint.frameDepth', p => !plug(p)),
    number('cartridgeBodyWall', 'field.cartridgeBodyWall', 0.1, 'hint.cartridgeBodyWall', p => detachable(p) && !(visor(p) && p.mode === 'insert')),
    sizing('chamferMode', 'field.chamferMode', 'hint.autoChamfer', mounted),
    number('chamfer', 'field.chamfer', 0.05, 'hint.chamfer', p => mounted(p) && p.chamferMode === 'custom'),
  ], true],
  ['group.stop', [
    number('stopPosition', 'field.stopPosition', 0.1, 'hint.stopPosition', p => mounted(p) && p.stop !== 'none'),
    number('stopThickness', 'field.stopThickness', 0.1, '', p => mounted(p) && p.stop !== 'none'),
    sizing('shoulderSizing', 'field.shoulderSizing', 'hint.shoulderSizing', p => p.stop === 'shoulder'),
    number('stopOpening', 'field.stopOpening', 0.1, '', p => p.stop === 'shoulder' && p.shoulderSizing === 'custom'),
    number('flangeWidth', 'field.flangeWidth', 0.1, '', p => p.stop === 'flange' || (p.mode === 'insert' && plug(p))),
  ], true],
  ['group.reference', [
    sizing('openingMode', 'field.openingMode', 'hint.openingMode'),
    number('opticalDiameter', 'field.opticalDiameter', 0.1, '', p => p.openingMode === 'custom'),
    number('lensRecess', 'field.lensRecess', 0.1, 'hint.lensOptional', () => true, true),
  ], true],
  ['group.perimeterPolicy', [
    choice('perimeterPolicy', 'field.perimeterPolicy', [['clip', 'option.perimeterPolicy.clip'], ['close', 'option.perimeterPolicy.close']]),
    number('residualWidth', 'field.residualWidth', 0.1, 'hint.residualWidth', p => p.perimeterPolicy === 'close'),
    number('rotation', 'field.rotation', 1),
    choice('segments', 'field.segments', [[96, 'option.segments.96'], [192, 'option.segments.192'], [384, 'option.segments.384']]),
    number('couponLength', 'field.couponLength', 0.1, 'hint.couponLength', p => !fullLengthCoupon(p)),
  ], true],
];
export const FIELDS = GROUPS.flatMap(([, fields]) => fields);

// Move dependent controls together without duplicating their inputs. Only a
// change of construction or retention changes the layout, not a numeric edit.
export function groupsFor(p) {
  const targets = new Map();
  if (extendedRing(p)) {
    targets.set('openingMode', 'group.cartridge');
    targets.set('opticalDiameter', 'group.cartridge');
  }
  if (threaded(p)) targets.set('clearance', 'group.thread');
  return GROUPS.map(([title, items, advanced]) => {
    const own = items.filter(f => !targets.has(f.key));
    const moved = FIELDS.filter(f => targets.get(f.key) === title);
    return [title, title === 'group.thread' ? [...own, ...moved] : [...moved, ...own], advanced];
  });
}
const states = new WeakMap();
// Keep the full derived dimension until the user edits its rounded display.
const derivedSizes = new WeakMap();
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
  const sameGuide = previous && ['position', 'shape', 'construction', 'retention'].every(k => previous[k] === p[k]);
  const showGuide = sameGuide ? form.querySelector('[data-measure-group="group.diameter"]').open
    : p.shape === 'cone' || visor(p) || threaded(p) || p.stop !== 'none' || (p.mode === 'insert' && plug(p));
  const groups = groupsFor(p);
  states.set(form, { parameters: p, groups }); form.replaceChildren(); form.noValidate = true;
  for (const [title, fields, advanced] of groups) {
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
    for (const f of fields) {
      const wrap = document.createElement('div'); wrap.dataset.field = f.key;
      if (f.segmented) {
        const segment = document.createElement('fieldset');
        const legend = document.createElement('legend'); legend.dataset.controlLabel = f.key;
        const row = document.createElement('div'); row.className = 'matrix-options';
        for (const [value, key] of f.options) {
          const label = document.createElement('label'), input = document.createElement('input');
          input.type = 'radio'; input.name = f.key; input.value = value; input.checked = value === p[f.key];
          const text = document.createElement('span'); text.dataset.optionKey = key; text.textContent = t(key);
          label.append(input, text); row.append(label);
        }
        segment.append(legend, row); wrap.append(segment); contents.append(wrap);
        continue;
      }
      const label = document.createElement('label'); label.htmlFor = f.key;
      const caption = document.createElement('span'); caption.dataset.controlLabel = f.key; caption.textContent = fieldPresentation(f, p).label; label.append(caption);
      let input;
      if (f.options) {
        input = document.createElement('select');
        let options = extendedRing(p) && f.key === 'openingMode'
          ? [['auto', 'option.byRing'], ['custom', 'option.byGrid']] : f.options;
        if (f.key === 'oRingCount' && !slots(p) && withORings(p)) options = options.filter(([value]) => value !== 'none');
        if (f.key === 'stop') options = options.filter(([value]) => value !== (p.mode === 'insert' ? 'shoulder' : 'flange'));
        for (const [value, key] of options) { const option = document.createElement('option'); option.value = value; option.dataset.optionKey = key; option.textContent = t(key); input.append(option); }
      } else {
        input = document.createElement('input'); input.type = f.checkbox ? 'checkbox' : 'number';
        if (!f.checkbox) {
          if (!['rotation', 'innerFit', 'outerFit', 'lensRecess'].includes(f.key)) input.min = ['slotCount', 'threadStarts'].includes(f.key) ? 1 : 0;
          input.step = f.step; input.inputMode = ['threadStarts', 'slotCount', 'ribCount'].includes(f.key) ? 'numeric' : 'decimal';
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
        if (f.key === 'threadDepth' && metricSelection(p)) writeMetricDepth(input, p.threadDepth);
        wrap.append(label, input);
      }
      if (f.hint && !Object.hasOwn(AXES, f.key)) {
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
  actions.append(reset, submit); form.append(actions); updateControls(form, p);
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
    if (f.checkbox) p[f.key] = input.checked;
    else if (f.options && f.key !== 'segments') p[f.key] = input.value;
    else if (input.value === '') p[f.key] = f.nullable && !input.validity.badInput ? null : NaN;
    else p[f.key] = Number(input.value);
  }
  return p;
}
function updateMatrix(form, p) {
  const notes = new Set();
  for (const field of ['shape', 'construction', 'retention', 'stop']) {
    if (form.querySelector('[data-field="' + field + '"]').hidden) continue;
    const choices = form.querySelectorAll('[data-field="' + field + '"] input, [data-field="' + field + '"] option');
    for (const option of choices) {
      if (field === 'construction') {
        const label = constructionLabel({ ...p, construction: option.value }, t);
        if (option.nextElementSibling.textContent !== label) option.nextElementSibling.textContent = label;
      }
      let reason = choiceConflict(p, field, option.value);
      if (reason && field === 'construction' && option.value === 'integral' && detachable(p) && withORings(p))
        reason = slots(p) ? 'hint.toIntegralClamped' : 'hint.toIntegral';
      option.disabled = !!reason && option.value !== p[field];
      option.title = option.disabled ? t(reason) : '';
      if (option.disabled && !(reason === 'error.cartridgeAxes' && needsRingStop({ ...p, stop: 'none' }) && withORings(p)))
        notes.add(field === 'stop' ? 'hint.removeRings'
          : reason === 'error.cartridgeAxes' && !detachable(p) ? 'hint.forCartridge' : reason);
    }
  }
  const help = form.querySelector('#matrix-help');
  if (threaded(p)) notes.add(p.position === 'internal' ? 'hint.maleThread' : 'hint.femaleThread');
  if (p.position === 'internal') {
    notes.delete('error.externalOnly');
    notes.add(visor(p) ? 'hint.insertCaptured' : plug(p) ? 'hint.insertPlug' : 'hint.externalOptions');
  }
  if (p.position === 'external' && p.shape === 'cone' && detachable(p) && !threaded(p)) notes.add('hint.cartCone');
  if (p.retention === 'sleeve') notes.add('hint.separateSleeve');
  help.textContent = [...notes].map(key => t(key)).join(' ');
  help.hidden = !notes.size;
}
export function updateControls(form, p) {
  form.querySelector('.metric-preset').hidden = !threaded(p) || p.shape !== 'cylinder';
  form.querySelector('#metric-pitch').value = metricSelection(p);
  const insert = p.mode === 'insert';
  const zeroLength = form.querySelector('#zero-length');
  zeroLength.hidden = !insert || p.mountLength !== 0 || p.construction !== 'integral' || threaded(p) || p.shape === 'cone' || p.stop !== 'none';
  zeroLength.textContent = t('controls.zeroLength');
  for (const f of FIELDS) {
    const wrap = form.querySelector('[data-field="' + f.key + '"]');
    wrap.hidden = !f.show(p);
    const input = form.elements[f.key];
    if (!f.segmented) input.disabled = wrap.hidden;
    if (wrap.hidden) continue;
    const text = fieldPresentation(f, p);
    wrap.querySelector('[data-control-label]').textContent = text.label;
    const help = wrap.querySelector('.field-help');
    if (!help) continue;
    const hint = wrap.querySelector('.hint');
    hint.textContent = text.hint;
    // Keep consent, interference and blocked choices explicit even in compact mode.
    help.hidden = f.key === 'interference' || f.key === 'ribHeight' || (f.key === 'oRingCount' && needsRingStop(p));
    help.setAttribute('aria-label', t('controls.help', { label: text.label }));
    hint.hidden = !help.hidden && help.getAttribute('aria-expanded') !== 'true';
    if (f.nullable) input.placeholder = t(f.key === 'lensRecess' ? 'controls.unknown' : 'controls.auto');
  }
  for (const [title, fields, advanced] of states.get(form).groups) {
    const group = form.querySelector('[data-control-group="' + title + '"]');
    group.hidden = !fields.some(f => f.show(p));
    if (group.hidden) continue;
    const label = groupLabel(title, p);
    group.querySelector('[data-group-label]').textContent = label;
    if (advanced) {
      group.querySelector('fieldset').setAttribute('aria-label', label);
      group.querySelector('.setting-values').textContent = groupSummary(title, p);
      group.querySelector('.invalid-setting').textContent = t('controls.fix');
    }
  }
  updateMatrix(form, p);
  if (p.calculation !== 'legacy') form.elements.lensRecess.min = 0;
  for (const option of form.elements.oRingCount.options) {
    option.disabled = option.value !== 'none' && needsRingStop(p);
    if (option.value === 'none') option.textContent = t(slots(p) ? 'option.clampOnly' : insert ? 'option.noInsertRing' : 'option.noRing');
    if (option.value === 'two') option.textContent = t(p.shape === 'cone' ? 'option.twoConeRings' : 'option.twoRings');
  }
  const flush = form.elements.frontFace.options[0];
  flush.textContent = t(threaded(p) && !insert ? 'option.threadFace' : p.shape === 'cone' ? 'option.frontFaceFlushCone' : 'option.frontFaceFlush');
  updateMeasurementGuides(form, p, FIELDS);
}
export function translateControls(form) {
  translatePreset(form);
  for (const option of form.querySelectorAll('[data-option-key]')) option.textContent = t(option.dataset.optionKey);
  form.querySelector('#reset-parameters').textContent = t('controls.reset'); form.querySelector('[type="submit"]').textContent = t('controls.update');
  updateControls(form, readControls(form));
}
