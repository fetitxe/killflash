import './styles.css';
import { DEFAULTS, validateParameters } from './geometry.js';
import { encodeSTL } from './stl.js';
import { createViewer } from './viewer.js';
import { createFallback } from './fallback.js';
const form = document.getElementById('parameters');
const download = document.getElementById('download');
const loading = document.getElementById('loading');
const status = document.getElementById('status');
const modelState = document.getElementById('model-state');
let viewer, worker, lastModel, requestID = 0, timeout, debounce;
const fmt = (n, digits = 1) => n.toLocaleString('es-ES', { maximumFractionDigits: digits });
function enableFallback() {
  document.getElementById('webgl-error').hidden = false;
  document.querySelectorAll('[data-view]').forEach(button => {
    button.disabled = true; button.setAttribute('aria-pressed', String(button.dataset.view === 'top'));
  });
  document.getElementById('edges').disabled = true;
  document.querySelector('.viewer-bottom > span').textContent = 'Vista en planta · geometría calculada a partir de tus parámetros';
  return createFallback(document.getElementById('viewport'));
}
try { viewer = createViewer(document.getElementById('viewport')); }
catch (error) {
  console.warn('Visor WebGL no disponible:', error);
  viewer = enableFallback();
}

function message(text, error = false) { status.textContent = text; status.classList.toggle('error', error); }
function createWorker() {
  const instance = new Worker(new URL('./generator.worker.js', import.meta.url), { type: 'module' });
  instance.onmessage = ({ data }) => {
    if (data.id !== requestID) return;
    clearTimeout(timeout); loading.hidden = true;
    if (!data.ok) { modelState.textContent = 'Revisa las dimensiones'; message(data.error, true); return; }
    lastModel = data;
    try { viewer?.setMesh(data); }
    catch (error) {
      console.warn(error); viewer?.dispose();
      viewer = enableFallback(); viewer.setMesh(data);
    }
    const s = data.stats;
    document.getElementById('stat-diameter').textContent = `${fmt(s.diameter, 2)} mm`;
    document.getElementById('stat-height').textContent = `${fmt(s.height, 2)} mm`;
    document.getElementById('stat-cells').textContent = fmt(s.cells, 0);
    document.getElementById('stat-volume').textContent = `${fmt(s.volume / 1000, 2)} cm³`;
    modelState.textContent = 'Modelo actualizado';
    message(`Sólido cerrado y conectado · ${fmt(s.triangles, 0)} triángulos. Importa el STL en milímetros.`);
    download.disabled = false;
  };
  instance.onerror = event => {
    event.preventDefault(); clearTimeout(timeout); loading.hidden = true;
    modelState.textContent = 'Error al generar';
    message('No se pudo cargar o ejecutar el generador. Recarga la página. Si persiste, comprueba que los archivos JS y WASM están publicados.', true);
    instance.terminate(); if (worker === instance) worker = null;
  };
  return instance;
}
function readParameters() {
  const values = {};
  for (const key of Object.keys(DEFAULTS)) values[key] = form.elements[key].value === '' ? NaN : Number(form.elements[key].value);
  validateParameters(values);
  return values;
}
function invalidate() {
  requestID++; clearTimeout(timeout); download.disabled = true; lastModel = null;
  modelState.textContent = 'Cambios pendientes';
}
function regenerate() {
  clearTimeout(debounce); invalidate();
  let parameters;
  try { parameters = readParameters(); }
  catch (error) { loading.hidden = true; message(error.message, true); return; }
  loading.hidden = false; modelState.textContent = 'Generando…'; message('Calculando la geometría y comprobando la malla…');
  // Abort obsolete work rather than queueing expensive jobs behind rapid edits.
  worker?.terminate(); worker = createWorker();
  const id = requestID;
  timeout = setTimeout(() => {
    if (id !== requestID) return;
    worker?.terminate(); worker = null; loading.hidden = true;
    modelState.textContent = 'Cálculo interrumpido';
    message('Se ha superado el tiempo de cálculo. Aumenta el tamaño de celda o reduce el diámetro y vuelve a actualizar.', true);
  }, 25000);
  worker.postMessage({ id, parameters });
}
form.addEventListener('submit', event => { event.preventDefault(); regenerate(); });
form.addEventListener('input', () => {
  invalidate(); loading.hidden = true; clearTimeout(debounce);
  message('Hay cambios pendientes. El STL estará disponible al terminar la actualización.');
  debounce = setTimeout(regenerate, 550);
});
document.getElementById('reset-parameters').addEventListener('click', () => { form.reset(); regenerate(); });
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  viewer?.setView(button.dataset.view);
}));
document.getElementById('edges').addEventListener('change', event => viewer?.setEdges(event.target.checked));
download.addEventListener('click', () => {
  if (!lastModel || download.disabled) return;
  const { positions, indices, parameters } = lastModel;
  const blob = new Blob([encodeSTL(positions, indices)], { type: 'model/stl' });
  const url = URL.createObjectURL(blob), anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `killflash_D${parameters.diameter}_H${parameters.height}_s${parameters.hexSize}_mm.stl`;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
window.addEventListener('pagehide', () => { worker?.terminate(); viewer?.dispose(); });
regenerate();

window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
