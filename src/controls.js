import { t } from './i18n.js';
import { DESIGNS, validateConfig } from './config.js';
import { extendedRing } from './designs.js';
import { updateMeasurementGuide } from './measurement-guide.js';
import { fieldPresentation, groupLabel } from './field-text.js';
import { supportsORings, withORings, needsRingStop } from './o-ring.js';
import { crestFit, withRibs } from './sleeve-ribs.js';
const sleeve = p => p.mode === 'sleeve', slots = p => p.mode === 'slotted';
const detachable = p => p.construction !== 'integral', visor = p => p.construction === 'visor', plug = p => p.construction === 'retainer';
const mounted = p => p.mountLength > 0;
const number = (key, label, step, hint = '', show = () => true, nullable = false) => ({ key, label, step, hint: hint || 'hint.' + key, show, nullable });
const choice = (key, label, options, hint = '', show = () => true) => ({ key, label, options, hint: key === 'design' ? '' : hint || 'hint.' + key, show });
const check = (key, label, hint, show) => ({ key, label, checkbox: true, hint, show });
const sizing = (key, label, hint, show = () => true) => choice(key, label, [['auto', 'option.automatic'], ['custom', 'option.custom']], hint, show);
export const GROUPS = [
  ['group.mode', [choice('design', 'field.design', Object.keys(DESIGNS).map(key => [key, 'design.' + key]))]],
  ['group.diameter', [
    choice('shape', 'field.shape', [['cylinder', 'option.shape.cylinder'], ['cone', 'option.shape.cone']], '', p => !detachable(p) || p.shape !== 'cylinder'),
    number('diameter', 'field.diameter', 0.1),
    number('diameterEnd', 'field.diameterEnd', 0.1, 'hint.diameterEnd', p => p.shape === 'cone'),
    choice('frontFace', 'field.frontFace', [['flush', 'option.frontFaceFlush'], ['measured', 'option.frontFaceMeasured']], 'hint.frontFace', visor),
    number('visorRimOuter', 'field.visorRimOuter', 0.1, 'hint.visorRimOuter', p => visor(p) && p.frontFace !== 'flush'),
    number('visorRimOpening', 'field.visorRimOpening', 0.1, 'hint.frontOpening', visor),
    number('mountLength', 'field.mountLength', 0.1, 'hint.engagement'),
    number('sleeveThickness', 'field.sleeveThickness', 0.1, 'hint.sleeveThickness', sleeve),
    number('clampWidth', 'field.clampWidth', 0.1, 'hint.hardwareWidth', slots),
  ]],
  ['group.hexSize', [
    number('hexSize', 'field.hexSize', 0.1), number('wall', 'field.wall', 0.05),
    number('height', 'field.height', 0.1, 'hint.height'),
  ]],
  ['group.retention', [
    choice('oRingCount', 'field.oRingCount', [['none', 'option.noRing'], ['one', 'option.oneRing'], ['two', 'option.twoRings']], '', supportsORings),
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
    check('interference', 'field.interference', 'hint.interference', p => sleeve(p) && (p.innerFit < 0 || p.outerFit < 0 || p.interference || (withRibs(p) && crestFit(p) < 0))),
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
    number('cartridgeBodyWall', 'field.cartridgeBodyWall', 0.1, 'hint.cartridgeBodyWall', detachable),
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
    choice('stop', 'field.stop', [['none', 'option.stop.none'], ['flange', 'option.stop.flange'], ['shoulder', 'option.stop.shoulder']], '', p => (!detachable(p) && mounted(p)) || p.stop !== 'none'),
    number('stopPosition', 'field.stopPosition', 0.1, 'hint.stopPosition', p => mounted(p) && p.stop !== 'none'),
    number('stopThickness', 'field.stopThickness', 0.1, '', p => mounted(p) && p.stop !== 'none'),
    sizing('shoulderSizing', 'field.shoulderSizing', 'hint.shoulderSizing', p => p.stop === 'shoulder'),
    number('stopOpening', 'field.stopOpening', 0.1, '', p => p.stop === 'shoulder' && p.shoulderSizing === 'custom'),
    number('flangeWidth', 'field.flangeWidth', 0.1, '', p => p.stop === 'flange'),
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
    number('couponLength', 'field.couponLength', 0.1, 'hint.couponLength', p => !detachable(p) && !withORings(p) && !withRibs(p)),
  ], true],
];
export const FIELDS = GROUPS.flatMap(([, fields]) => fields);
const cartridgeKeys = ['openingMode', 'cartridgeRim', 'opticalDiameter', 'gridStandOff', 'cartridgeOverlap',
  'cartridgeClearance', 'cartridgeAxialPlay', 'cartSizing', 'cartDiameter'];
const ringGroups = GROUPS.map(([title, fields, advanced]) =>
  [title, fields.filter(f => !cartridgeKeys.includes(f.key)), advanced]);
ringGroups.splice(3, 0, ['group.cartridge', cartridgeKeys.map(key => FIELDS.find(f => f.key === key)), true]);
const groupsFor = p => extendedRing(p) ? ringGroups : GROUPS;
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
    if (title === 'group.cartridge' || (title === 'group.retention' && (withORings(p) || withRibs(p)))) group.open = true;
    const heading = document.createElement(advanced ? 'summary' : 'legend'); heading.dataset.groupLabel = title; heading.textContent = groupLabel(title, p); group.append(heading);
    const contents = advanced ? document.createElement('fieldset') : group;
    if (advanced) { contents.setAttribute('aria-label', groupLabel(title, p)); group.append(contents); }
    for (const f of fields) {
      const wrap = document.createElement('div'); wrap.dataset.field = f.key;
      const label = document.createElement('label'); label.htmlFor = f.key;
      if (f.key === 'design') label.className = 'sr-only';
      const caption = document.createElement('span'); caption.dataset.controlLabel = f.key; caption.textContent = fieldPresentation(f, p).label; label.append(caption);
      let input;
      if (f.options) {
        input = document.createElement('select');
        const options = extendedRing(p) && f.key === 'openingMode'
          ? [['auto', 'option.byRing'], ['custom', 'option.byGrid']] : f.options;
        for (const [value, key] of options) { const option = document.createElement('option'); option.value = value; option.dataset.optionKey = key; option.textContent = t(key); input.append(option); }
      } else {
        input = document.createElement('input'); input.type = f.checkbox ? 'checkbox' : 'number';
        if (!f.checkbox) {
          if (!['rotation', 'innerFit', 'outerFit', 'lensRecess'].includes(f.key)) input.min = f.key === 'slotCount' ? 1 : 0;
          input.step = f.step; input.inputMode = 'decimal';
        }
      }
      input.id = input.name = f.key;
      if (extendedRing(p) && ['opticalDiameter', 'cartridgeRim'].includes(f.key)) {
        input.addEventListener('input', () => derivedSizes.delete(input));
      }
      if (f.checkbox) { input.checked = p[f.key]; label.prepend(input); wrap.append(label); }
      else { input.value = p[f.key] ?? ''; wrap.append(label, input); }
      if (f.hint) { const hint = document.createElement('p'); hint.className = 'hint'; hint.id = 'hint-' + f.key; hint.textContent = t(f.hint); input.setAttribute('aria-describedby', hint.id); wrap.append(hint); }
      contents.append(wrap);
    }
    form.append(group);
  }
  const description = document.createElement('p'); description.id = 'design-description'; description.className = 'design-description'; form.firstElementChild.append(description);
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
  return { ...p, ...DESIGNS[p.design] };
}
export function updateControls(form, p) {
  for (const f of FIELDS) { const visible = f.show(p); form.querySelector('[data-field="' + f.key + '"]').hidden = !visible; form.elements[f.key].disabled = !visible; }
  for (const [title, fields] of groupsFor(p)) form.querySelector('[data-control-group="' + title + '"]').hidden = !fields.some(f => f.show(p));
  const insert = p.mode === 'insert';
  for (const f of FIELDS) {
    const text = fieldPresentation(f, p);
    form.querySelector('[data-control-label="' + f.key + '"]').textContent = text.label;
    if (f.hint) form.querySelector('#hint-' + f.key).textContent = text.hint;
  }
  for (const heading of form.querySelectorAll('[data-group-label]')) {
    const label = groupLabel(heading.dataset.groupLabel, p); heading.textContent = label;
    const inner = heading.parentElement.querySelector('fieldset[aria-label]'); if (inner) inner.setAttribute('aria-label', label);
  }
  for (const option of form.elements.stop.options) option.disabled = detachable(p) ? option.value !== 'none' : option.value === (insert ? 'shoulder' : 'flange');
  form.elements.shape.querySelector('[value="cone"]').disabled = detachable(p);
  if (p.calculation !== 'legacy') form.elements.lensRecess.min = 0;
  for (const option of form.elements.oRingCount.options) {
    option.disabled = option.value !== 'none' && needsRingStop(p);
    if (option.value === 'none') option.textContent = t(slots(p) ? 'option.clampOnly' : insert ? 'option.noInsertRing' : 'option.noRing');
    if (option.value === 'two') option.textContent = t(p.shape === 'cone' ? 'option.twoConeRings' : 'option.twoRings');
  }
  const ringDescription = withORings(p) && !plug(p);
  form.querySelector('#design-description').textContent = t('description.' + p.design + (ringDescription ? 'Rings' : ''));
  updateMeasurementGuide(form.querySelector('#measurement-guide'), p);
}
export function translateControls(form) {
  for (const option of form.querySelectorAll('[data-option-key]')) option.textContent = t(option.dataset.optionKey);
  form.querySelector('#reset-parameters').textContent = t('controls.reset'); form.querySelector('[type="submit"]').textContent = t('controls.update');
  updateControls(form, readControls(form));
}
