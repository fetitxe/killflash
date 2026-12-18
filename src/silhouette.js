/** Presentation edges only. Input mesh coordinates and indices are never changed. */
export const FEATURE_ANGLE = 25;

export function createSilhouetteTopology(positions, indices) {
  const keys = Array.from({ length: positions.length / 3 }, (_, i) => positions.subarray(3 * i, 3 * i + 3).join(','));
  const edges = new Map(), threshold = Math.cos(FEATURE_ANGLE * Math.PI / 180);
  for (let t = 0; t < indices.length; t += 3) {
    const ids = [indices[t], indices[t + 1], indices[t + 2]];
    const [a, b, c] = ids.map(i => positions.subarray(i * 3, i * 3 + 3));
    const ab = Array.from(b, (v, k) => v - a[k]), ac = Array.from(c, (v, k) => v - a[k]);
    const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const length = Math.hypot(...n);
    if (!length) continue;
    for (let k = 0; k < 3; k++) n[k] /= length;
    for (let k = 0; k < 3; k++) {
      const i = ids[k], j = ids[(k + 1) % 3];
      const key = keys[i] < keys[j] ? `${keys[i]}|${keys[j]}` : `${keys[j]}|${keys[i]}`;
      const edge = edges.get(key);
      if (edge) edge.second = n;
      else edges.set(key, { i, j, first: n });
    }
  }
  const points = [], normals = [];
  for (const edge of edges.values()) {
    if (!edge.second) continue; // Boundary edges are already in EdgesGeometry.
    const dot = edge.first.reduce((s, v, k) => s + v * edge.second[k], 0);
    // Sharp edges are already drawn. Coplanar diagonals are never silhouettes.
    if (dot < threshold || dot > 1 - 1e-10) continue;
    points.push(...positions.subarray(3 * edge.i, 3 * edge.i + 3), ...positions.subarray(3 * edge.j, 3 * edge.j + 3));
    normals.push(...edge.first, ...edge.second);
  }
  return { points: new Float32Array(points), normals: new Float64Array(normals) };
}

/** Orthographic camera direction toward the viewer, in the untransformed mesh frame. */
export function writeSilhouette(topology, direction, output) {
  let count = 0;
  for (let i = 0; i < topology.points.length; i += 6) {
    const n = topology.normals;
    const a = n[i] * direction[0] + n[i + 1] * direction[1] + n[i + 2] * direction[2];
    const b = n[i + 3] * direction[0] + n[i + 4] * direction[1] + n[i + 5] * direction[2];
    if ((a > 1e-10) === (b > 1e-10)) continue;
    output.set(topology.points.subarray(i, i + 6), count * 6); count++;
  }
  return count * 2; // Number of line vertices, not triangles.
}
