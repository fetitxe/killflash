import Module from 'manifold-3d';
import wasmURL from 'manifold-3d/manifold.wasm?url';
import { generateAssembly } from './assembly.js';
const kernel = Module({ locateFile: name => name.endsWith('.wasm') ? wasmURL : name }).then(wasm => { wasm.setup(); return wasm; });
self.onmessage = async ({ data }) => {
  try {
    const model = generateAssembly(await kernel, data.parameters);
    const buffers = [...model.components, ...model.coupons].flatMap(c => [c.positions.buffer, c.indices.buffer]);
    self.postMessage({ id: data.id, ok: true, ...model }, buffers);
  } catch (error) {
    self.postMessage({ id: data.id, ok: false, error: { code: error.code || 'error.generation', params: error.params || {}, fields: error.fields || [] } });
  }
};
