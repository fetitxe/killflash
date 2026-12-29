import { intersections } from './adapters/analysis.js';
import { checkAssembly, checkPairs } from './analysis/pairs.js';
export { assemblyFit } from './domain/resolution/fit.js';
export { auditTravel } from './analysis/travel.js';

export const auditPairs = (wasm, pieces, plan) => checkPairs(intersections(wasm), pieces, plan);
export const auditAssembly = (wasm, plan, model) => checkAssembly(intersections(wasm), plan, model);
