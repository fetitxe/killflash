import fs from 'node:fs';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { defaultsForMode } from '../src/config.js';
import { encodeSTL } from '../src/stl.js';
import { encodeZIP } from '../src/zip.js';
import { localizeModel } from '../src/model-text.js';
const wasm = await Module(); wasm.setup();
fs.mkdirSync('examples/v2', { recursive: true });
const outputDirectory = 'artifacts/examples/v2';
fs.mkdirSync(outputDirectory, { recursive: true });
const results = [];
for (const mode of ['insert', 'outer', 'sleeve', 'slotted']) for (const shape of ['cylinder', 'cone']) {
  const parameters = { ...defaultsForMode(mode), shape, diameterEnd: 38 };
  if (mode === 'insert') Object.assign(parameters, { mountLength: 12, opticalDiameter: 30, frameDepth: 1, chamfer: 0.4, stop: 'flange', stopPosition: 3 });
  if (mode === 'outer') Object.assign(parameters, { stop: 'shoulder', stopOpening: 32 });
  if (mode === 'sleeve') Object.assign(parameters, { sleeveLip: true, sleeveFrontGap: 4, stop: 'shoulder', stopOpening: 32 });
  if (mode === 'slotted') parameters.clampRecess = 0.5;
  const model = localizeModel(generateAssembly(wasm, parameters), 'es'), stem = `${mode}_${shape}`;
  fs.writeFileSync(`examples/v2/${stem}.json`, JSON.stringify(model.parameters, null, 2) + '\n');
  const files = [];
  for (const [kind, pieces] of [['completo', model.components], ['probeta', model.coupons]]) for (const c of pieces) {
    const name = `${stem}_${kind}_${c.id}_mm.stl`, data = encodeSTL(c.positions, c.indices);
    fs.writeFileSync(`${outputDirectory}/${name}`, new Uint8Array(data)); files.push({ name, data });
  }
  files.push({ name: `${stem}.json`, data: JSON.stringify(model.parameters, null, 2) }, { name: 'LEEME.txt', data: `${model.notes.join('\n')}\n${model.couponDescription}\nCoordenadas en mm. Piezas independientes, sin referencias auxiliares.\n` });
  fs.writeFileSync(`${outputDirectory}/${stem}.zip`, new Uint8Array(encodeZIP(files)));
  results.push({ example: stem, ...model.stats, components: model.components.map(c => ({ id: c.id, triangles: c.triangles, volume: c.volume })), coupon: model.couponDescription });
}
fs.writeFileSync(`${outputDirectory}/results.json`, JSON.stringify(results, null, 2) + '\n');
console.log(results.map(r => `${r.example}: ${r.cells} aberturas, ${r.totalLength} mm, ${r.components.length} componente(s)`).join('\n'));
