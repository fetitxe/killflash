/** ZIP STORE (no compression), UTF-8 filenames, CRC32. No network dependency. */
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});

/** @typedef {{name:string, data:string | ArrayBuffer | Uint8Array}} Entry */
/** @typedef {(text:string) => Uint8Array} Utf8 */

/** @param {readonly Entry[]} files @param {Utf8} encode */
export function encodeZIP(files, encode) {
  if (files.length > 65535) throw new RangeError('ZIP entry count');
  const names = new Set();
  let offset = 0;
  const records = files.map(({ name, data }) => {
    const filename = encode(name);
    const bytes = typeof data === 'string' ? encode(data) : data instanceof ArrayBuffer ? new Uint8Array(data) : data;
    if (!filename.length || filename.length > 65535 || names.has(name))
      throw new RangeError('ZIP entry name');
    names.add(name);
    let crc = 0xffffffff;
    // Keep this hot loop indexed. Iterating STL payloads with for...of makes
    // the checksum disproportionately expensive on large assemblies.
    for (let i = 0; i < bytes.length; i++) {
      const byte = /** @type {number} */ (bytes[i]);
      crc = (crc >>> 8) ^ /** @type {number} */ (crcTable[(crc ^ byte) & 255]);
    }
    const record = { filename, bytes, crc: (crc ^ 0xffffffff) >>> 0, offset };
    offset += 30 + filename.length + bytes.length;
    return record;
  });
  const centralOffset = offset;
  const centralLength = records.reduce((n, f) => n + 46 + f.filename.length, 0);
  if (centralOffset + centralLength + 22 > 0xffffffff) throw new RangeError('ZIP32 size');
  const output = new Uint8Array(offset + centralLength + 22), view = new DataView(output.buffer);
  /** @param {number} at @param {number} n */
  const u16 = (at, n) => view.setUint16(at, n, true);
  /** @param {number} at @param {number} n */
  const u32 = (at, n) => view.setUint32(at, n, true);
  for (const f of records) {
    let at = f.offset;
    u32(at, 0x04034b50); u16(at + 4, 20); u16(at + 6, 0x800); u16(at + 12, 33);
    u32(at + 14, f.crc); u32(at + 18, f.bytes.length); u32(at + 22, f.bytes.length); u16(at + 26, f.filename.length);
    output.set(f.filename, at + 30); output.set(f.bytes, at + 30 + f.filename.length);
    at = offset;
    u32(at, 0x02014b50); u16(at + 4, 20); u16(at + 6, 20); u16(at + 8, 0x800); u16(at + 14, 33);
    u32(at + 16, f.crc); u32(at + 20, f.bytes.length); u32(at + 24, f.bytes.length); u16(at + 28, f.filename.length); u32(at + 42, f.offset);
    output.set(f.filename, at + 46); offset += 46 + f.filename.length;
  }
  u32(offset, 0x06054b50); u16(offset + 8, records.length); u16(offset + 10, records.length);
  u32(offset + 12, centralLength); u32(offset + 16, centralOffset);
  return output.buffer;
}
