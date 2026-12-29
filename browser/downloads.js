import { readFile } from 'node:fs/promises';
import { crc32 } from 'node:zlib';
import { encodeSTL } from '../src/io/stl.js';
import { expect } from './app.js';
import { serializeConfig } from '../src/io/config.js';

export async function download(page, kind) {
  const event = page.waitForEvent('download');
  await page.locator('[data-export="' + kind + '"]').click();
  const file = await event;
  const name = file.suggestedFilename();
  const data = await readFile(await file.path());
  await file.delete();
  return { name, data };
}

export function unpack({ name, data }) {
  expect(name).toMatch(/_mm\.zip$/);
  const files = new Map();
  let at = 0;
  while (data.readUInt32LE(at) === 0x04034b50) {
    expect(data.readUInt16LE(at + 8)).toBe(0);
    const start = at + 30;
    const end = start + data.readUInt16LE(at + 26);
    const key = data.toString('utf8', start, end);
    const first = end + data.readUInt16LE(at + 28);
    const bytes = data.subarray(first, first + data.readUInt32LE(at + 18));
    expect(bytes.length).toBe(data.readUInt32LE(at + 22));
    expect(crc32(bytes)).toBe(data.readUInt32LE(at + 14));
    expect(files.has(key)).toBe(false);
    files.set(key, bytes);
    at = first + bytes.length;
  }
  expect(data.readUInt32LE(at)).toBe(0x02014b50);
  expect(data.readUInt32LE(data.length - 22)).toBe(0x06054b50);
  expect(data.readUInt16LE(data.length - 12)).toBe(files.size);
  expect(data.readUInt32LE(data.length - 6)).toBe(at);
  return files;
}

export function checkSTL(data, piece) {
  expect(data.length).toBe(84 + piece.triangles * 50);
  expect(data.readUInt32LE(80)).toBe(piece.triangles);
  const expected = Buffer.from(encodeSTL(piece.positions, piece.indices));
  expect(data.equals(expected), piece.id + ' STL differs from the validated solid').toBe(true);
}

export async function verifyBundle(page, kind, pieces, parameters) {
  const file = await download(page, kind);
  const coupon = kind === 'coupon';
  const prefix = 'killflash_v5_' + parameters.mode + '_' + parameters.construction +
    (parameters.retention === 'threaded' ? '_threaded' : '') + (coupon ? '_probeta_mm' : '_conjunto_mm');
  if (coupon && pieces.length === 1) {
    expect(file.name).toBe(prefix + '_' + pieces[0].id + '.stl');
    checkSTL(file.data, pieces[0]);
    return;
  }
  expect(file.name).toBe(prefix + '.zip');
  const files = unpack(file);
  expect(files.size).toBe(pieces.length + 2);
  expect(files.get('LEEME.txt').length).toBeGreaterThan(0);
  expect(JSON.parse(files.get('configuracion_v5.json'))).toEqual(JSON.parse(JSON.stringify(serializeConfig(parameters))));
  for (const piece of pieces) checkSTL(files.get(prefix + '_' + piece.id + '.stl'), piece);
}

export function asFile(config) {
  return { name: 'model.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(config)) };
}
