import { t } from './i18n.js';
import { DESIGNS } from './config.js';
import { updateMeasurementGuide } from './measurement-guide.js';
import { fieldPresentation, groupLabel } from './field-text.js';
const sleeve = p => p.mode === 'sleeve', slots = p => p.mode === 'slotted';
const detachable = p => p.construction !== 'integral', visor = p => p.construction === 'visor', plug = p => p.construction === 'retainer';
const mounted = p => p.mountLength > 0;
const number = (key, label, min, max, step, hint = '', show = () => true, nullable = false) => ({ key, label, min, max, step, hint: hint || 'hint.' + key, show, nullable });
const choice = (key, label, options, hint = '', show = () => true) => ({ key, label, options, hint: key === 'design' ? '' : hint || 'hint.' + key, show });
const check = (key, label, hint, show) => ({ key, label, checkbox: true, hint, show });
const sizing = (key, label, hint, show = () => true) => choice(key, label, [['auto', 'option.automatic'], ['custom', 'option.custom']], hint, show);
export const GROUPS = [
  ['group.mode', [choice('design', 'field.design', Object.keys(DESIGNS).map(key => [key, 'design.' + key]))]],
  ['group.diameter', [
    choice('shape', 'field.shape', [['cylinder', 'option.shape.cylinder'], ['cone', 'option.shape.cone']], '', p => !detachable(p) || p.shape !== 'cylinder'),
    number('diameter', 'field.diameter', 5, 150, 0.1),
    number('diameterEnd', 'field.diameterEnd', 5, 150, 0.1, 'hint.diameterEnd', p => p.shape === 'cone'),
    choice('frontFace', 'field.frontFace', [['flush', 'option.frontFaceFlush'], ['measured', 'option.frontFaceMeasured']], 'hint.frontFace', visor),
    number('visorRimOuter', 'field.visorRimOuter', 2, 150, 0.1, 'hint.visorRimOuter', p => visor(p) && p.frontFace !== 'flush'),
    number('visorRimOpening', 'field.visorRimOpening', 1, 149, 0.1, 'hint.frontOpening', visor),
    number('mountLength', 'field.mountLength', 0, 60, 0.1, 'hint.engagement'),
    number('sleeveThickness', 'field.sleeveThickness', 0.4, 6, 0.1, 'hint.sleeveThickness', sleeve),
    number('clampWidth', 'field.clampWidth', 0.5, 15, 0.1, 'hint.hardwareWidth', slots),
  ]],
  ['group.hexSize', [
    number('hexSize', 'field.hexSize', 0.5, 25, 0.1), number('wall', 'field.wall', 0.2, 5, 0.05),
    number('height', 'field.height', 0.5, 50, 0.1, 'hint.height'),
  ]],
  ['group.fits', [
    number('clearance', 'field.clearance', 0, 3, 0.05, 'hint.clearance', p => !sleeve(p)),
    number('innerFit', 'field.innerFit', -2, 3, 0.05, 'hint.innerFit', sleeve),
    number('outerFit', 'field.outerFit', -2, 3, 0.05, 'hint.outerFit', sleeve),
    check('interference', 'field.interference', 'hint.interference', p => sleeve(p) && (p.innerFit < 0 || p.outerFit < 0 || p.interference)),
    number('cartridgeClearance', 'field.cartridgeClearance', 0.05, 2, 0.05, 'hint.cartridgeClearance', detachable),
    number('cartridgeAxialPlay', 'field.cartridgeAxialPlay', 0.05, 2, 0.05, 'hint.cartridgeAxialPlay', detachable),
    number('retainerInterference', 'field.retainerInterference', 0.02, 0.5, 0.01, 'hint.retainerInterference', plug),
  ], true],
  ['group.frame', [
    number('rim', 'field.rim', 0.3, 10, 0.1, '', p => !detachable(p)),
    number('cartridgeRim', 'field.minimumFrame', 0.6, 8, 0.1, 'hint.minimumFrame', detachable),
    number('skirt', 'field.skirt', 0.4, 8, 0.1, 'hint.skirt', mounted),
    number('frameDepth', 'field.frameDepth', 0, 10, 0.1, 'hint.frameDepth', p => !plug(p)),
    number('cartridgeOverlap', 'field.cartridgeOverlap', 0.2, 3, 0.1, 'hint.cartridgeOverlap', detachable),
    number('cartridgeBodyWall', 'field.cartridgeBodyWall', 0.6, 5, 0.1, 'hint.cartridgeBodyWall', detachable),
  ], true],
  ['group.reference', [
    sizing('openingMode', 'field.openingMode', 'hint.openingMode'),
    number('opticalDiameter', 'field.opticalDiameter', 0.2, 145, 0.1, '', p => p.openingMode === 'custom'),
    number('lensRecess', 'field.lensRecess', 0, 200, 0.1, 'hint.lensOptional', () => true, true),
    choice('cartSizing', 'field.cartSizing', [['auto', 'option.automatic'], ['fixed', 'option.fixedDiameter']], 'hint.cartSizing', detachable),
    number('cartDiameter', 'field.cartDiameter', 3, 190, 0.1, '', p => detachable(p) && p.cartSizing === 'fixed'),
    number('gridStandOff', 'field.gridStandOff', 0, 30, 0.1, 'hint.gridStandOff', detachable),
  ], true],
  ['group.mountLength', [
    sizing('chamferMode', 'field.chamferMode', 'hint.autoChamfer', mounted),
    number('chamfer', 'field.chamfer', 0, 3, 0.05, 'hint.chamfer', p => mounted(p) && p.chamferMode === 'custom'),
    choice('stop', 'field.stop', [['none', 'option.stop.none'], ['flange', 'option.stop.flange'], ['shoulder', 'option.stop.shoulder']], '', p => (!detachable(p) && mounted(p)) || p.stop !== 'none'),
    number('stopPosition', 'field.stopPosition', 0.4, 60, 0.1, 'hint.stopPosition', p => mounted(p) && p.stop !== 'none'),
    number('stopThickness', 'field.stopThickness', 0.4, 5, 0.1, '', p => mounted(p) && p.stop !== 'none'),
    sizing('shoulderSizing', 'field.shoulderSizing', 'hint.shoulderSizing', p => p.stop === 'shoulder'),
    number('stopOpening', 'field.stopOpening', 1, 145, 0.1, '', p => p.stop === 'shoulder' && p.shoulderSizing === 'custom'),
    number('flangeWidth', 'field.flangeWidth', 0.4, 8, 0.1, '', p => p.stop === 'flange'),
    number('sleeveFrontGap', 'field.sleeveFrontGap', 0.3, 59, 0.1, 'hint.sleeveFrontGap', sleeve),
    check('sleeveLip', 'field.sleeveLip', 'hint.sleeveLip', sleeve),
    number('lipWidth', 'field.lipWidth', 0.3, 5, 0.1, '', p => sleeve(p) && p.sleeveLip),
    number('lipThickness', 'field.lipThickness', 0.4, 4, 0.1, '', p => sleeve(p) && p.sleeveLip),
    number('slotCount', 'field.slotCount', 2, 16, 1, '', slots),
    number('slotWidth', 'field.slotWidth', 0.4, 5, 0.1, 'hint.slotWidth', slots),
    number('bridge', 'field.bridge', 1, 10, 0.1, 'hint.bridge', slots),
    sizing('slotSizing', 'field.slotSizing', 'hint.slotSizing', slots),
    number('slotLength', 'field.slotLength', 0.4, 55, 0.1, 'hint.slotLength', p => slots(p) && p.slotSizing === 'custom'),
    sizing('clampSizing', 'field.clampSizing', 'hint.clampSizing', slots),
    number('clampPosition', 'field.clampPosition', 0, 60, 0.1, '', p => slots(p) && p.clampSizing === 'custom'),
    number('clampRecess', 'field.clampRecess', 0, 7.6, 0.1, 'hint.clampRecess', slots),
    number('cartridgeSeat', 'field.cartridgeSeat', 0.4, 5, 0.1, 'hint.cartridgeSeat', plug),
    number('retainerThickness', 'field.retainerThickness', 0.4, 4, 0.1, 'hint.retainerThickness', plug),
    number('retainerLength', 'field.retainerLength', 1, 10, 0.1, 'hint.retainerLength', plug),
    number('retainerChamfer', 'field.retainerChamfer', 0.05, 2, 0.05, 'hint.retainerChamfer', plug),
  ], true],
  ['group.perimeterPolicy', [
    choice('perimeterPolicy', 'field.perimeterPolicy', [['clip', 'option.perimeterPolicy.clip'], ['close', 'option.perimeterPolicy.close']]),
    number('residualWidth', 'field.residualWidth', 0.1, 5, 0.1, 'hint.residualWidth', p => p.perimeterPolicy === 'close'),
    choice('segments', 'field.segments', [[96, 'option.segments.96'], [192, 'option.segments.192'], [384, 'option.segments.384']]),
    number('rotation', 'field.rotation', -180, 180, 1),
    number('couponLength', 'field.couponLength', 1, 15, 0.1, 'hint.couponLength', p => !detachable(p)),
  ], true],
];
export const FIELDS = GROUPS.flatMap(([, fields]) => fields);
const states = new WeakMap();
export function renderControls(form, p) {
  states.set(form, p); form.replaceChildren(); form.noValidate = true;
  for (const [title, fields, advanced] of GROUPS) {
    const group = document.createElement(advanced ? 'details' : 'fieldset'); group.dataset.controlGroup = title;
    if (advanced) group.className = 'advanced-options';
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
        for (const [value, key] of f.options) { const option = document.createElement('option'); option.value = value; option.dataset.optionKey = key; option.textContent = t(key); input.append(option); }
      } else {
        input = document.createElement('input'); input.type = f.checkbox ? 'checkbox' : 'number';
        if (!f.checkbox) { input.min = f.min; input.max = f.max; input.step = f.step; input.inputMode = 'decimal'; }
      }
      input.id = input.name = f.key;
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
    p[f.key] = f.checkbox ? input.checked : f.options && f.key !== 'segments' ? input.value : input.value === '' ? (f.nullable ? null : NaN) : Number(input.value);
  }
  return { ...p, ...DESIGNS[p.design] };
}
export function updateControls(form, p) {
  for (const f of FIELDS) { const visible = f.show(p); form.querySelector('[data-field="' + f.key + '"]').hidden = !visible; form.elements[f.key].disabled = !visible; }
  for (const [title, fields] of GROUPS) form.querySelector('[data-control-group="' + title + '"]').hidden = !fields.some(f => f.show(p));
  const insert = p.mode === 'insert', cone = p.shape === 'cone';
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
  form.elements.frameDepth.min = visor(p) ? 0.4 : 0;
  form.elements.mountLength.min = insert ? (cone ? 1 : 0) : 3;
  form.elements.lensRecess.min = p.calculation === 'legacy' ? -60 : 0;
  form.querySelector('#design-description').textContent = t('description.' + p.design);
  updateMeasurementGuide(form.querySelector('#measurement-guide'), p);
}
export function translateControls(form) {
  for (const option of form.querySelectorAll('[data-option-key]')) option.textContent = t(option.dataset.optionKey);
  form.querySelector('#reset-parameters').textContent = t('controls.reset'); form.querySelector('[type="submit"]').textContent = t('controls.update');
  updateControls(form, readControls(form));
}
