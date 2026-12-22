import Module from 'manifold-3d';
import wasmURL from 'manifold-3d/manifold.wasm?url';
import { createOpticalAudit } from './optics.js';

self.onmessage = async ({ data: { model, options, chart } }) => {
  let audit;
  try {
    const wasm = await Module({ locateFile: name => name.endsWith('.wasm') ? wasmURL : name });
    wasm.setup();
    audit = createOpticalAudit(wasm, model);
    const result = audit.measure(options);
    if (model.travel && (options.radial || options.axial)) {
      result.centered = audit.measure({ angle: options.angle, azimuth: options.azimuth }, false).net;
    }
    self.postMessage({ result });
    if (chart) self.postMessage({ samples: audit.curve(options) });
  } catch {
    self.postMessage({ failed: true });
  } finally { audit?.dispose(); }
};
