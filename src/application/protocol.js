/** @import { Header, Kind } from './ports.js' */
export const PROTOCOL = 1;

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function record(value) {
  return typeof value === 'object' && value !== null;
}

/** @param {Kind} kind @param {number} id @param {number} revision @returns {Header} */
export function header(kind, id, revision) {
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(revision) || revision < 0 ||
      !['generate', 'check', 'optics'].includes(kind)) throw new TypeError('Invalid job');
  return { protocol: PROTOCOL, kind, id, revision };
}

/**
 * Copy only routing data. Echoing the request would copy input buffers back.
 * @param {unknown} data
 * @param {'geometry' | 'optics'} channel
 * @returns {Header}
 */
export function readRequest(data, channel) {
  if (!record(data) || data.protocol !== PROTOCOL || typeof data.id !== 'number' ||
      typeof data.revision !== 'number') throw new TypeError('Incompatible worker');
  const kind = channel === 'optics' ? 'optics' : data.checkOnly === true ? 'check' : 'generate';
  if (data.kind !== kind || !record(kind === 'optics' ? data.options : data.parameters))
    throw new TypeError('Invalid payload');
  return header(kind, data.id, data.revision);
}

/** @param {unknown} parts */
function meshes(parts) {
  return Array.isArray(parts) && parts.length > 0 && parts.every(p =>
    record(p) && p.positions instanceof Float32Array && p.indices instanceof Uint32Array &&
    p.positions.length > 0 && p.positions.length % 3 === 0 && p.indices.length > 0 &&
    p.indices.length % 3 === 0 && p.triangles === p.indices.length / 3 &&
    typeof p.volume === 'number' && p.volume > 0 && Number.isFinite(p.volume));
}

/**
 * Transport guard only. Topology and dimensions are checked by the generator.
 * @param {Header} expected
 * @param {unknown} data
 */
export function accepts(expected, data) {
  if (!record(data) || data.protocol !== PROTOCOL || data.id !== expected.id ||
      data.kind !== expected.kind || data.revision !== expected.revision) return false;
  if (expected.kind === 'optics') {
    if (data.failed === true) return !('result' in data || 'samples' in data);
    return record(data.result) && !('samples' in data) || Array.isArray(data.samples) && !('result' in data);
  }
  if (data.ok === false) return record(data.error) && typeof data.error.code === 'string';
  if (data.ok !== true) return false;
  if (expected.kind === 'check') return data.checkOnly === true && !('components' in data || 'coupons' in data);
  return !('checkOnly' in data) && record(data.parameters) && record(data.stats) &&
    record(data.dimensions) && record(data.audit) && record(data.grid) &&
    meshes(data.components) && meshes(data.coupons);
}
