/** STL has no unit field. Positions use millimetres and nominal assembly axes. */
export function encodeSTL(positions, indices) {
  const buffer = new ArrayBuffer(84 + (indices.length / 3) * 50);
  const view = new DataView(buffer);
  new Uint8Array(buffer, 0, 80).set(new TextEncoder().encode('Killflash / ALPHA TACTICAL / millimetres / nominal coordinates / v2'));
  view.setUint32(80, indices.length / 3, true);
  let offset = 84;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    // Preserve the rounding of the old Float32Array edge vectors.
    const ux = Math.fround(positions[b] - positions[a]);
    const uy = Math.fround(positions[b + 1] - positions[a + 1]);
    const uz = Math.fround(positions[b + 2] - positions[a + 2]);
    const vx = Math.fround(positions[c] - positions[a]);
    const vy = Math.fround(positions[c + 1] - positions[a + 1]);
    const vz = Math.fround(positions[c + 2] - positions[a + 2]);
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    view.setFloat32(offset, nx / length, true);
    view.setFloat32(offset + 4, ny / length, true);
    view.setFloat32(offset + 8, nz / length, true);
    offset += 12;
    for (let j = i; j < i + 3; j++) {
      const vertex = indices[j] * 3;
      for (let k = 0; k < 3; k++, offset += 4) view.setFloat32(offset, positions[vertex + k], true);
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return buffer;
}
