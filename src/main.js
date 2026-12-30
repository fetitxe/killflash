import { summaryProjection } from './ui/summary.js';
import { errorSources, exampleSizes } from './domain/catalog.js';
import './palette.css';
import './styles.css';
import './brand.css';
import './form.css';
import './inspector.css';
import './assistance.css';
import './optical.css';
import './workspace.css';
import './recovery.css';
import './library.css';
import { createLibrary } from './library.js';
import { createRecovery } from './recovery.js';
import { createOpticalView } from './optical-view.js';
import { createSession } from './application/session/editor.js';
import { workerSlot, later } from './worker-slot.js';
import { createAssistance } from './assistance-ui.js';
import { describeConflict } from './diagnostics.js';
import { assess, planCorrections } from './prediction.js';
import { createInspector } from './inspector.js';
import { toEditorConfig } from './io/config.js';
import { setupHistory } from './editor-history.js';
import { createDrafts, matrixDefaults } from './matrix.js';
import { FIELDS, controlLabel, renderControls, readControls, updateControls, translateControls, switchRingSizing, writeCorrection } from './controls.js';
import { exportFile, saveFile } from './exports.js';
import { createCorrectionQueue } from './corrections.js';
import { createFallback } from './fallback.js';
import { createValidationFeedback } from './validation-ui.js';
import { setupLanguages } from './navigation.js';
import { t, getLanguage, formatNumber } from './i18n.js';
import { localizeModel, summaryLines, formatRingID } from './model-text.js';
import { downloadEvent } from './application/public.js';
import { createAnalytics } from './analytics.js';
import { configureContact, CONTACT_FORM_ID } from './contact.js';

const $ = id => document.getElementById(id);
configureContact($('contact'), import.meta.env.VITE_TALLY_FORM_ID ?? CONTACT_FORM_ID);
let languageStorage;
try { languageStorage = window.localStorage; } catch { /* Language links also work without storage. */ }
setupLanguages(languageStorage, refreshLanguage);
const analytics = createAnalytics({ production: import.meta.env.PROD, language: getLanguage });
const form = $('parameters'), loading = $('loading'), status = $('status'), state = $('model-state');
const exportButtons = [...document.querySelectorAll('[data-export]')];
const exportRevisions = new WeakMap();
const feedback = createValidationFeedback(form, $('model-feedback'), status, $('error-fields'));
let viewer, visibleModel, closed = false;
let stateKey = 'state.preparing', statusText = { key: 'status.initializing' };
const fmt = formatNumber;
const inspector = createInspector(form, feedback.focus, () => optics.close(), key => controlLabel(form, key));
const optics = createOpticalView(inspector);
const spawnGenerator = () => new Worker(new URL('./generator.worker.js', import.meta.url), { type: 'module' });
const generation = workerSlot(spawnGenerator, { kind: 'generate' });
const corrections = createCorrectionQueue(spawnGenerator);
const assistance = createAssistance(form, inspector, feedback.focus, applyCorrection);
const recovery = createRecovery(next => session.restore(next));
const session = createSession(matrixDefaults(), {
  checkpoint: recovery.checkpoint,
  later, bank: createDrafts(), generation, checks: corrections, decode: toEditorConfig,
  assess, plan: (draft, field, previous) => planCorrections(draft, field, FIELDS, previous),
  edit: editControls, render: loadDraft,
  view: {
    lock: invalidate, history: () => edits.refresh(),
    pending: () => message('status.pending'),
    evaluated: assistance.setDraft,
    generating() {
      setState('state.generating'); loading.hidden = false;
      message('status.calculating');
    },
    ready: publishModel, error: reportError, suggestions: assistance.corrections,
  },
});
const library = createLibrary(session, spawnGenerator, suspendDownloads);

// A library selection may need an asynchronous version check before import.
// On conflict, restore only the buttons of the unchanged, validated editor.
function suspendDownloads() {
  const revision = session.revision;
  const enabled = exportButtons.filter(button => !button.disabled);
  for (const button of enabled) button.disabled = true;
  return () => {
    if (closed || session.revision !== revision || !session.model(revision)) return;
    for (const button of enabled) button.disabled = button.hidden || exportRevisions.get(button) !== revision;
  };
}
const edits = setupHistory(form, session, feedback.focus);

function applyCorrection(error, field, value) {
  const input = form.elements[field];
  if (!input || input.disabled || input.type !== 'number' || !session.correct(error, field, value)) return;
  $('preview').classList.remove('enlarged');
  feedback.focus(input);
}

function setState(key) { stateKey = key; state.textContent = t(key); }
function message(key, params) { statusText = { key, params }; feedback.clear(); status.textContent = t(key, params); }
function showError(error, focus = false) {
  const p = readControls(form);
  const diagnostic = describeConflict(error, error.conflict, p, FIELDS);
  const keys = error.code === 'error.stopLength' && diagnostic.field
    ? ['stopPosition', p.stopPosition < p.mountLength ? 'stopThickness' : 'mountLength'] : error.fields || [];
  const fields = [diagnostic.field, ...keys].filter(Boolean).flatMap(key => errorSources(key, p));
  feedback.show({ ...error, fields, message: diagnostic.message }, { focus, preferredField: session.preferred });
  assistance.compare(diagnostic, fields, error);
}
function enableFallback(reason = 'view.fallback') {
  if (closed) return;
  $('oring-controls').hidden = $('clamp-controls').hidden = true;
  viewer?.dispose(); $('webgl-error').hidden = false;
  $('webgl-error').dataset.i18n = reason; $('webgl-error').textContent = t(reason);
  document.querySelectorAll('[data-view]').forEach(b => {
    b.disabled = b.dataset.view !== 'top';
    b.setAttribute('aria-pressed', String(!b.disabled && $('section-tools').hidden && $('optical-tools').hidden));
  });
  $('edges').disabled = true; $('wireframe').disabled = true; $('show-clamp').disabled = true;
  const help = document.querySelector('.viewer-bottom > span'); help.dataset.i18n = 'view.planHelp'; help.textContent = t('view.planHelp');
  viewer = createFallback($('viewport'));
  if (visibleModel) viewer.setMesh(visibleModel, viewOptions());
}
async function start() {
  // Do not fetch the WebGL renderer in SVG mode. A failed dynamic import
  // leaves the local kernel, section tools and downloads available.
  const svg = new URL(location.href).searchParams.get('view') === 'svg';
  const main = document.querySelector('main');
  main.inert = true;
  const storage = recovery.start();
  // Firefox can restore the previous enabled state on reload. Lock exports
  // before awaiting the renderer, even if the previous model was valid.
  exportButtons.forEach(button => { button.disabled = true; });
  try {
    if (svg) enableFallback('view.requested');
    else if (!window.WebGL2RenderingContext) enableFallback();
    else {
      const { createViewer } = await import('./viewer.js');
      if (closed) return;
      viewer = createViewer($('viewport'), () => setTimeout(enableFallback, 0));
    }
  } catch (error) { console.warn(error); enableFallback(); }
  finally { await storage; main.inert = false; }
  if (!closed) session.start();
}
function viewOptions() { return { body: $('show-body').checked, sleeve: $('show-sleeve').checked, cartridge: $('show-cartridge').checked, retainer: $('show-retainer').checked, separated: $('separated').checked, clamp: $('show-clamp').checked, oRings: $('show-orings').checked }; }
function updatePartLabels() {
  const sample = $('preview-kind').value === 'coupon';
  for (const id of ['body', 'cartridge', 'retainer', 'sleeve']) {
    const label = $('show-' + id).nextElementSibling;
    const piece = visibleModel?.pieces.find(c => c.id === id);
    label.textContent = t(sample && piece ? piece.labelKey : label.dataset.i18n);
  }
}
function showModel() {
  const lastModel = session.model(session.revision);
  if (!lastModel) return;
  const data = localizeModel(lastModel, getLanguage());
  const pieces = $('preview-kind').value === 'coupon' ? data.coupons : data.components;
  visibleModel = { ...data, pieces };
  updatePartLabels();
  try { viewer.setMesh(visibleModel, viewOptions()); }
  catch (error) { console.warn(error); enableFallback(); }
  inspector.update(visibleModel, pieces === data.coupons);
  optics.update(visibleModel, pieces === data.coupons, session.revision);
}
function invalidate() {
  library.refresh();
  exportButtons.forEach(b => { b.disabled = true; exportRevisions.delete(b); });
  loading.hidden = true;
  if (closed) return;
  feedback.clear(); $('coupon-description').hidden = true; $('coupon-description').textContent = '';
  for (const key of ['oRingID', 'oRingSecondID', 'oRingPosition', 'oRingSecondPosition']) $(key).placeholder = t('controls.auto');
  setState('state.pending');
  inspector.invalidate();
  optics.invalidate();
  assistance.invalidate();
  $('results').classList.add('pending');
  for (const value of $('results').querySelectorAll('.stats strong')) value.textContent = '—';
  $('dimensions').replaceChildren();
  $('preview').classList.add('pending');
  $('dimensions').classList.add('stale'); $('longitudinal').classList.add('stale');
}
function updateSummary(data, { fresh = true, resetOptions = false } = {}) {
  const view = summaryProjection(data, fmt);
  if (fresh) {
    $('stat-diameter').textContent = view.diameter;
    $('stat-height').textContent = view.length;
    $('stat-cells').textContent = view.cells; $('stat-volume').textContent = view.volume;
    $('dimensions').replaceChildren(...summaryLines(data, getLanguage()).map(text => {
      const line = document.createElement('p'); line.textContent = text; return line;
    }));
    $('results').classList.remove('pending');
    $('preview').classList.remove('pending');
    $('dimensions').classList.remove('stale'); $('longitudinal').classList.remove('stale');
    $('coupon-description').textContent = t('summary.coupon', { description: data.couponDescription });
    $('coupon-description').hidden = false;
  }
  if (fresh) assistance.summary(session.model(session.revision));
  $('clamp-controls').hidden = !view.clamp || $('show-clamp').disabled;
  $('download-coupon').textContent = t('ui.sampleFile', { format: view.coupon });
  for (const id of ['sleeve', 'cartridge', 'retainer']) {
    const present = view.parts.includes(id);
    $(`${id}-controls`).hidden = !present; $(`download-${id}`).hidden = !present;
  }
  $('separated-controls').hidden = !view.separate;
  $('oring-controls').hidden = !view.rings || $('wireframe').disabled;
  const rings = data.dimensions.oRings;
  document.querySelector('[data-i18n="ui.sectionHelp"]').textContent = t(view.help);
  if (fresh && rings) {
    const [first, second] = rings.grooves;
    $('oRingID').placeholder = formatRingID(first, getLanguage());
    $('oRingPosition').placeholder = fmt(first.x, 3);
    if (second) {
      $('oRingSecondPosition').placeholder = fmt(second.x, 3);
      $('oRingSecondID').placeholder = formatRingID(second, getLanguage());
    }
  }
  if (resetOptions) for (const id of ['body', 'sleeve', 'cartridge', 'retainer']) $(`show-${id}`).checked = true;
}
function publishModel(data, initial) {
  library.refresh();
  loading.hidden = true;
  updateSummary(localizeModel(data, getLanguage()), { resetOptions: true });
  showModel();
  if (session.model(data.revision) !== data) return;
  setState('state.ready');
  message('status.ready', { count: data.components.length + data.coupons.length, triangles: fmt(data.stats.triangles, 0) });
  for (const button of exportButtons) {
    button.disabled = button.hidden;
    if (!button.hidden) exportRevisions.set(button, data.revision);
  }
  if (!session.recovering) analytics.generated(data.parameters, { initial });
}

function reportError(error, focus, source) {
  loading.hidden = true;
  if (source === 'generation') {
    setState(error.code === 'error.workerStart' ? 'state.unavailable' : 'state.failed');
    const worker = ['error.workerStart', 'error.workerRun'].includes(error.code);
    source = error.code === 'error.timeout' ? 'timeout' : worker ? 'worker' : 'geometry';
  } else setState('state.invalid');
  showError(error, focus);
  if (!session.recovering) analytics.error(source, session.draft.mode);
}

function loadDraft(p, notice, focus) {
  if (!focus) library.detach();
  $('import-notice').textContent = notice ? t(notice.key, notice.params) : '';
  renderControls(form, p);
  if (focus) form.querySelector('[name="' + focus + '"]:checked, select[name="' + focus + '"]')?.focus({ preventScroll: true });
}

function editControls(key, previous, example, correction) {
  if (correction !== undefined) writeCorrection(form.elements[key], correction);
  if (key === 'openingMode') switchRingSizing(form);
  if (example) for (const field of exampleSizes) {
    if (!Object.is(previous[field], example[field])) form.elements[field].value = example[field];
  }
  const input = readControls(form);
  updateControls(form, input);
  return input;
}

form.addEventListener('input', event => {
  const metric = event.target.id === 'metric-pitch';
  const field = metric ? 'threadPitch' : event.target.name;
  const kind = metric ? 'metric' : 'edit';
  session.edit({ kind, field, numeric: event.target.type === 'number' }, event.target.value);
});
form.addEventListener('submit', event => { event.preventDefault(); session.submit(); });
form.addEventListener('click', event => {
  const field = event.target.closest('[data-measurement]')?.dataset.measurement;
  if (field) {
    const input = form.elements.namedItem(field);
    if (input && !input.disabled) feedback.focus(input);
    return;
  }
  if (event.target.id === 'reset-parameters') {
    session.reset();
    $('reset-parameters').focus({ preventScroll: true });
  }
});
function refreshLanguage() {
  if (!form.elements.length) return;
  library.dispose();
  translateControls(form);
  recovery.translate();
  state.textContent = t(stateKey);
  const lastModel = session.model(session.revision);
  const { notice: currentNotice, error: currentError } = session;
  if (lastModel) updateSummary(localizeModel(lastModel, getLanguage()));
  else if (visibleModel) updateSummary(visibleModel, { fresh: false });
  if (currentError) showError(currentError);
  else status.textContent = t(statusText.key, statusText.key === 'status.ready' && lastModel
    ? { count: lastModel.components.length + lastModel.coupons.length, triangles: fmt(lastModel.stats.triangles, 0) } : statusText.params);
  if (currentNotice) $('import-notice').textContent = t(currentNotice.key, currentNotice.params);
  viewer?.refreshLabels();
  updatePartLabels();
  inspector.translate();
  optics.translate();
  edits.refresh();
  assistance.refresh();
}

document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  optics.close();
  inspector.close();
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); viewer.setView(button.dataset.view);
}));
$('edges').addEventListener('change', event => viewer.setEdges(event.target.checked));
$('wireframe').addEventListener('change', event => {
  viewer.setWireframe(event.target.checked);
  $('edges').disabled = event.target.checked;
});
for (const id of ['show-body', 'show-sleeve', 'show-cartridge', 'show-retainer', 'separated', 'show-clamp', 'show-orings']) $(id).addEventListener('change', () => viewer.setOptions(viewOptions()));
$('preview-kind').addEventListener('change', showModel);
for (const button of exportButtons) button.addEventListener('click', () => {
  const lastModel = session.model(exportRevisions.get(button));
  if (!lastModel || button.disabled || button.hidden) return;
  const file = exportFile(lastModel, button.dataset.export, getLanguage());
  if (!file) return;
  saveFile(file);
  analytics.download(downloadEvent(lastModel.parameters.mode, file));
});
$('choose-config').addEventListener('click', () => $('import-config').click());
$('import-config').addEventListener('change', event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  $('import-notice').textContent = '';
  session.importFile(file);
});
window.addEventListener('pagehide', () => {
  closed = true;
  library.dispose();
  recovery.close();
  session.dispose();
  optics.close();
  optics.invalidate();
  inspector.invalidate();
  assistance.invalidate();
  viewer?.dispose();
  visibleModel = viewer = undefined;
});
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
start();
