import fs from 'node:fs';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { encodeSTL } from '../src/io/stl.js';
import { encodeZIP } from '../src/zip.js';
import { localizeModel } from '../src/model-text.js';
import { serializeConfig, toEditorConfig } from '../src/io/config.js';
const wasm = await Module(); wasm.setup();
const outputDirectory = 'artifacts/examples/v5';
fs.mkdirSync(outputDirectory, { recursive: true });
const results = [];
const inputs = ['v2', 'v3', 'v4', 'v5'].flatMap(version => fs.readdirSync(`examples/${version}`)
  .filter(name => name.endsWith('.json')).map(name => ({ path: `examples/${version}/${name}`, stem: version + '_' + name.slice(0, -5) })));
for (const input of inputs) {
  const parameters = JSON.parse(fs.readFileSync(input.path, 'utf8'));
  const { config } = toEditorConfig(parameters);
  const model = localizeModel(generateAssembly(wasm, config), 'es'), stem = input.stem;
  const files = [];
  for (const [kind, pieces] of [['completo', model.components], ['probeta', model.coupons]]) for (const c of pieces) {
    const name = `${stem}_${kind}_${c.id}_mm.stl`, data = encodeSTL(c.positions, c.indices);
    fs.writeFileSync(`${outputDirectory}/${name}`, new Uint8Array(data)); files.push({ name, data });
  }
  files.push({ name: `${stem}.json`, data: JSON.stringify(serializeConfig(model.parameters), null, 2) }, { name: 'LEEME.txt', data: `${model.notes.join('\n')}\n${model.couponDescription}\nCoordenadas en mm. Piezas independientes, sin referencias auxiliares.\n` });
  fs.writeFileSync(`${outputDirectory}/${stem}.zip`, new Uint8Array(encodeZIP(files)));
  results.push({ example: stem, ...model.stats, components: model.components.map(c => ({ id: c.id, triangles: c.triangles, volume: c.volume })), coupon: model.couponDescription });
}
fs.writeFileSync(`${outputDirectory}/results.json`, JSON.stringify(results, null, 2) + '\n');
console.log(results.map(r => `${r.example}: ${r.cells} aberturas, ${r.totalLength} mm, ${r.components.length} componente(s)`).join('\n'));
