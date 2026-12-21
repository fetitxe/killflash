import { t } from './i18n.js';
import { validateConfig } from './config.js';
import { threaded } from './thread.js';
import { AXES, conflict } from './matrix.js';
import { extendedRing } from './designs.js';
import { updateMeasurementGuide } from './measurement-guide.js';
import { fieldPresentation, groupLabel } from './field-text.js';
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
    axis('position', true), axis('shape', true), axis('construction', true), axis('retention'),
    axis('stop', false, p => (!detachable(p) && mounted(p)) || p.stop !== 'none'),
  ]],
  ['group.diameter', [
    number('diameter', 'field.diameter', 0.1),
    number('diameterEnd', 'field.diameterEnd', 0.1, 'hint.diameterEnd', p => p.shape === 'cone'),
    choice('frontFace', 'field.frontFace', [['flush', 'option.frontFaceFlush'], ['measured', 'option.frontFaceMeasured']], 'hint.frontFace', visor),
    number('visorRimOuter', 'field.visorRimOuter', 0.1, 'hint.visorRimOuter', p => visor(p) && p.frontFace !== 'flush'),
    number('visorRimOpening', 'field.visorRimOpening', 0.1, 'hint.frontOpening', visor),
    number('mountLength', 'field.mountLength', 0.1, 'hint.engagement'),
    number('sleeveThickness', 'field.sleeveThickness', 0.1, 'hint.sleeveThickness', sleeve),
    number('clampWidth', 'field.clampWidth', 0.1, 'hint.hardwareWidth', slots),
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
  ]],
  ['group.hexSize', [
    number('hexSize', 'field.hexSize', 0.1), number('wall', 'field.wall', 0.05),
    number('height', 'field.height', 0.1, 'hint.height'),
  ]],
  ['group.retention', [
    choice('oRingCount', 'field.oRingCount', [['none', 'option.noRing'], ['one', 'option.oneRing'], ['two', 'option.twoRings']], '', p => slots(p) || withORings(p)),
    number('oRingID', 'field.oRingID', 0.1, '', withORings, true),
    number('oRingSecondID', 'field.oRingSecondID', 0.1, '', p => withORings(p) && p.shape === 'cone' && p.oRingCount === 'two', true),
    number('oRingSection', 'field.oRingSection', 0.1, '', withORings),
    number('oRingSqueeze', 'field.oRingSqueeze', 1, '', withORings),
    number('oRingPosition', 'field.oRingPosition', 0.1, '', withORings, true),
    number('oRingSecondPosition', 'field.oRingSecondPosition', 0.1, '', p => withORings(p) && p.oRingCount === 'two', true),
    number('innerFit', 'field.innerFit', 0.05, 'hint.innerFit', sleeve),
    number('outerFit', 'field.outerFit', 0.05, 'hint.outerFit', sleeve),
    number('ribCount', 'field.ribCount', 1, '', sleeve),
    number('ribHeight', 'field.ribHeight', 0.05, '', withRibs),
    number('ribWidth', 'field.ribWidth', 0.1, '', withRibs),
    check('interference', 'field.interference', 'hint.interference', p => sleeve(p) && (p.innerFit < 0 || p.outerFit < 0 || p.interference ||
      (detachable(p) && p.shape === 'cone' && p.diameterEnd > p.diameter) || (withRibs(p) && crestFit(p) < 0))),
  ], true],
  ['group.fits', [
    number('clearance', 'field.clearance', 0.05, 'hint.clearance', p => !sleeve(p)),
    number('cartridgeClearance', 'field.cartridgeClearance', 0.05, 'hint.cartridgeClearance', detachable),
    number('cartridgeAxialPlay', 'field.cartridgeAxialPlay', 0.05, 'hint.cartridgeAxialPlay', detachable),
    number('retainerInterference', 'field.retainerInterference', 0.01, 'hint.retainerInterference', plug),
  ], true],
  ['group.frame', [
    number('rim', 'field.rim', 0.1, '', p => !detachable(p)),
    number('cartridgeRim', 'field.minimumFrame', 0.1, 'hint.minimumFrame', p => detachable(p) && (!extendedRing(p) || p.openingMode === 'auto')),
    number('skirt', 'field.skirt', 0.1, 'hint.skirt', mounted),
    number('frameDepth', 'field.frameDepth', 0.1, 'hint.frameDepth', p => !plug(p)),
    number('cartridgeOverlap', 'field.cartridgeOverlap', 0.1, 'hint.cartridgeOverlap', detachable),
    number('cartridgeBodyWall', 'field.cartridgeBodyWall', 0.1, 'hint.cartridgeBodyWall', p => detachable(p) && !(visor(p) && p.mode === 'insert')),
  ], true],
  ['group.reference', [
    sizing('openingMode', 'field.openingMode', 'hint.openingMode'),
    number('opticalDiameter', 'field.opticalDiameter', 0.1, '', p => p.openingMode === 'custom'),
    number('lensRecess', 'field.lensRecess', 0.1, 'hint.lensOptional', () => true, true),
    choice('cartSizing', 'field.cartSizing', [['auto', 'option.automatic'], ['fixed', 'option.fixedDiameter']], 'hint.cartSizing', detachable),
    number('cartDiameter', 'field.cartDiameter', 0.1, '', p => detachable(p) && p.cartSizing === 'fixed'),
    number('gridStandOff', 'field.gridStandOff', 0.01, 'hint.gridStandOff', detachable),
  ], true],
  ['group.mountLength', [
    sizing('chamferMode', 'field.chamferMode', 'hint.autoChamfer', mounted),
    number('chamfer', 'field.chamfer', 0.05, 'hint.chamfer', p => mounted(p) && p.chamferMode === 'custom'),
    number('stopPosition', 'field.stopPosition', 0.1, 'hint.stopPosition', p => mounted(p) && p.stop !== 'none'),
    number('stopThickness', 'field.stopThickness', 0.1, '', p => mounted(p) && p.stop !== 'none'),
    sizing('shoulderSizing', 'field.shoulderSizing', 'hint.shoulderSizing', p => p.stop === 'shoulder'),
    number('stopOpening', 'field.stopOpening', 0.1, '', p => p.stop === 'shoulder' && p.shoulderSizing === 'custom'),
    number('flangeWidth', 'field.flangeWidth', 0.1, '', p => p.stop === 'flange' || (p.mode === 'insert' && plug(p))),
    number('sleeveFrontGap', 'field.sleeveFrontGap', 0.1, 'hint.sleeveFrontGap', sleeve),
    check('sleeveLip', 'field.sleeveLip', 'hint.sleeveLip', sleeve),
    number('lipWidth', 'field.lipWidth', 0.1, '', p => sleeve(p) && p.sleeveLip),
    number('lipThickness', 'field.lipThickness', 0.1, '', p => sleeve(p) && p.sleeveLip),
    number('slotCount', 'field.slotCount', 1, '', slots),
    number('slotWidth', 'field.slotWidth', 0.1, 'hint.slotWidth', slots),
    number('bridge', 'field.bridge', 0.1, 'hint.bridge', slots),
    sizing('slotSizing', 'field.slotSizing', 'hint.slotSizing', slots),
    number('slotLength', 'field.slotLength', 0.1, 'hint.slotLength', p => slots(p) && p.slotSizing === 'custom'),
    sizing('clampSizing', 'field.clampSizing', 'hint.clampSizing', slots),
    number('clampPosition', 'field.clampPosition', 0.1, '', p => slots(p) && p.clampSizing === 'custom'),
    number('clampRecess', 'field.clampRecess', 0.1, 'hint.clampRecess', slots),
  ], true],
  ['group.plugMount', [
    number('cartridgeSeat', 'field.cartridgeSeat', 0.1, 'hint.cartridgeSeat', plug),
    number('retainerThickness', 'field.retainerThickness', 0.1, 'hint.retainerThickness', plug),
    number('retainerLength', 'field.retainerLength', 0.1, 'hint.retainerLength', plug),
    number('retainerChamfer', 'field.retainerChamfer', 0.05, 'hint.retainerChamfer', plug),
  ], true],
  ['group.perimeterPolicy', [
    choice('perimeterPolicy', 'field.perimeterPolicy', [['clip', 'option.perimeterPolicy.clip'], ['close', 'option.perimeterPolicy.close']]),
    number('residualWidth', 'field.residualWidth', 0.1, 'hint.residualWidth', p => p.perimeterPolicy === 'close'),
    choice('segments', 'field.segments', [[96, 'option.segments.96'], [192, 'option.segments.192'], [384, 'option.segments.384']]),
    number('rotation', 'field.rotation', 1),
    number('couponLength', 'field.couponLength', 0.1, 'hint.couponLength', p => !detachable(p) && !withORings(p) && !withRibs(p) && !threaded(p)),
  ], true],
];
export const FIELDS = GROUPS.flatMap(([, fields]) => fields);
const cartridgeKeys = ['openingMode', 'cartridgeRim', 'opticalDiameter', 'gridStandOff', 'cartridgeOverlap',
  'cartridgeClearance', 'cartridgeAxialPlay', 'cartSizing', 'cartDiameter'];
const ringGroups = GROUPS.map(([title, fields, advanced]) =>
  [title, fields.filter(f => !cartridgeKeys.includes(f.key)), advanced]);
ringGroups.splice(4, 0, ['group.cartridge', cartridgeKeys.map(key => FIELDS.find(f => f.key === key)), true]);
function groupsFor(p) {
  const groups = extendedRing(p) ? ringGroups : GROUPS;
  if (!threaded(p)) return groups;
  const clearance = FIELDS.find(f => f.key === 'clearance');
  return groups.map(([title, fields, advanced]) => [title,
    title === 'group.thread' ? [...fields, clearance] : fields.filter(f => f !== clearance), advanced]);
}
const states = new WeakMap();
// Keep the full derived dimension until the user edits its rounded display.
const derivedSizes = new WeakMap();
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
  states.set(form, p); form.replaceChildren(); form.noValidate = true;
  for (const [title, fields, advanced] of groupsFor(p)) {
    const group = document.createElement(advanced ? 'details' : 'fieldset'); group.dataset.controlGroup = title;
    if (advanced) group.className = 'advanced-options';
    if (title === 'group.cartridge' || (title === 'group.retention' && (withORings(p) || sleeve(p)))) group.open = true;
    const heading = document.createElement(advanced ? 'summary' : 'legend'); heading.dataset.groupLabel = title; heading.textContent = groupLabel(title, p); group.append(heading);
    const contents = advanced ? document.createElement('fieldset') : group;
    if (advanced) { contents.setAttribute('aria-label', groupLabel(title, p)); group.append(contents); }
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
          input.step = f.step; input.inputMode = 'decimal';
        }
      }
      input.id = input.name = f.key;
      if (extendedRing(p) && ['opticalDiameter', 'cartridgeRim'].includes(f.key)) {
        input.addEventListener('input', () => derivedSizes.delete(input));
      }
      if (f.checkbox) { input.checked = p[f.key]; label.prepend(input); wrap.append(label); }
      else { input.value = p[f.key] ?? ''; wrap.append(label, input); }
      if (f.hint && !Object.hasOwn(AXES, f.key)) { const hint = document.createElement('p'); hint.className = 'hint'; hint.id = 'hint-' + f.key; hint.textContent = t(f.hint); input.setAttribute('aria-describedby', hint.id); wrap.append(hint); }
      contents.append(wrap);
    }
    form.append(group);
  }
  const description = document.createElement('p'); description.id = 'matrix-help'; description.className = 'matrix-help';
  form.firstElementChild.append(description);
  for (const input of form.firstElementChild.querySelectorAll('input,select')) input.setAttribute('aria-describedby', description.id);
  const guide = document.createElement('figure'); guide.id = 'measurement-guide'; guide.className = 'measurement-guide';
  const measurements = form.querySelector('[data-control-group="group.diameter"]');
  measurements.insertBefore(guide, measurements.firstElementChild.nextSibling);
  const actions = document.createElement('div'); actions.className = 'form-actions';
  const reset = document.createElement('button'); reset.type = 'button'; reset.id = 'reset-parameters'; reset.className = 'secondary'; reset.textContent = t('controls.reset');
  const submit = document.createElement('button'); submit.type = 'submit'; submit.className = 'primary'; submit.textContent = t('controls.update');
  actions.append(reset, submit); form.append(actions); updateControls(form, p);
}
export function readControls(form) {
  const p = { ...states.get(form) };
  for (const f of FIELDS) {
    const input = form.elements[f.key];
    if (derivedSizes.has(input)) { p[f.key] = derivedSizes.get(input); continue; }
    p[f.key] = f.checkbox ? input.checked : f.options && f.key !== 'segments' ? input.value : input.value === '' ? (f.nullable ? null : NaN) : Number(input.value);
  }
  return p;
}
function updateMatrix(form, p) {
  const notes = new Set();
  for (const field of ['shape', 'construction', 'retention', 'stop']) {
    if (form.querySelector('[data-field="' + field + '"]').hidden) continue;
    const choices = form.querySelectorAll('[data-field="' + field + '"] input, [data-field="' + field + '"] option');
    for (const option of choices) {
      const candidate = { ...p, [field]: option.value };
      if (field === 'construction' && !detachable(p)) candidate.calculation = 'extendedRing';
      if (field === 'retention' && candidate.retention === 'slotted' && !slots(p)) candidate.oRingCount = 'none';
      let reason = conflict(candidate);
      if (reason && field === 'construction' && option.value === 'integral' && detachable(p) && withORings(p))
        reason = slots(p) ? 'hint.toIntegralClamped' : 'hint.toIntegral';
      option.disabled = !!reason && option.value !== p[field];
      option.title = option.disabled ? t(reason) : '';
      if (option.disabled && !(reason === 'error.cartridgeAxes' && needsRingStop({ ...p, stop: 'none' }) && withORings(p)))
        notes.add(field === 'stop' ? 'hint.removeRings' : reason);
    }
  }
  const help = form.querySelector('#matrix-help');
  if (threaded(p)) notes.add(p.position === 'internal' ? 'hint.maleThread' : 'hint.femaleThread');
  if (p.position === 'internal') {
    notes.delete('error.externalOnly');
    notes.add(visor(p) ? 'hint.insertCaptured' : plug(p) ? 'hint.insertPlug' : 'hint.externalOptions');
  }
  if (p.position === 'external' && p.shape === 'cone' && detachable(p) && !threaded(p)) notes.add('hint.cartCone');
  if (p.retention === 'sleeve') notes.add(visor(p) ? 'hint.extraSleeveVisor' : plug(p) ? 'hint.extraSleevePlug' : 'hint.separateSleeve');
  help.textContent = [...notes].map(key => t(key)).join(' ');
  help.hidden = !notes.size;
}
export function updateControls(form, p) {
  for (const f of FIELDS) { const visible = f.show(p); form.querySelector('[data-field="' + f.key + '"]').hidden = !visible; if (!f.segmented) form.elements[f.key].disabled = !visible; }
  for (const [title, fields] of groupsFor(p)) form.querySelector('[data-control-group="' + title + '"]').hidden = !fields.some(f => f.show(p));
  const insert = p.mode === 'insert';
  for (const f of FIELDS) {
    const text = fieldPresentation(f, p);
    form.querySelector('[data-control-label="' + f.key + '"]').textContent = text.label;
    if (f.hint && !Object.hasOwn(AXES, f.key)) form.querySelector('#hint-' + f.key).textContent = text.hint;
  }
  for (const heading of form.querySelectorAll('[data-group-label]')) {
    const label = groupLabel(heading.dataset.groupLabel, p); heading.textContent = label;
    const inner = heading.parentElement.querySelector('fieldset[aria-label]'); if (inner) inner.setAttribute('aria-label', label);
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
  updateMeasurementGuide(form.querySelector('#measurement-guide'), p);
}
export function translateControls(form) {
  for (const option of form.querySelectorAll('[data-option-key]')) option.textContent = t(option.dataset.optionKey);
  form.querySelector('#reset-parameters').textContent = t('controls.reset'); form.querySelector('[type="submit"]').textContent = t('controls.update');
  updateControls(form, readControls(form));
}
