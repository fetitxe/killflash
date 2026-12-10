import './palette.css';
import './styles.css';
import './brand.css';
import { defaultsForMode, validateConfig, migrateConfig } from './config.js';
import { renderControls, readControls, updateControls, translateControls } from './controls.js';
import { encodeSTL } from './stl.js';
import { encodeZIP } from './zip.js';
import { createViewer } from './viewer.js';
import { createFallback, drawSection } from './fallback.js';
import { createValidationFeedback } from './validation-ui.js';
import { t, getLanguage, setLanguage, readLanguage, translatePage, formatNumber, errorMessage } from './i18n.js';
import { localizeModel, summaryLines, packageNotes } from './model-text.js';
import { ModelError } from './validation.js';
import { createAnalytics } from './analytics.js';

const $ = id => document.getElementById(id);
let languageStorage;
try { languageStorage = window.localStorage; } catch { /* The selector also works without storage. */ }
setLanguage(readLanguage(languageStorage)); translatePage(); $('language').value = getLanguage();
const analytics = createAnalytics({ production: import.meta.env.PROD, language: getLanguage });
const form = $('parameters'), loading = $('loading'), status = $('status'), state = $('model-state');
const exportButtons = [...document.querySelectorAll('[data-export]')];
const modeBank = new Map();
const feedback = createValidationFeedback(form, $('model-feedback'), status, $('error-fields'));
let activeMode = 'insert', viewer, worker, lastModel, displayedModel, requestID = 0, timeout, debounce;
let visibleModel, lastEditedField, currentError, currentNotice;
let stateKey = 'state.preparing', statusText = { key: 'status.initializing' };
const fmt = formatNumber;
function setState(key) { stateKey = key; state.textContent = t(key); }
function message(key, params) { currentError = null; statusText = { key, params }; feedback.clear(); status.textContent = t(key, params); }
function showError(error, focus = false) {
  currentError = error;
  feedback.show({ ...error, message: errorMessage(error) }, { focus, preferredField: lastEditedField });
}
function enableFallback(reason = 'view.fallback') {
  viewer?.dispose(); $('webgl-error').hidden = false;
  $('webgl-error').dataset.i18n = reason; $('webgl-error').textContent = t(reason);
  document.querySelectorAll('[data-view]').forEach(b => { b.disabled = true; b.setAttribute('aria-pressed', String(b.dataset.view === 'top')); });
  $('edges').disabled = true; $('show-clamp').disabled = true;
  const help = document.querySelector('.viewer-bottom > span'); help.dataset.i18n = 'view.planHelp'; help.textContent = t('view.planHelp');
  viewer = createFallback($('viewport'));
  if (visibleModel) { viewer.setMesh(visibleModel); viewer.setOptions(viewOptions()); }
}
try {
  if (new URL(window.location.href).searchParams.get('view') === 'svg') enableFallback('view.requested');
  else viewer = createViewer($('viewport'), () => setTimeout(enableFallback, 0));
} catch (error) { console.warn(error); enableFallback(); }
function viewOptions() { return { body: $('show-body').checked, sleeve: $('show-sleeve').checked, separated: $('separated').checked, clamp: $('show-clamp').checked }; }
function showModel() {
  if (!lastModel) return;
  const data = localizeModel(lastModel, getLanguage());
  const pieces = $('preview-kind').value === 'coupon' ? data.coupons : data.components;
  visibleModel = { ...data, pieces };
  try { viewer.setMesh(visibleModel); viewer.setOptions(viewOptions()); }
  catch (error) { console.warn(error); enableFallback(); }
  drawSection($('longitudinal'), visibleModel);
}
function invalidate() {
  requestID++; clearTimeout(timeout); clearTimeout(debounce); worker?.terminate(); worker = null;
  lastModel = null; currentError = null;
  exportButtons.forEach(b => { b.disabled = true; }); loading.hidden = true;
  feedback.clear(); $('coupon-description').hidden = true; $('coupon-description').textContent = '';
  setState('state.pending');
  $('dimensions').classList.add('stale'); $('longitudinal').classList.add('stale');
}
function updateSummary(data, { fresh = true, resetOptions = false } = {}) {
  const s = data.stats, p = data.parameters;
  $('stat-diameter').textContent = `${fmt(s.diameter)} mm`;
  $('stat-height').textContent = `${fmt(s.totalLength)} mm`;
  $('stat-cells').textContent = fmt(s.cells, 0); $('stat-volume').textContent = `${fmt(s.volume / 1000)} cm³`;
  $('dimensions').replaceChildren(...summaryLines(data, getLanguage()).map(text => {
    const line = document.createElement('p'); line.textContent = text; return line;
  }));
  if (fresh) {
    $('dimensions').classList.remove('stale'); $('longitudinal').classList.remove('stale');
    $('coupon-description').textContent = t('summary.coupon', { description: data.couponDescription });
    $('coupon-description').hidden = false;
  }
  $('model-notes').textContent = data.notes.join(' ');
  $('sleeve-controls').hidden = p.mode !== 'sleeve'; $('clamp-controls').hidden = p.mode !== 'slotted'; $('download-sleeve').hidden = p.mode !== 'sleeve';
  if (resetOptions) { $('show-body').checked = true; $('show-sleeve').checked = true; }
}
function regenerate({ focusErrors = false, initial = false } = {}) {
  invalidate(); let parameters;
  try { parameters = validateConfig(readControls(form)).p; }
  catch (error) { setState('state.invalid'); showError(error, focusErrors); analytics.error('configuration', activeMode); return; }
  const id = requestID; setState('state.generating'); loading.hidden = false;
  message('status.calculating');
  let instance;
  try { instance = new Worker(new URL('./generator.worker.js', import.meta.url), { type: 'module' }); worker = instance; }
  catch { loading.hidden = true; setState('state.unavailable'); showError(new ModelError('error.workerStart'), focusErrors); analytics.error('worker', activeMode); return; }
  const fail = error => {
    if (id !== requestID || worker !== instance) return;
    clearTimeout(timeout); loading.hidden = true; instance.terminate(); worker = null;
    setState('state.failed'); showError(error, focusErrors);
    analytics.error(error.code === 'error.timeout' ? 'timeout' : error.code === 'error.workerRun' ? 'worker' : 'geometry', activeMode);
  };
  instance.onerror = event => { event.preventDefault(); fail(new ModelError('error.workerRun')); };
  instance.onmessage = ({ data }) => {
    if (data.id !== requestID || worker !== instance) return;
    if (!data.ok) { fail(data.error); return; }
    clearTimeout(timeout); loading.hidden = true; instance.terminate(); worker = null;
    lastModel = displayedModel = data;
    updateSummary(localizeModel(data, getLanguage()), { resetOptions: true }); showModel();
    setState('state.ready');
    message('status.ready', { count: data.components.length + data.coupons.length, triangles: fmt(data.stats.triangles, 0) });
    exportButtons.forEach(b => { b.disabled = false; });
    analytics.generated(data.parameters, { initial });
  };
  timeout = setTimeout(() => fail(new ModelError('error.timeout')), 25000);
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
  invalidate(); message('status.pending');
  debounce = setTimeout(regenerate, 550);
});
form.addEventListener('submit', event => { event.preventDefault(); regenerate({ focusErrors: true }); });
form.addEventListener('click', event => {
  if (event.target.id === 'reset-parameters') {
    lastEditedField = undefined; modeBank.delete(activeMode); renderControls(form, defaultsForMode(activeMode)); regenerate();
  }
});
$('language').addEventListener('change', event => {
  setLanguage(event.target.value, languageStorage); translatePage(); translateControls(form);
  state.textContent = t(stateKey);
  if (displayedModel) updateSummary(localizeModel(displayedModel, getLanguage()), { fresh: Boolean(lastModel) });
  if (currentError) showError(currentError);
  else status.textContent = t(statusText.key, statusText.key === 'status.ready' && lastModel
    ? { count: lastModel.components.length + lastModel.coupons.length, triangles: fmt(lastModel.stats.triangles, 0) } : statusText.params);
  if (currentNotice) $('import-notice').textContent = t(currentNotice.key, currentNotice.params);
  viewer.refreshLabels();
  const section = $('longitudinal').querySelector('svg'); if (section) section.setAttribute('aria-label', t('view.section'));
});

document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); viewer.setView(button.dataset.view);
}));
$('edges').addEventListener('change', event => viewer.setEdges(event.target.checked));
for (const id of ['show-body', 'show-sleeve', 'separated', 'show-clamp']) $(id).addEventListener('change', () => viewer.setOptions(viewOptions()));
$('preview-kind').addEventListener('change', showModel);
function save(data, name, type, kind) {
  const url = URL.createObjectURL(new Blob([data], { type })), anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  analytics.download({ mode: lastModel.parameters.mode, kind, format: type === 'model/stl' ? 'stl' : type === 'application/zip' ? 'zip' : 'json' });
}
function stem(kind) { return `killflash_v2_${lastModel.parameters.mode}_${kind}_mm`; }
function packagePieces(pieces, kind) {
  const prefix = stem(kind);
  const files = pieces.map(c => ({ name: `${prefix}_${c.id}.stl`, data: encodeSTL(c.positions, c.indices) }));
  files.push({ name: 'configuracion_v2.json', data: JSON.stringify(lastModel.parameters, null, 2) },
    { name: 'LEEME.txt', data: packageNotes(lastModel, kind, getLanguage()) });
  save(encodeZIP(files), `${prefix}.zip`, 'application/zip', kind === 'probeta' ? 'coupon' : 'assembly');
}
for (const button of exportButtons) button.addEventListener('click', () => {
  if (!lastModel || button.disabled) return;
  const action = button.dataset.export;
  if (action === 'body' || action === 'sleeve') {
    const c = lastModel.components.find(c => c.id === action); if (c) save(encodeSTL(c.positions, c.indices), `${stem('completo')}_${c.id}.stl`, 'model/stl', action);
  } else if (action === 'all') packagePieces(lastModel.components, 'conjunto');
  else if (action === 'coupon') {
    if (lastModel.coupons.length > 1) packagePieces(lastModel.coupons, 'probeta');
    else { const c = lastModel.coupons[0]; save(encodeSTL(c.positions, c.indices), `${stem('probeta')}_${c.id}.stl`, 'model/stl', 'coupon'); }
  } else if (action === 'config') save(JSON.stringify(lastModel.parameters, null, 2), `${stem('configuracion')}.json`, 'application/json', 'config');
});
$('choose-config').addEventListener('click', () => $('import-config').click());
$('import-config').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  invalidate(); message('status.pending');
  const importID = requestID;
  try {
    if (file.size > 100000) throw new ModelError('error.fileSize');
    const raw = await file.text(); if (requestID !== importID) return;
    let input; try { input = JSON.parse(raw); } catch { throw new ModelError('error.invalidConfig'); }
    const { config, notice } = migrateConfig(input);
    activeMode = config.mode; modeBank.set(activeMode, config); renderControls(form, config);
    currentNotice = notice; lastEditedField = undefined;
    $('import-notice').textContent = t(notice.key, notice.params); regenerate({ focusErrors: true });
  } catch (error) {
    if (requestID !== importID) return;
    showError({ code: 'error.import', cause: error.code ? error : new ModelError('error.invalidConfig'), fields: [] }, true);
    analytics.error('import', activeMode);
  } finally { event.target.value = ''; }
});
window.addEventListener('pagehide', () => { clearTimeout(timeout); clearTimeout(debounce); worker?.terminate(); viewer?.dispose(); });
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
regenerate({ initial: true });
