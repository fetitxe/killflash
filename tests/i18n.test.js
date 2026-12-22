import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'manifold-3d';
import { dictionaries, translate, errorMessage, formatNumber, readLanguage, setLanguage, getLanguage, LANGUAGE_KEY } from '../src/i18n.js';
import { GROUPS } from '../src/controls.js';
import { defaultsForMode, validateConfig, migrateConfig } from '../src/config.js';
import { generateAssembly } from '../src/assembly.js';
import { localizeModel, summaryLines, packageNotes } from '../src/model-text.js';
import { encodeSTL } from '../src/stl.js';

const wasm = await Module(); wasm.setup();
const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
test('ES and EN cover the same keys, placeholders, controls and static page content', () => {
  assert.deepEqual(Object.keys(dictionaries.es).sort(), Object.keys(dictionaries.en).sort());
  for (const key of Object.keys(dictionaries.es)) {
    assert.ok(dictionaries.en[key].trim(), key);
    assert.deepEqual(placeholders(dictionaries.es[key]), placeholders(dictionaries.en[key]), key);
  }
  const keys = [];
  for (const [group, fields] of GROUPS) {
    keys.push(group);
    for (const field of fields) {
      keys.push(field.label); if (field.hint) keys.push(field.hint);
      for (const [, label] of field.options || []) keys.push(label);
    }
  }
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  keys.push(...[...html.matchAll(/data-i18n="([^"]+)"/g)].map(m => m[1]));
  for (const [, attrs] of html.matchAll(/data-i18n-attrs="([^"]+)"/g)) keys.push(...attrs.split(' ').map(a => a.split(':')[1]));
  for (const name of ['main.js', 'worker-slot.js', 'geometry.js', 'config.js', 'matrix.js', 'thread.js', 'thread-mesh.js', 'mount-profile.js', 'mount-checks.js', 'legacy-config.js', 'cartridge-solver.js', 'assembly.js', 'assembly-audit.js', 'assembly-view.js', 'cartridge-config.js', 'cartridge.js', 'o-ring.js', 'sleeve-ribs.js', 'sleeve.js', 'slotted.js', 'viewer.js', 'fallback.js', 'model-text.js', 'controls.js', 'validation-ui.js', 'measurement-guide.js', 'field-text.js', 'inspector.js', 'optical-view.js', 'section-dimensions.js', 'diagnostics.js', 'assistance-ui.js']) {
    const source = fs.readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');
    keys.push(...[...source.matchAll(/['"]((?:error|state|status|note|coupon|view|migration|piece|summary|export|controls|formula|ui|guide|inspect|diag|predict|audit|opt)\.[\w]+)['"]/g)].map(m => m[1]));
  }
  for (const key of keys) for (const language of ['es', 'en']) assert.ok(Object.hasOwn(dictionaries[language], key), language + ': ' + key);
});

test('literal page text and accessible labels cannot bypass the dictionaries', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const neutral = new Set(['Killflash · ALPHA TACTICAL', 'KILLFLASH', 'Killflash.', 'Español', 'English', 'mm', '3D', 'X', 'Z', 'Z ↑', '—', 'Killflash · ALPHA TACTICAL · v3.4.8']);
  // These live regions are translated by main.js according to the current job state.
  const liveRegions = /\bid="(?:status|model-state)"/;
  for (const [, tag, attrs, content] of html.matchAll(/<([a-z][\w-]*)([^>]*)>([^<>]+)</gi)) {
    const text = content.trim().replace(/\s+/g, ' ');
    if (!text || ['script', 'style'].includes(tag) || /\bdata-i18n=/.test(attrs) || liveRegions.test(attrs)) continue;
    assert.ok(neutral.has(text), 'Untranslated page text: ' + text);
  }
  for (const [, attrs] of html.matchAll(/<[a-z][\w-]*\s([^>]+)>/gi)) {
    for (const [, attribute, text] of attrs.matchAll(/\b(aria-label|alt|title|placeholder)="([^"]+)"/g)) {
      if (text === 'ALPHA TACTICAL') continue;
      const translations = attrs.match(/\bdata-i18n-attrs="([^"]+)"/)?.[1].split(' ') || [];
      assert.ok(translations.some(value => value.startsWith(attribute + ':')), 'Untranslated attribute: ' + text);
    }
  }
});

test('the language preference survives reloads and unavailable storage is tolerated', () => {
  const values = new Map(), storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(readLanguage(storage), 'es');
  setLanguage('en', storage); assert.equal(readLanguage(storage), 'en');
  assert.deepEqual([...values], [[LANGUAGE_KEY, 'en']]);
  const blocked = { getItem() { throw new Error('Blocked'); }, setItem() { throw new Error('Blocked'); } };
  assert.equal(readLanguage(blocked), 'es');
  assert.equal(setLanguage('en', blocked), 'en');
  assert.equal(readLanguage({ getItem: () => 'unknown' }), 'es');
  setLanguage('es');
});

test('formatted values and serialized validation errors use the selected language without changing field IDs', () => {
  assert.equal(formatNumber(39.8, 2, 'es'), '39,8');
  assert.equal(formatNumber(39.8, 2, 'en'), '39.8');
  let issue;
  try { validateConfig({ ...defaultsForMode('insert'), hexSize: 0 }); }
  catch (error) { issue = structuredClone({ code: error.code, fields: error.fields, params: error.params }); }
  assert.equal(issue.code, 'error.positive'); assert.deepEqual(issue.fields, ['hexSize']);
  assert.match(errorMessage(issue, 'es'), /mayor que cero/);
  assert.match(errorMessage(issue, 'en'), /greater than zero/);
  assert.deepEqual(issue.fields, ['hexSize']);
  assert.match(errorMessage({ code: 'error.import', cause: issue }, 'en'), /^Import failed: Clear hexagon/);
  assert.match(errorMessage({ code: 'error.import', cause: issue }, 'es'), /^No se pudo importar: Abertura/);
  assert.match(errorMessage(new Error('Untranslated kernel detail'), 'en'), /^The part could not be generated/);
  assert.match(translate('en', migrateConfig({ diameter: 40 }).notice.key), /internal insert/);
});

for (const mode of ['insert', 'outer', 'sleeve', 'slotted']) for (const shape of ['cylinder', 'cone']) {
  test(`ES/EN geometry, configuration and binary STL equivalence: ${mode}/${shape}`, () => {
    const input = JSON.parse(fs.readFileSync(new URL(`../examples/v2/${mode}_${shape}.json`, import.meta.url), 'utf8'));
    setLanguage('es'); const spanish = generateAssembly(wasm, input);
    setLanguage('en'); const english = generateAssembly(wasm, input);
    assert.deepEqual(english.parameters, spanish.parameters);
    assert.deepEqual(english.stats, spanish.stats);
    assert.equal(Object.hasOwn(english.parameters, 'language'), false);
    for (const kind of ['components', 'coupons']) for (let i = 0; i < spanish[kind].length; i++) {
      const a = spanish[kind][i], b = english[kind][i];
      assert.deepEqual(a.positions, b.positions); assert.deepEqual(a.indices, b.indices);
      assert.deepEqual(encodeSTL(a.positions, a.indices), encodeSTL(b.positions, b.indices));
    }
    const es = localizeModel(english, 'es'), en = localizeModel(english, 'en');
    assert.strictEqual(es.components[0].positions, en.components[0].positions);
    assert.strictEqual(en.parameters, english.parameters);
    assert.equal(english.components[0].label, undefined);
    assert.notEqual(es.components[0].label, en.components[0].label);
    assert.match(summaryLines(en, 'en').join(' '), /Total length|total length/);
    assert.match(packageNotes(english, 'conjunto', 'en'), /Coordinates in millimetres/);
    assert.match(packageNotes(english, 'probeta', 'es'), /Coordenadas en milímetros/);
    assert.match(en.couponDescription, /functional length/);
    assert.equal(getLanguage(), 'en');
    setLanguage('es');
  });
}
