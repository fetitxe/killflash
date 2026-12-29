import { ModelError } from '../domain/resolution/validation.js';

/** Independent checks on the exact float32 data exported to STL.
 * @param {Float32Array} positions @param {Uint32Array | number[]} indices */
export function validateMesh(positions, indices) {
  if (!positions.length || positions.length % 3 || indices.length % 3 || !indices.length) throw new ModelError('error.meshEmpty');
  if (!positions.every(Number.isFinite)) throw new ModelError('error.meshFinite');
  const vertices = positions.length / 3;
  // Face indices are complete triples. Coordinates are read only after the
  // three vertex indices have been checked, twins only after closure.
  /** @param {number} i */
  const vertexAt = i => /** @type {number} */ (indices[i]);
  /** @param {number} i */
  const coordinate = i => /** @type {number} */ (positions[i]);
  /** @type {Map<number, number>} */
  const edges = new Map();
  const opposite = new Int32Array(indices.length).fill(-1);
  /** @param {number} i */
  const next = i => i % 3 === 2 ? i - 2 : i + 1;
  let volume = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const x = vertexAt(t), y = vertexAt(t + 1), z = vertexAt(t + 2);
    if (x === y || y === z || z === x || !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) ||
        x < 0 || y < 0 || z < 0 || x >= vertices || y >= vertices || z >= vertices)
      throw new ModelError('error.triangleInvalid');
    // Keep the same determinant and summation order without allocating
    // vertex arrays, edge vectors or a Set for every triangle.
    const a = x * 3, b = y * 3, c = z * 3;
    const ax = coordinate(a), ay = coordinate(a + 1), az = coordinate(a + 2);
    const bx = coordinate(b), by = coordinate(b + 1), bz = coordinate(b + 2);
    const cx = coordinate(c), cy = coordinate(c + 1), cz = coordinate(c + 2);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) <= 1e-12)
      throw new ModelError('error.triangleDegenerate');
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
    for (let i = t; i < t + 3; i++) {
      const u = vertexAt(i), v = vertexAt(next(i));
      const key = Math.min(u, v) * vertices + Math.max(u, v);
      const other = edges.get(key);
      if (other === undefined) edges.set(key, i);
      else {
        if (opposite[other] !== -1 || indices[other] !== v) throw new ModelError('error.meshClosed');
        opposite[i] = other;
        opposite[other] = i;
      }
    }
  }
  if (opposite.includes(-1)) throw new ModelError('error.meshClosed');

  // Around each vertex, the outgoing half-edges must form exactly one
  // cycle. An edge-count check alone accepts two shells touching at a point.
  const seen = new Uint8Array(indices.length), used = new Uint8Array(vertices);
  for (let i = 0; i < indices.length; i++) {
    if (seen[i]) continue;
    if (used[vertexAt(i)]) throw new ModelError('error.meshConnected');
    used[vertexAt(i)] = 1;
    let j = i;
    do {
      seen[j] = 1;
      j = next(/** @type {number} */ (opposite[j]));
    } while (j !== i);
  }

  // Test connectivity across shared edges of faces, including all handles.
  const faces = indices.length / 3, stack = [0];
  seen.fill(0, 0, faces);
  seen[0] = 1;
  let count = 0;
  while (stack.length) {
    const t = 3 * /** @type {number} */ (stack.pop());
    count++;
    for (let i = t; i < t + 3; i++) {
      const face = Math.floor(/** @type {number} */ (opposite[i]) / 3);
      if (!seen[face]) { seen[face] = 1; stack.push(face); }
    }
  }
  if (count !== faces || used.includes(0) || !Number.isFinite(volume) || volume <= 0)
    throw new ModelError('error.meshConnected');
  return volume;
}
