import Module from 'manifold-3d';
import wasmURL from 'manifold-3d/manifold.wasm?url';
import { generateMesh } from './geometry.js';
const kernel = Module({ locateFile: name => name.endsWith('.wasm') ? wasmURL : name }).then(wasm => { wasm.setup(); return wasm; });
self.onmessage = async ({ data }) => {
  try {
    const mesh = generateMesh(await kernel, data.parameters);
    self.postMessage({ id: data.id, ok: true, ...mesh }, [mesh.positions.buffer, mesh.indices.buffer]);
  } catch (error) {
    self.postMessage({ id: data.id, ok: false, error: error.message || 'No se ha podido generar la pieza.' });
  }
};
