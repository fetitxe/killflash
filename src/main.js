import './palette.css';
import './styles.css';
import './brand.css';
import { defaultsForMode, validateConfig, migrateConfig } from './config.js';
import { renderControls, readControls, updateControls } from './controls.js';
import { encodeSTL } from './stl.js';
import { encodeZIP } from './zip.js';
import { createViewer } from './viewer.js';
import { createFallback, drawSection } from './fallback.js';
import { createValidationFeedback } from './validation-ui.js';
const $ = id => document.getElementById(id);
const form = $('parameters'), loading = $('loading'), status = $('status'), state = $('model-state');
const exportButtons = [...document.querySelectorAll('[data-export]')];
const modeBank = new Map();
const feedback = createValidationFeedback(form, $('model-feedback'), status, $('error-fields'));
let activeMode = 'insert', viewer, worker, lastModel, requestID = 0, timeout, debounce;
let visibleModel, lastEditedField;
const fmt = (n, digits = 2) => n.toLocaleString('es-ES', { maximumFractionDigits: digits });
function message(text) { feedback.clear(); status.textContent = text; }
function showError(error, focus = false) { feedback.show(error, { focus, preferredField: lastEditedField }); }
function enableFallback(reason = 'WebGL no disponible. Proyección SVG de los sólidos; STL disponible tras validar.') {
  viewer?.dispose(); $('webgl-error').hidden = false;
  $('webgl-error').textContent = reason;
  document.querySelectorAll('[data-view]').forEach(b => { b.disabled = true; b.setAttribute('aria-pressed', String(b.dataset.view === 'top')); });
  $('edges').disabled = true; $('show-clamp').disabled = true;
  document.querySelector('.viewer-bottom > span').textContent = 'Proyección real en planta · sección longitudinal debajo';
  viewer = createFallback($('viewport')); if (visibleModel) { viewer.setMesh(visibleModel); viewer.setOptions(viewOptions()); }
}
try {
  if (new URL(window.location.href).searchParams.get('view') === 'svg') enableFallback('Planta SVG solicitada. Proyección de los sólidos reales; descargas disponibles tras validar.');
  else viewer = createViewer($('viewport'), () => setTimeout(enableFallback, 0));
}
catch (error) { console.warn('WebGL no disponible:', error); enableFallback(); }
function viewOptions() { return { body: $('show-body').checked, sleeve: $('show-sleeve').checked, separated: $('separated').checked, clamp: $('show-clamp').checked }; }
function showModel() {
  if (!lastModel) return;
  const pieces = $('preview-kind').value === 'coupon' ? lastModel.coupons : lastModel.components;
  visibleModel = { ...lastModel, pieces };
  try { viewer.setMesh(visibleModel); viewer.setOptions(viewOptions()); }
  catch (error) { console.warn(error); enableFallback(); }
  drawSection($('longitudinal'), visibleModel);
}
function invalidate() {
  requestID++; clearTimeout(timeout); clearTimeout(debounce); worker?.terminate(); worker = null;
  lastModel = null; exportButtons.forEach(b => { b.disabled = true; }); loading.hidden = true;
  feedback.clear(); $('coupon-description').hidden = true; $('coupon-description').textContent = '';
  state.textContent = 'Cambios pendientes · vista anterior';
  $('dimensions').classList.add('stale'); $('longitudinal').classList.add('stale');
}
function updateSummary(data) {
  const s = data.stats, d = data.dimensions, p = data.parameters;
  $('stat-diameter').textContent = `${fmt(s.diameter)} mm`;
  $('stat-height').textContent = `${fmt(s.totalLength)} mm`;
  $('stat-cells').textContent = fmt(s.cells, 0); $('stat-volume').textContent = `${fmt(s.volume / 1000)} cm³`;
  const values = [d.mode, `Ajuste ${p.mode === 'insert' ? 'Ø exterior inserto' : 'Ø interior falda'} entrada / fondo: ${fmt(d.fitEntrance)} / ${fmt(d.fitEnd)} mm`,
    `Acople vacío: ${fmt(s.mountLength)} mm · rejilla: ${fmt(s.height)} mm · longitud total: ${fmt(s.totalLength)} mm`,
    `Ø exterior de falda en extremo libre / junto a rejilla: ${fmt(d.skirtOuterEntrance)} / ${fmt(d.skirtOuterEnd)} mm`,
    `Paso óptico entre caras ≥ ${fmt(d.opticalFree)} mm antes de la obstrucción de celdas · residuos rellenados: ${s.closedResiduals}`,
    `Componentes exportables: ${data.components.map(c => c.label).join(' + ')}`];
  if (p.shape === 'cone') values.push(`Semíangulo de conicidad entrada→fondo: ${fmt(d.taperDegrees)}°. Inserto: entrada Z=0; exterior: entrada Z=−L.`);
  if (p.stop !== 'none') values.push(`Cara trasera de apoyo Z=−${fmt(p.stopPosition)} mm; espesor axial ${fmt(p.stopThickness)} mm; tramo nominal desde extremo libre hasta apoyo: ${fmt(p.mountLength - p.stopPosition)} mm.`);
  if (p.mode === 'sleeve') values.push(`Casquillo Ø interior extremo libre / frontal (Z=−${fmt(p.sleeveFrontGap)}): ${fmt(d.sleeveInnerEntrance)} / ${fmt(d.sleeveInnerEnd)}; Ø exterior: ${fmt(d.sleeveOuterEntrance)} / ${fmt(d.sleeveOuterEnd)} mm (nominal entre caras, fuera de chaflán/pestaña).`);
  if (p.lensKnown) values.push(`Lente de referencia Z=−${fmt(p.lensDistance)} mm; separación al plano trasero de rejilla: ${fmt(p.lensDistance)} mm.`);
  values.push(`Manada automático: ${fmt(p.markHeight, 3)} mm de alto × ${fmt(p.markDepth, 3)} mm de profundidad, incluido en el STL del cuerpo.`);
  $('dimensions').replaceChildren(...values.map(text => { const line = document.createElement('p'); line.textContent = text; return line; }));
  $('dimensions').classList.remove('stale'); $('longitudinal').classList.remove('stale');
  $('model-notes').textContent = data.notes.join(' ');
  $('coupon-description').textContent = `Probeta de ajuste: ${data.couponDescription}`; $('coupon-description').hidden = false;
  $('sleeve-controls').hidden = p.mode !== 'sleeve'; $('clamp-controls').hidden = p.mode !== 'slotted'; $('download-sleeve').hidden = p.mode !== 'sleeve';
  $('show-body').checked = true; $('show-sleeve').checked = true;
}
function regenerate({ focusErrors = false } = {}) {
  invalidate(); let parameters;
  try { parameters = validateConfig(readControls(form)).p; }
  catch (error) { state.textContent = 'Revisa las dimensiones · vista anterior'; showError(error, focusErrors); return; }
  const id = requestID; state.textContent = 'Generando y validando todas las piezas…'; loading.hidden = false;
  message('Calculando sólidos completos y probetas con el motor local…');
  let instance;
  try { instance = new Worker(new URL('./generator.worker.js', import.meta.url), { type: 'module' }); worker = instance; }
  catch { loading.hidden = true; state.textContent = 'Generador no disponible'; showError(new Error('Este navegador no pudo iniciar un Web Worker de módulos. Usa HTTP/HTTPS y un navegador con WebAssembly y Workers.'), focusErrors); return; }
  const fail = (error, fields = []) => {
    if (id !== requestID || worker !== instance) return;
    clearTimeout(timeout); loading.hidden = true; instance.terminate(); worker = null;
    state.textContent = 'Error de generación · vista anterior'; showError({ message: error, fields }, focusErrors);
  };
  instance.onerror = event => { event.preventDefault(); fail('No se pudo ejecutar el generador. Comprueba los archivos JS/WASM y vuelve a actualizar.'); };
  instance.onmessage = ({ data }) => {
    if (data.id !== requestID || worker !== instance) return;
    if (!data.ok) { fail(data.error, data.fields); return; }
    clearTimeout(timeout); loading.hidden = true; instance.terminate(); worker = null;
    lastModel = data; updateSummary(data); showModel();
    state.textContent = 'Modelo actualizado · sólidos validados';
    message(`${data.components.length + data.coupons.length} sólidos cerrados, conectados y orientados · ${fmt(data.stats.triangles, 0)} triángulos en el conjunto. STL en milímetros.`);
    exportButtons.forEach(b => { b.disabled = false; });
  };
  timeout = setTimeout(() => fail('Tiempo máximo de 25 s superado. Reduce diámetro o número de celdas y vuelve a actualizar.'), 25000);
  instance.postMessage({ id, parameters });
}
renderControls(form, defaultsForMode(activeMode));
form.addEventListener('input', event => {
  lastEditedField = event.target.name;
  if (event.target.name === 'mode') {
    const old = readControls(form); old.mode = activeMode; modeBank.set(activeMode, old);
    activeMode = event.target.value;
    renderControls(form, modeBank.get(activeMode) || defaultsForMode(activeMode));
  } else updateControls(form, readControls(form));
  invalidate(); message('Cambios pendientes. Revisa la referencia de medida; las descargas se habilitan al validar el modelo nuevo.');
  debounce = setTimeout(regenerate, 550);
});
form.addEventListener('submit', event => { event.preventDefault(); regenerate({ focusErrors: true }); });
form.addEventListener('click', event => { if (event.target.id === 'reset-parameters') { lastEditedField = undefined; modeBank.delete(activeMode); renderControls(form, defaultsForMode(activeMode)); regenerate(); } });
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); viewer.setView(button.dataset.view);
}));
$('edges').addEventListener('change', event => viewer.setEdges(event.target.checked));
for (const id of ['show-body', 'show-sleeve', 'separated', 'show-clamp']) $(id).addEventListener('change', () => viewer.setOptions(viewOptions()));
$('preview-kind').addEventListener('change', showModel);
function save(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type })), anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function stem(kind) { return `killflash_v2_${lastModel.parameters.mode}_${kind}_mm`; }
function packagePieces(pieces, kind, description) {
  const prefix = stem(kind);
  const files = pieces.map(c => ({ name: `${prefix}_${c.id}.stl`, data: encodeSTL(c.positions, c.indices) }));
  files.push({ name: 'configuracion_v2.json', data: JSON.stringify(lastModel.parameters, null, 2) },
    { name: 'LEEME.txt', data: `Killflash · ALPHA TACTICAL · v2 · ${kind}\nCoordenadas en milímetros; STL no almacena unidades.\n${description}\n${lastModel.notes.join('\n')}\nLas transformaciones del visor, lente y abrazadera no se exportan.\n` });
  save(encodeZIP(files), `${prefix}.zip`, 'application/zip');
}
for (const button of exportButtons) button.addEventListener('click', () => {
  if (!lastModel || button.disabled) return;
  const action = button.dataset.export;
  if (action === 'body' || action === 'sleeve') {
    const c = lastModel.components.find(c => c.id === action); if (c) save(encodeSTL(c.positions, c.indices), `${stem('completo')}_${c.id}.stl`, 'model/stl');
  } else if (action === 'all') packagePieces(lastModel.components, 'conjunto', 'Piezas independientes en su posición nominal de montaje.');
  else if (action === 'coupon') {
    if (lastModel.coupons.length > 1) packagePieces(lastModel.coupons, 'probeta', lastModel.couponDescription);
    else { const c = lastModel.coupons[0]; save(encodeSTL(c.positions, c.indices), `${stem('probeta')}_${c.id}.stl`, 'model/stl'); }
  } else if (action === 'config') save(JSON.stringify(lastModel.parameters, null, 2), `${stem('configuracion')}.json`, 'application/json');
});
$('import-config').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  invalidate();
  const importID = requestID;
  try {
    if (file.size > 100000) throw new Error('La configuración JSON supera 100 kB.');
    const raw = await file.text(); if (requestID !== importID) return;
    const { config, message: notice } = migrateConfig(JSON.parse(raw));
    activeMode = config.mode; modeBank.set(activeMode, config); renderControls(form, config);
    lastEditedField = undefined; $('import-notice').textContent = notice; regenerate({ focusErrors: true });
  } catch (error) { showError(new Error(`No se pudo importar: ${error.message}`), true); }
  event.target.value = '';
});
window.addEventListener('pagehide', () => { clearTimeout(timeout); clearTimeout(debounce); worker?.terminate(); viewer?.dispose(); });
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
regenerate();
