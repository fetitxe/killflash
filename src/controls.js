import { t } from './i18n.js';
import { V2_DEFAULTS, MODES } from './config.js';
const external = p => p.mode !== 'insert', sleeve = p => p.mode === 'sleeve', slots = p => p.mode === 'slotted';
const mounted = p => p.mountLength > 0;
const number = (key, label, min, max, step, hint = '', show = () => true) => ({ key, label, min, max, step, hint, show });
const choice = (key, label, options, hint = '', show = () => true) => ({ key, label, options, hint, show });
const check = (key, label, hint, show) => ({ key, label, checkbox: true, hint, show });
export const GROUPS = [
  ['group.mode', [choice('mode', 'field.mode', Object.entries(MODES)), choice('shape', 'field.shape', [['cylinder', 'option.shape.cylinder'], ['cone', 'option.shape.cone']])]],
  ['group.diameter', [
    number('diameter', 'field.diameter', 5, 150, 0.1),
    number('diameterEnd', 'field.diameterEnd', 5, 150, 0.1, 'hint.diameterEnd', p => p.shape === 'cone'),
    number('clearance', 'field.clearance', 0, 3, 0.05, 'hint.clearance', p => !sleeve(p)),
    check('lensKnown', 'field.lensKnown', 'hint.lensKnown', () => true),
    number('lensDistance', 'field.lensDistance', 0.2, 200, 0.1, 'hint.lensDistance', p => p.lensKnown),
  ]],
  ['group.hexSize', [
    number('hexSize', 'field.hexSize', 0.5, 25, 0.1),
    number('wall', 'field.wall', 0.2, 5, 0.05),
    number('height', 'field.height', 0.5, 50, 0.1, 'hint.height'),
    number('rim', 'field.rim', 0.3, 10, 0.1),
    number('frameDepth', 'field.frameDepth', 0, 10, 0.1, 'hint.frameDepth'),
    number('opticalDiameter', 'field.opticalDiameter', 0, 145, 0.1, 'hint.opticalDiameter'),
    number('rotation', 'field.rotation', -180, 180, 1),
  ]],
  ['group.mountLength', [
    number('mountLength', 'field.mountLength', 0, 60, 0.1, 'hint.mountLength'),
    number('skirt', 'field.skirt', 0.4, 8, 0.1, 'hint.skirt', mounted),
    number('chamfer', 'field.chamfer', 0, 3, 0.05, 'hint.chamfer', mounted),
    choice('stop', 'field.stop', [['none', 'option.stop.none'], ['flange', 'option.stop.flange'], ['shoulder', 'option.stop.shoulder']], '', p => mounted(p) || p.stop !== 'none'),
    number('stopPosition', 'field.stopPosition', 0.4, 60, 0.1, 'hint.stopPosition', p => mounted(p) && p.stop !== 'none'),
    number('stopThickness', 'field.stopThickness', 0.4, 5, 0.1, '', p => mounted(p) && p.stop !== 'none'),
    number('stopOpening', 'field.stopOpening', 1, 145, 0.1, '', p => p.stop === 'shoulder'),
    number('flangeWidth', 'field.flangeWidth', 0.4, 8, 0.1, '', p => p.stop === 'flange'),
    number('sleeveThickness', 'field.sleeveThickness', 0.4, 6, 0.1, 'hint.sleeveThickness', sleeve),
    number('innerFit', 'field.innerFit', -2, 3, 0.05, 'hint.innerFit', sleeve),
    number('outerFit', 'field.outerFit', -2, 3, 0.05, 'hint.outerFit', sleeve),
    check('interference', 'field.interference', 'hint.interference', sleeve),
    number('sleeveFrontGap', 'field.sleeveFrontGap', 0.3, 59, 0.1, 'hint.sleeveFrontGap', sleeve),
    check('sleeveLip', 'field.sleeveLip', 'hint.sleeveLip', sleeve),
    number('lipWidth', 'field.lipWidth', 0.3, 5, 0.1, '', p => sleeve(p) && p.sleeveLip),
    number('lipThickness', 'field.lipThickness', 0.4, 4, 0.1, '', p => sleeve(p) && p.sleeveLip),
    number('slotCount', 'field.slotCount', 2, 16, 1, '', slots),
    number('slotWidth', 'field.slotWidth', 0.4, 5, 0.1, 'hint.slotWidth', slots),
    number('slotLength', 'field.slotLength', 0.4, 55, 0.1, 'hint.slotLength', slots),
    number('bridge', 'field.bridge', 1, 10, 0.1, 'hint.bridge', slots),
    number('clampPosition', 'field.clampPosition', 0, 60, 0.1, '', slots),
    number('clampWidth', 'field.clampWidth', 0.5, 15, 0.1, '', slots),
    number('clampRecess', 'field.clampRecess', 0, 7.6, 0.1, 'hint.clampRecess', slots),
  ]],
  ['group.perimeterPolicy', [
    choice('perimeterPolicy', 'field.perimeterPolicy', [['clip', 'option.perimeterPolicy.clip'], ['close', 'option.perimeterPolicy.close']]),
    number('residualWidth', 'field.residualWidth', 0.1, 5, 0.1, 'hint.residualWidth', p => p.perimeterPolicy === 'close'),
    choice('segments', 'field.segments', [[96, 'option.segments.96'], [192, 'option.segments.192'], [384, 'option.segments.384']]),
    number('couponLength', 'field.couponLength', 1, 15, 0.1, 'hint.couponLength'),
  ]],
];
export const FIELDS = GROUPS.flatMap(([, fields]) => fields);
export function renderControls(form, p) {
  form.replaceChildren();
  for (const [title, fields] of GROUPS) {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend'); legend.textContent = t(title); group.append(legend);
    for (const f of fields) {
      const wrap = document.createElement('div'); wrap.dataset.field = f.key;
      const label = document.createElement('label'); label.htmlFor = f.key; const caption = document.createElement('span'); caption.dataset.controlLabel = f.key; caption.textContent = t(f.label); label.append(caption);
      let input;
      if (f.options) {
        input = document.createElement('select');
        for (const [value, text] of f.options) { const option = document.createElement('option'); option.value = value; option.dataset.optionKey = text; option.textContent = t(text); input.append(option); }
      } else {
        input = document.createElement('input'); input.type = f.checkbox ? 'checkbox' : 'number';
        if (!f.checkbox) { input.min = f.min; input.max = f.max; input.step = f.step; }
      }
      input.id = f.key; input.name = f.key;
      if (f.checkbox) { input.checked = p[f.key]; label.prepend(input); wrap.append(label); }
      else { input.value = p[f.key]; wrap.append(label, input); }
      if (f.hint) { const hint = document.createElement('p'); hint.className = 'hint'; hint.id = `hint-${f.key}`; hint.textContent = t(f.hint); input.setAttribute('aria-describedby', hint.id); wrap.append(hint); }
      group.append(wrap);
    }
    form.append(group);
  }
  const formula = document.createElement('p'); formula.id = 'formula'; formula.className = 'formula'; form.firstElementChild.append(formula);
  const actions = document.createElement('div'); actions.className = 'form-actions';
  const reset = document.createElement('button'); reset.type = 'button'; reset.id = 'reset-parameters'; reset.className = 'secondary'; reset.textContent = t('controls.reset');
  const submit = document.createElement('button'); submit.type = 'submit'; submit.className = 'primary'; submit.textContent = t('controls.update');
  actions.append(reset, submit); form.append(actions); updateControls(form, p);
}
export function readControls(form) {
  const p = { ...V2_DEFAULTS };
  for (const f of FIELDS) {
    const input = form.elements[f.key];
    p[f.key] = f.checkbox ? input.checked : f.options && f.key !== 'segments' ? input.value : input.value === '' ? NaN : Number(input.value);
  }
  return p;
}
export function updateControls(form, p) {
  for (const f of FIELDS) { const visible = f.show(p); const wrapper = form.querySelector(`[data-field="${f.key}"]`); wrapper.hidden = !visible; form.elements[f.key].disabled = !visible; }
  const insert = !external(p), cone = p.shape === 'cone';
  form.querySelector('[data-control-label="diameter"]').textContent = t(insert ? 'controls.diameterInsert' : 'controls.diameterOuter') + (cone ? t('controls.entrance', { z: insert ? '0' : '−L' }) : '');
  form.querySelector('[data-control-label="diameterEnd"]').textContent = t(insert ? 'controls.endInsert' : 'controls.endOuter');
  for (const option of form.elements.stop.options) option.disabled = option.value === (insert ? 'shoulder' : 'flange');
  form.querySelector('#formula').textContent = [t(insert ? 'formula.insert' : sleeve(p) ? 'formula.sleeve' : 'formula.outer'), ...(cone ? [t('formula.cone')] : []), t('formula.bank')].join(' ');
}
export function translateControls(form) {
  for (let i = 0; i < GROUPS.length; i++) form.querySelectorAll('legend')[i].textContent = t(GROUPS[i][0]);
  for (const f of FIELDS) {
    form.querySelector(`[data-control-label="${f.key}"]`).textContent = t(f.label);
    if (f.hint) form.querySelector(`#hint-${f.key}`).textContent = t(f.hint);
  }
  for (const option of form.querySelectorAll('[data-option-key]')) option.textContent = t(option.dataset.optionKey);
  form.querySelector('#reset-parameters').textContent = t('controls.reset');
  form.querySelector('[type="submit"]').textContent = t('controls.update');
  updateControls(form, readControls(form));
}
