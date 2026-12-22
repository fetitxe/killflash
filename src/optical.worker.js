import Module from 'manifold-3d';
import wasmURL from 'manifold-3d/manifold.wasm?url';
import { createOpticalAudit } from './optics.js';

let audit, travel;
self.onmessage = async ({ data: { id, model, options, chart, chartOnly, report, release } }) => {
  if (release) {
    try { audit?.dispose(); } finally { self.close(); }
    return;
  }
  try {
    if (model) {
      const wasm = await Module({ locateFile: name => name.endsWith('.wasm') ? wasmURL : name });
      wasm.setup();
      audit = createOpticalAudit(wasm, model);
      travel = model.travel;
    }
    if (!chartOnly) {
      const result = audit.measure(options, true, report);
      if (travel && (options.radial || options.axial)) {
        result.centered = audit.measure({ angle: options.angle, azimuth: options.azimuth }, false).net;
      }
      self.postMessage({ id, result });
    }
    if (chart) self.postMessage({ id, samples: audit.curve(options) });
  } catch {
    self.postMessage({ id, failed: true });
  }
};
