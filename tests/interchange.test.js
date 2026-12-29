import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { toEditorConfig, serializeConfig, validateConfig } from '../src/io/config.js';
import { migrateLegacy } from '../src/io/legacy.js';
import { readV4 } from '../src/io/historical.js';
import { readV5 } from '../src/io/v5.js';
import { matrixDefaults } from '../src/matrix.js';
import { encodeSTL } from '../src/io/stl.js';
import { encodeZIP } from '../src/zip.js';
import { saveDownload } from '../src/adapters/download.js';
import { downloadEvent, usageEvents } from '../src/application/public.js';

const file = path => JSON.parse(readFileSync(path, 'utf8'));
const roundTrip = input => serializeConfig(validateConfig(toEditorConfig(input).config).p);

test('the historical reader preserves omitted, explicit zero and previous insert conventions', () => {
  for (const raw of [{}, { schemaVersion: 1 }]) {
    const config = migrateLegacy({ ...raw, mode: 'slotted', construction: 'visor', clearance: 0 }).config;
    assert.equal(config.mode, 'insert');
    assert.equal(config.construction, 'integral');
    assert.equal(config.clearance, 0);
    assert.equal(config.diameter, 40);
  }
  assert.equal(migrateLegacy({ schemaVersion: 2, mode: 'outer', construction: 'visor' }).config.construction, 'integral');
  assert.equal(migrateLegacy({ schemaVersion: 3, mode: 'outer', construction: 'visor' }).config.construction, 'visor');
  assert.throws(() => migrateLegacy({ schemaVersion: 3, mode: 'outer', construction: 'retainer', retainerHole: 20 }),
    { code: 'error.retainerLegacy' });
  assert.throws(() => toEditorConfig({}), { code: 'error.invalidConfig' });
});

test('v4 reads a fixed layout without adopting unrelated keys or mutating the input', () => {
  const raw = file('tests/fixtures/v4/captured_housing.json');
  const current = roundTrip(raw);
  delete raw.grid.gridStandOff;
  Object.assign(raw.grid, { mark: false, extra: 7 });
  const original = structuredClone(raw);
  const old = readV4(raw);
  assert.equal(old.gridStandOff, 0);
  assert.equal(old.mark, true);
  assert.ok(!Object.hasOwn(old, 'extra'));
  const upgraded = roundTrip(raw);
  assert.equal(upgraded.schemaVersion, 5);
  assert.equal(upgraded.calculation, current.calculation);
  assert.deepEqual(roundTrip(upgraded), upgraded);
  assert.deepEqual(raw, original);
  assert.throws(() => readV4({ ...raw, optic: [] }), { code: 'error.invalidConfig' });
});

test('the file boundary rejects flat v5 drafts and preserves calculated and nullable fields', () => {
  const p = matrixDefaults({ position: 'external', construction: 'visor' });
  assert.throws(() => toEditorConfig(p), { code: 'error.invalidConfig' });
  const original = serializeConfig(validateConfig(p).p);
  const raw = structuredClone(original);
  raw.derived = { mark: false, markHeight: 40, markDepth: 10 };
  raw.optic.lensRecess = null;
  raw.grid.height = 0;
  const draft = toEditorConfig(raw).config;
  assert.equal(draft.height, 0);
  assert.equal(draft.lensRecess, null);
  assert.throws(() => validateConfig(draft), e => e.fields.includes('height'));
  raw.grid.height = original.grid.height;
  assert.deepEqual(roundTrip(raw), original);
  delete raw.optic.lensRecess;
  assert.throws(() => readV5(raw), { code: 'error.invalidConfig' });
});

test('active v5 groups are complete even when individual dimensions have historical defaults', () => {
  for (const [options, group, key] of [
    [{ retention: 'threaded' }, 'thread', 'threadHand'],
    [{ retention: 'rings', oRingCount: 'two' }, 'fit', 'oRingSecondPosition'],
    [{ position: 'external', retention: 'sleeve' }, 'body', 'ribWidth'],
  ]) {
    const input = matrixDefaults(options);
    if (group === 'body') input.ribCount = 1;
    const raw = serializeConfig(validateConfig(input).p);
    assert.ok(Object.hasOwn(raw[group], key));
    delete raw[group][key];
    assert.throws(() => toEditorConfig(raw), { code: 'error.invalidConfig' });
  }
});

test('binary writers preserve UTF-8 byte lengths, CRC and local and central offsets', () => {
  const data = 'Abertura Ø40 mm · ángulo 0°', name = 'medición.txt';
  const zip = Buffer.from(encodeZIP([{ name, data }, { name: 'b', data: new Uint8Array([0, 255]) }]));
  const central = zip.readUInt32LE(zip.length - 6);
  const second = 30 + Buffer.byteLength(name) + Buffer.byteLength(data);
  assert.equal(zip.readUInt16LE(26), Buffer.byteLength(name));
  assert.equal(zip.readUInt32LE(18), Buffer.byteLength(data));
  assert.equal(zip.readUInt32LE(14), crc32(Buffer.from(data)));
  assert.equal(zip.readUInt32LE(second), 0x04034b50);
  assert.equal(zip.readUInt32LE(central), 0x02014b50);
  assert.equal(zip.readUInt32LE(central + 46 + Buffer.byteLength(name) + 42), second);
  assert.throws(() => encodeZIP([{ name, data }, { name, data }]), RangeError);
  assert.throws(() => encodeZIP([{ name: 'ñ'.repeat(32768), data }]), RangeError);
  const xyz = new Float32Array([0,0,0, 1,0,0, 0,1,0]);
  assert.throws(() => encodeSTL(xyz, new Uint32Array([0, 1, 3])), RangeError);
  assert.throws(() => encodeSTL(xyz, new Uint32Array([0, 1])), RangeError);
});

test('browser downloads release URLs if appending or clicking fails and defer release on success', () => {
  for (const failure of ['append', 'click', null]) {
    const log = [];
    let release;
    const action = name => {
      log.push(name);
      if (failure === name) throw new Error(name);
    };
    const anchor = { click: () => action('click'), remove: () => action('remove') };
    const host = { anchor: () => anchor, append: () => action('append'), createURL: () => 'blob:local',
      revoke: url => action(url), later: fn => { release = fn; } };
    const save = () => saveDownload({ name: 'pieza.stl', data: new ArrayBuffer(84), type: 'model/stl' }, host);
    if (failure) assert.throws(save, { message: failure });
    else {
      save();
      assert.equal(anchor.download, 'pieza.stl');
      assert.deepEqual(log, ['append', 'click', 'remove']);
      release();
    }
    assert.deepEqual(log.slice(-2), ['remove', 'blob:local']);
  }
});

test('only MIME, printable action and mode determine the public download event', () => {
  const events = [], usage = usageEvents(e => events.push(e));
  for (const [type, kind, format] of [['model/stl', 'retainer', 'stl'],
    ['application/zip', 'coupon', 'zip'], ['application/json', 'config', 'json']]) {
    const event = downloadEvent('outer', { type, kind, name: 'private.txt', data: 'secret' });
    usage.download(event);
    assert.deepEqual(events.at(-1), { name: 'download_started', data: { mode: 'outer', kind, format } });
  }
  assert.equal(events.length, 3);
});
