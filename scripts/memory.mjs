import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { matrixDefaults } from '../src/matrix.js';
import { toEditorConfig } from '../src/io/config.js';
import { opticalInput, createOpticalAudit } from '../src/optics.js';

// Inspect the exported linear memory without changing the production loader.
// The capacity can grow at a high-water mark. It is not a count of live objects.
let memory;
const wasm = await Module({
  instantiateWasm(imports, ready) {
    const bytes = readFileSync(new URL(import.meta.resolve('manifold-3d/manifold.wasm')));
    const module = new WebAssembly.Module(bytes);
    const instance = new WebAssembly.Instance(module, imports);
    memory = Object.values(instance.exports).find(v => v instanceof WebAssembly.Memory);
    ready(instance, module);
    return instance.exports;
  },
});
wasm.setup();
const samples = [];
function record(step) {
  global.gc();
  const { heapUsed, rss } = process.memoryUsage();
  const mib = value => +(value / 1048576).toFixed(2);
  samples.push({ step, capacityMiB: mib(memory.buffer.byteLength), heapMiB: mib(heapUsed), rssMiB: mib(rss) });
}
const configs = [matrixDefaults(), ...['thread-cone-visor', 'cartridge-sleeve-retainer',
  'cartridge-slotted-visor', 'insert-cone'].map(name =>
  toEditorConfig(JSON.parse(readFileSync('examples/v5/' + name + '.json'))).config)];
function exercise(config, angle) {
  const model = generateAssembly(wasm, config);
  const audit = createOpticalAudit(wasm, opticalInput(model));
  try {
    const map = audit.measure({ angle, azimuth: 37 });
    assert.ok(map.net >= 0 && map.net <= map.angular);
    return model.stats.cells;
  } finally { audit.dispose(); }
}
record('initial');
const cells = exercise({ ...matrixDefaults(), diameter: 165, segments: 384 }, 9);
assert.ok(cells > 1800 && cells <= 2000);
record('dense ' + cells);
for (let i = 1; i <= 100; i++) {
  exercise(configs[(i - 1) % configs.length], i % 17);
  if (i % 10 === 0) record(i);
}
console.table(samples);
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/memory.json', JSON.stringify(samples, null, 2));
