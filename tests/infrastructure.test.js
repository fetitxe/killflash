import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { checkLayers } from '../scripts/architecture.mjs';
import { differences } from '../scripts/equivalence/compare.mjs';
import { accepts, header, readRequest } from '../src/application/protocol.js';
import { workerSlot } from '../src/worker-slot.js';
import { exportFile } from '../src/exports.js';
import { matrixDefaults } from '../src/matrix.js';
import { validateConfig, serializeConfig, toEditorConfig } from '../src/io/config.js';

test('layer checks reject aliases, cycles, worker URLs, dynamic imports and browser globals', t => {
  mkdirSync('artifacts', { recursive: true });
  const dir = mkdtempSync(resolve('artifacts', 'layer-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function put(name, text) {
    const file = resolve(dir, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  put('application/main.ts', 'import "../domain/a.js"');
  put('domain/a.ts', 'export * from "./b.js"');
  put('domain/b.ts', 'export const x = 1');
  put('ui/view.ts', 'export const title = "ok"');
  assert.deepEqual(checkLayers(dir).errors, []);
  put('adapters/native.js', '/** @import { X } from "../bridge.js" */\nexport const port = 1');
  put('bridge.js', 'export { x } from "./domain/b.js"');
  const bridge = checkLayers(dir).errors.join('\n');
  assert.match(bridge, /Forbidden dependency bridge.js/);
  assert.match(bridge, /Forwarding module bridge.js/);
  put('bridge.js', 'export const x = 1');
  put('adapters/native.js', '/** @type {import("../ui/view.js").View} */\nexport const port = 1');
  assert.match(checkLayers(dir).errors.join('\n'), /Forbidden dependency ui\/view.ts/);
  put('adapters/native.js', 'import "../domain/a.js"');
  assert.deepEqual(checkLayers(dir).errors, []);
  put('ui/view.ts', 'import "../domain/b.js"; import "../kernel/mesh.js"; window.innerHeight;');
  put('kernel/mesh.ts', 'export const mesh = {}');
  const viewErrors = checkLayers(dir).errors.join('\n');
  assert.match(viewErrors, /Forbidden dependency kernel\/mesh.ts/);
  assert.match(viewErrors, /Global window/);
  assert.doesNotMatch(viewErrors, /Forbidden dependency domain\/b.ts/);
  put('ui/view.ts', 'export const title = "ok"');
  put('domain/b.ts', [
    'import "./a.js"', 'import("@ui/view")', 'import("three")',
    'new URL("../worker.js", import.meta.url)', 'document.body', 'import(name)',
  ].join(';'));
  put('worker.js', '');
  const errors = checkLayers(dir, { baseUrl: dir, paths: { '@ui/*': ['ui/*'] } }).errors.join('\n');
  for (const match of ['Cycle', 'Forbidden dependency ui/view.ts', 'External dependency three',
    'Forbidden dependency worker.js', 'Global document', 'Unresolved dynamic dependency']) assert.ok(errors.includes(match), errors);
});

test('protocol separates assembly, proposal, optics, cancellation and stale jobs', () => {
  const gen = header('generate', 1, 21), check = header('check', 1, 21), optics = header('optics', 1, 21);
  const request = { ...gen, parameters: matrixDefaults() };
  assert.deepEqual(readRequest(request, 'geometry'), gen);
  assert.throws(() => readRequest({ ...request, checkOnly: true }, 'geometry'));
  assert.throws(() => readRequest({ ...request, protocol: 5 }, 'geometry'));
  assert.throws(() => readRequest(request, 'optics'));
  assert.throws(() => header('check', 1, NaN));
  const ok = { ...check, ok: true, checkOnly: true };
  assert.ok(accepts(check, ok));
  assert.ok(!accepts(gen, ok));
  assert.ok(!accepts(check, { ...ok, components: [] }));
  assert.ok(!accepts(optics, { ...optics, result: {}, samples: [] }));
  assert.ok(accepts(optics, { ...optics, failed: true }));
  assert.ok(!accepts(gen, { ...gen, ok: true, components: [], coupons: [] }));
  for (const patch of [{ protocol: 0 }, { revision: 20 }, { kind: 'check' }, { ok: true, checkOnly: true }]) {
    const task = { postMessage(data) { this.job = data; }, terminate() { this.closed = true; } };
    const slot = workerSlot(() => task, { kind: 'generate' });
    let accepted = null, failed = '';
    slot.run({ parameters: request.parameters }, value => { accepted = value; }, code => { failed = code; }, { revision: 21 });
    const receive = task.onmessage;
    receive({ data: { ...gen, id: 0 } });
    assert.equal(failed, '');
    receive({ data: { ...gen, ...patch } });
    assert.equal(failed, 'error.workerRun');
    assert.ok(task.closed);
    receive({ data: { ...gen, ok: false, error: { code: 'error.numeric' } } });
    assert.equal(accepted, null);
    assert.equal(exportFile(accepted, 'body', 'es'), null);
  }
});

test('only the exact expected archive bytes can account for the renamed identity', () => {
  const original = { models: { example: { files: { es: { type: 'application/zip', raw: 'old', updated: 'new' } } } } };
  const changed = structuredClone(original);
  changed.models.example.files.es.raw = 'new';
  assert.equal(differences(original, changed).length, 1);
  assert.deepEqual(differences(original, changed, { identity: true }), []);
  changed.models.example.files.es.raw = 'damaged';
  assert.equal(differences(original, changed, { identity: true }).length, 1);
  assert.equal(differences(changed, {}).length, 1);
  assert.equal(differences({}, changed).length, 1);
});

test('v1 with and without schema migrates to the same interior v5 with derived mark', () => {
  const input = { diameter: 43.8, clearance: 0.3, height: 6, mark: false, markDepth: 11 };
  const solve = data => validateConfig(toEditorConfig(data).config);
  const d = solve(input);
  const v5 = serializeConfig(d.p);
  assert.equal(v5.schemaVersion, 5);
  assert.equal(v5.mount.position, 'internal');
  assert.equal(d.fitEntrance, 43.5);
  assert.equal(v5.derived.mark, true);
  assert.ok(v5.derived.markDepth < 1);
  assert.deepEqual(v5, serializeConfig(solve({ ...input, schemaVersion: 1 }).p));
  assert.deepEqual(v5, serializeConfig(solve(v5).p));
});
