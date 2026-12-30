// Run with the untouched reference tree as cwd. Only JSON and digests cross
// from the candidate. Never import implementation code from that tree.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import Module from 'manifold-3d';

const load = name => import(pathToFileURL(resolve('src', name + '.js')));
const io = ['v4.0.0', 'v4.1.0', 'v4.2.0'].includes(process.argv[3]) ? 'io/' : '';
const { toEditorConfig, validateConfig, serializeConfig } = await load(io + 'config');
const { generateAssembly } = await load('assembly');
const { encodeSTL } = await load(io + 'stl');
const wasm = await Module();
wasm.setup();
const exchanged = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const counts = { files: 0, assemblies: 0, stl: 0 };
for (const { id, data, stl } of exchanged) {
  const raw = JSON.parse(data);
  assert.equal(raw.schemaVersion, 5, id);
  const { config } = toEditorConfig(raw);
  const model = stl ? generateAssembly(wasm, config) : null;
  const parameters = model?.parameters ?? validateConfig(config).p;
  assert.equal(JSON.stringify(serializeConfig(parameters), null, 2), data, id + ' v5 round trip');
  counts.files++;
  if (!model) continue;
  const regenerated = [...model.components, ...model.coupons].map(piece =>
    createHash('sha256').update(new Uint8Array(encodeSTL(piece.positions, piece.indices))).digest('hex'));
  assert.deepEqual(regenerated, stl, id + ' regenerated STL');
  counts.assemblies++;
  counts.stl += stl.length;
}
assert.ok(counts.assemblies >= 96 && counts.stl >= 360);
writeFileSync('reopened.json', JSON.stringify(counts));
console.log('Reopened with v3.6.0', counts);
