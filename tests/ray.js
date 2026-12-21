/** Independent ray through the final float32 triangles, not parameter metadata. */
export function rayX(piece, z, y = 0, angle = 0) {
  const hits = [];
  for (let t = 0; t < piece.indices.length; t += 3) {
    const v = [0, 1, 2].map(k => {
      const [x, y, z] = piece.positions.subarray(piece.indices[t + k] * 3, piece.indices[t + k] * 3 + 3);
      return [x * Math.cos(angle) + y * Math.sin(angle), -x * Math.sin(angle) + y * Math.cos(angle), z];
    });
    const a = v[1].map((n, k) => n - v[0][k]), b = v[2].map((n, k) => n - v[0][k]);
    const det = a[1] * b[2] - b[1] * a[2]; if (Math.abs(det) < 1e-10) continue;
    const u = ((y - v[0][1]) * b[2] - b[1] * (z - v[0][2])) / det;
    const w = (a[1] * (z - v[0][2]) - (y - v[0][1]) * a[2]) / det;
    if (u >= -1e-7 && w >= -1e-7 && u + w <= 1 + 1e-7) hits.push(v[0][0] + u * a[0] + w * b[0]);
  }
  return hits.filter(x => x > 0).sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 1e-4);
}
