import { V2_DEFAULTS, MODES } from './config.js';
const external = p => p.mode !== 'insert', sleeve = p => p.mode === 'sleeve', slots = p => p.mode === 'slotted';
const mounted = p => p.mountLength > 0;
const number = (key, label, min, max, step, hint = '', show = () => true) => ({ key, label, min, max, step, hint, show });
const choice = (key, label, options, hint = '', show = () => true) => ({ key, label, options, hint, show });
const check = (key, label, hint, show) => ({ key, label, checkbox: true, hint, show });
export const GROUPS = [
  ['Tipo de montaje', [choice('mode', 'Configuración de acople', Object.entries(MODES)), choice('shape', 'Forma de la superficie', [['cylinder', 'Cilíndrica'], ['cone', 'Cónica']])]],
  ['Medidas de la superficie del visor', [
    number('diameter', 'Diámetro medido · entrada', 5, 150, 0.1),
    number('diameterEnd', 'Diámetro medido · fondo', 5, 150, 0.1, 'La misma holgura diametral se aplica en ambos extremos.', p => p.shape === 'cone'),
    number('clearance', 'Holgura diametral', 0, 3, 0.05, 'No se aplican compensaciones de impresión ocultas.', p => !sleeve(p)),
    check('lensKnown', 'Tengo una referencia axial de la lente', 'El diámetro del visor no determina la posición de la lente.', () => true),
    number('lensDistance', 'Separación axial lente–rejilla', 0.2, 200, 0.1, 'Desde el plano trasero de rejilla Z=0 hasta la lente, situada en Z negativo. Solo referencia dimensional.', p => p.lensKnown),
  ]],
  ['Rejilla y paso libre', [
    number('hexSize', 'Abertura entre caras del hexágono', 0.5, 25, 0.1),
    number('wall', 'Espesor normal entre celdas', 0.2, 5, 0.05),
    number('height', 'Profundidad de la rejilla', 0.5, 50, 0.1, 'Celdas desde Z=0 hasta Z=H. Independiente del acople.'),
    number('rim', 'Espesor radial mínimo del marco', 0.3, 10, 0.1),
    number('frameDepth', 'Espesor axial adicional del marco frontal', 0, 10, 0.1, 'Aro sin celdas desde Z=H hasta H+F; 0 conserva la rejilla original.'),
    number('opticalDiameter', 'Abertura óptica libre prevista', 0, 145, 0.1, '0 = máximo derivado del marco y la falda. Paso entre caras, antes de contar la obstrucción de la rejilla. No garantiza ausencia de viñeteo.'),
    number('rotation', 'Rotación de la rejilla (°)', -180, 180, 1),
  ]],
  ['Acople y retención', [
    number('mountLength', 'Longitud útil de acople vacío', 0, 60, 0.1, 'Tramo desde Z=−L hasta 0, sin rejilla. En el inserto, 0 conserva la pieza original.'),
    number('skirt', 'Espesor radial de falda', 0.4, 8, 0.1, 'El exterior del acople se deriva de este espesor; no se fija de forma independiente.', mounted),
    number('chamfer', 'Chaflán de entrada: axial = radial', 0, 3, 0.05, 'Extremo libre: exterior del inserto o interior de falda y casquillo. Con pestaña, la entrada del casquillo se desplaza al extremo de esa pestaña. Fuera del alivio se conserva el ajuste nominal.', mounted),
    choice('stop', 'Apoyo axial', [['none', 'Sin tope'], ['flange', 'Reborde exterior · inserto'], ['shoulder', 'Hombro interior · exterior']], '', p => mounted(p) || p.stop !== 'none'),
    number('stopPosition', 'Apoyo: distancia desde Z=0 hacia atrás', 0.4, 60, 0.1, 'Ocupa Z=−posición hasta −posición+espesor. Su cara trasera es el plano de apoyo.', p => mounted(p) && p.stop !== 'none'),
    number('stopThickness', 'Espesor axial del apoyo', 0.4, 5, 0.1, '', p => mounted(p) && p.stop !== 'none'),
    number('stopOpening', 'Paso libre del hombro interior', 1, 145, 0.1, '', p => p.stop === 'shoulder'),
    number('flangeWidth', 'Proyección radial del reborde', 0.4, 8, 0.1, '', p => p.stop === 'flange'),
    number('sleeveThickness', 'Espesor radial nominal del casquillo', 0.4, 6, 0.1, 'Sin comprimir. Ø exterior se deriva del interior + 2 × espesor.', sleeve),
    number('innerFit', 'Ajuste diametral interior del casquillo', -2, 3, 0.05, 'Ø interior = Ø visor + ajuste. Positivo: holgura; negativo: interferencia explícita.', sleeve),
    number('outerFit', 'Ajuste diametral exterior del casquillo', -2, 3, 0.05, 'Ø interior falda = Ø exterior casquillo + ajuste. No se usa la holgura del modo rígido.', sleeve),
    check('interference', 'Interferencia intencionada', 'Autoriza valores negativos. No predice compresión, fuerza de retención ni comportamiento del material.', sleeve),
    number('sleeveFrontGap', 'Separación axial casquillo–rejilla', 0.3, 59, 0.1, 'Deja espacio frontal para un hombro, cuando se configure.', sleeve),
    check('sleeveLip', 'Pestaña de posicionamiento del casquillo', 'Sobresale por detrás de la boca de la falda. Es parte del STL flexible.', sleeve),
    number('lipWidth', 'Proyección radial de pestaña', 0.3, 5, 0.1, '', p => sleeve(p) && p.sleeveLip),
    number('lipThickness', 'Espesor axial de pestaña', 0.4, 4, 0.1, '', p => sleeve(p) && p.sleeveLip),
    number('slotCount', 'Número de ranuras', 2, 16, 1, '', slots),
    number('slotWidth', 'Anchura de ranuras', 0.4, 5, 0.1, 'Terminación semicircular, radio = anchura/2.', slots),
    number('slotLength', 'Longitud total de ranuras', 0.4, 55, 0.1, 'Desde Z=−L hasta el extremo redondeado. Incluye la terminación.', slots),
    number('bridge', 'Longitud mínima de raíz continua', 1, 10, 0.1, 'Las ranuras no pueden atravesar esta zona de unión con la rejilla.', slots),
    number('clampPosition', 'Abrazadera: inicio desde extremo libre', 0, 60, 0.1, '', slots),
    number('clampWidth', 'Anchura axial de zona de abrazadera', 0.5, 15, 0.1, '', slots),
    number('clampRecess', 'Rebaje radial de abrazadera', 0, 7.6, 0.1, '0 = sin rebaje. Rampas de entrada/salida ≤0,5 mm. Solo geometría nominal; abrazadera comercial fuera del STL.', slots),
  ]],
  ['Ajustes de impresión y probeta', [
    choice('perimeterPolicy', 'Huecos perimetrales', [['clip', 'Conservar el recorte original'], ['close', 'Rellenar residuos pequeños']]),
    number('residualWidth', 'Anchura mínima de hueco parcial', 0.1, 5, 0.1, 'Se rellena un hueco parcial si su anchura mínima de calibre es inferior a este valor. Las celdas completas se conservan.', p => p.perimeterPolicy === 'close'),
    choice('segments', 'Resolución circular', [[96, '96 segmentos'], [192, '192 segmentos'], [384, '384 segmentos']]),
    number('couponLength', 'Longitud solicitada de probeta cilíndrica', 1, 15, 0.1, 'En cono, ranuras o apoyo se conserva todo el tramo funcional y se omite la rejilla.'),
  ]],
];
export const FIELDS = GROUPS.flatMap(([, fields]) => fields);
export function renderControls(form, p) {
  form.replaceChildren();
  for (const [title, fields] of GROUPS) {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend'); legend.textContent = title; group.append(legend);
    for (const f of fields) {
      const wrap = document.createElement('div'); wrap.dataset.field = f.key;
      const label = document.createElement('label'); label.htmlFor = f.key; label.textContent = f.label;
      let input;
      if (f.options) {
        input = document.createElement('select');
        for (const [value, text] of f.options) { const option = document.createElement('option'); option.value = value; option.textContent = text; input.append(option); }
      } else {
        input = document.createElement('input'); input.type = f.checkbox ? 'checkbox' : 'number';
        if (!f.checkbox) { input.min = f.min; input.max = f.max; input.step = f.step; }
      }
      input.id = f.key; input.name = f.key;
      if (f.checkbox) { input.checked = p[f.key]; label.prepend(input); wrap.append(label); }
      else { input.value = p[f.key]; wrap.append(label, input); }
      if (f.hint) { const hint = document.createElement('p'); hint.className = 'hint'; hint.id = `hint-${f.key}`; hint.textContent = f.hint; input.setAttribute('aria-describedby', hint.id); wrap.append(hint); }
      group.append(wrap);
    }
    form.append(group);
  }
  const formula = document.createElement('p'); formula.id = 'formula'; formula.className = 'formula'; form.firstElementChild.append(formula);
  const actions = document.createElement('div'); actions.className = 'form-actions';
  const reset = document.createElement('button'); reset.type = 'button'; reset.id = 'reset-parameters'; reset.className = 'secondary'; reset.textContent = 'Restablecer modo';
  const submit = document.createElement('button'); submit.type = 'submit'; submit.className = 'primary'; submit.textContent = 'Actualizar modelo ↗';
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
  form.querySelector('label[for="diameter"]').textContent = `Ø ${insert ? 'INTERIOR del alojamiento' : 'EXTERIOR del visor'}${cone ? ` · entrada Z=${insert ? '0' : '−L'}` : ''}`;
  form.querySelector('label[for="diameterEnd"]').textContent = `Ø ${insert ? 'INTERIOR' : 'EXTERIOR'} · fondo Z=${insert ? '−L' : '0'}`;
  for (const option of form.elements.stop.options) option.disabled = option.value === (insert ? 'shoulder' : 'flange');
  form.querySelector('#formula').textContent = `${insert ? 'Inserto: Ø exterior = Ø INTERIOR alojamiento − holgura.' : sleeve(p) ? 'Casquillo: Ø interior = Ø visor + ajuste interior; Ø exterior = Ø interior + 2t; Ø interior falda = Ø exterior casquillo + ajuste exterior.' : 'Exterior: Ø interior falda = Ø EXTERIOR visor + holgura.'} ${cone ? 'Los dos diámetros se interpolan linealmente a lo largo de L. ' : ''}Al cambiar de montaje se recuperan sus medidas propias; revisa cada referencia.`;
}
