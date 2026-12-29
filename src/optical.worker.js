import Module from 'manifold-3d';
import wasmURL from 'manifold-3d/manifold.wasm?url';
import { createOpticalAudit } from './optics.js';
import { readRequest, PROTOCOL } from './application/protocol.js';

let audit, travel;
self.onmessage = ({ data }) => {
  if (data.release && data.protocol === PROTOCOL) {
    try { audit?.dispose(); } finally { self.close(); }
    return;
  }
  return project(data, readRequest(data, 'optics'));
};

async function project({ model, options, chart, chartOnly, report }, job) {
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
      self.postMessage({ ...job, result });
    }
    if (chart) self.postMessage({ ...job, samples: audit.curve(options) });
  } catch {
    self.postMessage({ ...job, failed: true });
  }
}
