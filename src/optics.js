import { inspection } from './adapters/analysis.js';
import { opticalAudit } from './analysis/optics.js';
export { opticalInput, opticalOffset } from './analysis/rays.js';
export { throughCell } from './analysis/cells.js';

export const createOpticalAudit = (wasm, model) => opticalAudit(inspection(wasm), model);
