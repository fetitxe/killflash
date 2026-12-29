import test from 'node:test';
import assert from 'node:assert/strict';
import { references } from '../scripts/reference.mjs';
import { backup, candidates, canonicalConfig, cleanName, copyName, nameKey, planRestore, readBackup } from '../src/io/library.js';
import { serializeConfig, validateConfig } from '../src/io/config.js';
import { matrixDefaults } from '../src/matrix.js';
import { renderThumbnail } from '../src/thumbnail.js';
import { prepareImport } from '../src/library-import.js';

const config = serializeConfig(validateConfig(matrixDefaults()).p);
const design = { id: 'a'.repeat(32), name: 'Óptica', createdAt: 1, updatedAt: 3, config };
const second = { ...design, id: 'b'.repeat(32), name: 'B' };
const file = records => JSON.parse(backup(records));
const single = { name: 'Uno', id: 'c'.repeat(32), now: 1 };

test('all supported mount combinations survive the portable library format', () => {
  const designs = [...references()].map(({ id, config }, i) => ({
    ...design, name: id, id: String(i).padStart(32, '0'), config: serializeConfig(validateConfig(config).p),
  }));
  assert.equal(designs.length, 90);
  assert.deepEqual(readBackup(file(designs)), JSON.parse(JSON.stringify(designs)));
  const input = file([{ ...design, thumbnail: 'not portable', token: 'private' }]);
  assert.deepEqual(Object.keys(input.designs[0]), ['id', 'name', 'createdAt', 'updatedAt', 'config']);
  input.designs[0].config.foreign = 'ignored';
  const [clean] = readBackup(input);
  assert.equal(clean.config.foreign, undefined);
  assert.deepEqual(canonicalConfig(clean.config), clean.config);
});

test('legacy import normalizes to public v5, rejects invalid files, versions and duplicate identities', () => {
  const [old] = readBackup({ diameter: 40, height: 8, wall: 0.6, rim: 1.2, hexSize: 3 }, single);
  assert.equal(old.config.schemaVersion, 5);
  assert.equal(old.config.mount.position, 'internal');
  for (const bad of [null, [], {}, file([]), { ...file([design]), version: 2 },
    file([design, design]), file([design, { ...second, name: ' óPTICA ' }]),
    file([design, { ...second, createdAt: 5 }]), file([{ ...design, id: 'x' }]),
    file([design, { ...second, config: { schemaVersion: 5 } }])]) {
    assert.throws(() => readBackup(bad, single));
  }
  for (const bad of [' ', 'x'.repeat(101), 'x\n', null]) assert.throws(() => cleanName(bad));
  assert.equal(nameKey(' Óptica '), nameKey('óptica'));
  assert.equal(copyName('a'.repeat(100), new Set(['a'.repeat(100)])).length, 100);
});

test('selective restore never overwrites an unrelated match or replaces one target twice', () => {
  const old = [design];
  const rows = candidates([design, second], old);
  assert.ok(rows.every(r => r.same));
  assert.equal(rows[1].replaceable, false);
  assert.deepEqual(planRestore(rows, ['skip', 'skip'], old, assert.fail, 8), []);
  const [copy] = planRestore(rows, ['copy', 'skip'], old, () => single.id, 8);
  assert.equal(copy.name, 'Óptica (2)');
  assert.equal(copy.id, single.id);
  for (const actions of [['add', 'skip'], ['skip', 'replace'], ['replace'], ['bad', 'skip']])
    assert.throws(() => planRestore(rows, actions, old, assert.fail, 8));
  const split = candidates([{ ...design, name: 'B' }], [design, second]);
  assert.equal(split[0].replaceable, false);
  const two = candidates([{ ...design, name: 'Q' }, { ...second, name: design.name }], old);
  assert.throws(() => planRestore(two, ['replace', 'replace'], old, assert.fail, 8));
  const [updated] = planRestore(two, ['skip', 'replace'], old, assert.fail, 8);
  assert.equal(updated.id, design.id);
  assert.equal(updated.createdAt, design.createdAt);
  assert.equal(updated.updatedAt, 8);
});

test('preview depth and occlusion are independent of triangle submission order', () => {
  const piece = z => ({ positions: [0, 0, z, 10, 0, z, 0, 10, z],
    indices: [0, 1, 2], color: z ? '#ff0000' : '#00ff00' });
  function render(parts) {
    const pixels = new Uint8ClampedArray(128 * 96 * 4);
    renderThumbnail(parts, 128, 96, pixels);
    return pixels;
  }
  const pixels = render([piece(0), piece(1)]);
  assert.deepEqual(pixels, render([piece(1), piece(0)]));
  for (const color of [0, 1]) assert.ok(pixels.some((v, i) => i % 4 === color && v > 0));
});

test('closing a running import terminates the worker and rejects the entire selection', async () => {
  let terminated = 0;
  const abort = new AbortController();
  const task = prepareImport([design, second], () => ({
    postMessage() { queueMicrotask(() => abort.abort()); }, terminate() { terminated++; },
  }), abort.signal, () => {});
  await assert.rejects(task, { name: 'AbortError' });
  assert.equal(terminated, 1);
  await assert.rejects(prepareImport([design], () => { throw new Error('disabled'); },
    new AbortController().signal, () => {}), { message: 'invalidModel' });
});
