/** STL has no unit field. Positions use millimetres and nominal assembly axes. */
export function encodeSTL(positions, indices) {
  const buffer = new ArrayBuffer(84 + (indices.length / 3) * 50);
  const view = new DataView(buffer);
  new Uint8Array(buffer, 0, 80).set(new TextEncoder().encode('Killflash / ALPHA TACTICAL / millimetres / nominal coordinates / v2'));
  view.setUint32(80, indices.length / 3, true);
  let offset = 84;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => positions.subarray(indices[i + k] * 3, indices[i + k] * 3 + 3));
    const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n);
    for (const value of [...n.map(v => v / length), ...a, ...b, ...c]) { view.setFloat32(offset, value, true); offset += 4; }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return buffer;
}
