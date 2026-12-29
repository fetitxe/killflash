/** STL has no unit field. Positions use millimetres and nominal assembly axes. */
const header = Uint8Array.from(Array.from('Killflash / ALPHA TACTICAL / millimetres / nominal coordinates / v2',
  c => c.charCodeAt(0)));

/** @param {Float32Array} positions @param {Uint32Array} indices */
export function encodeSTL(positions, indices) {
  if (positions.length % 3 || indices.length % 3 || !indices.length)
    throw new RangeError('Invalid STL buffers');
  /** @param {number} offset */
  function vertexOffset(offset) {
    const index = indices[offset];
    if (index === undefined || index * 3 >= positions.length) throw new RangeError('Invalid STL index');
    return index * 3;
  }
  // vertexOffset() checks the full XYZ triple before accessing its coordinates.
  /** @param {number} i */
  const coord = i => /** @type {number} */ (positions[i]);
  const buffer = new ArrayBuffer(84 + (indices.length / 3) * 50);
  const view = new DataView(buffer);
  new Uint8Array(buffer, 0, 80).set(header);
  view.setUint32(80, indices.length / 3, true);
  let offset = 84;
  for (let i = 0; i < indices.length; i += 3) {
    const a = vertexOffset(i), b = vertexOffset(i + 1), c = vertexOffset(i + 2);
    // Load each coordinate once for both the normal and the binary record.
    const ax = coord(a), ay = coord(a + 1), az = coord(a + 2);
    const bx = coord(b), by = coord(b + 1), bz = coord(b + 2);
    const cx = coord(c), cy = coord(c + 1), cz = coord(c + 2);
    // Preserve the rounding of the old Float32Array edge vectors.
    const ux = Math.fround(bx - ax), uy = Math.fround(by - ay), uz = Math.fround(bz - az);
    const vx = Math.fround(cx - ax), vy = Math.fround(cy - ay), vz = Math.fround(cz - az);
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    view.setFloat32(offset, nx / length, true);
    view.setFloat32(offset + 4, ny / length, true);
    view.setFloat32(offset + 8, nz / length, true);
    view.setFloat32(offset + 12, ax, true);
    view.setFloat32(offset + 16, ay, true);
    view.setFloat32(offset + 20, az, true);
    view.setFloat32(offset + 24, bx, true);
    view.setFloat32(offset + 28, by, true);
    view.setFloat32(offset + 32, bz, true);
    view.setFloat32(offset + 36, cx, true);
    view.setFloat32(offset + 40, cy, true);
    view.setFloat32(offset + 44, cz, true);
    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }
  return buffer;
}
