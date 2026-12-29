import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';

// The bundle has a second copy of the public record. Read it from the
// actual ZIP, independently of the application writer.
export function checkPackage(result, pieces, parameters, publicFile) {
  const zip = Buffer.from(result.data);
  const names = [], prefix = result.name.slice(0, -4);
  let offset = 0;
  while (zip.readUInt32LE(offset) === 0x04034b50) {
    assert.equal(zip.readUInt16LE(offset + 8), 0);
    const start = offset + 30;
    const end = start + zip.readUInt16LE(offset + 26);
    const name = zip.toString('utf8', start, end);
    const first = end + zip.readUInt16LE(offset + 28);
    const size = zip.readUInt32LE(offset + 18);
    const bytes = zip.subarray(first, first + size);
    assert.equal(bytes.length, size);
    assert.equal(crc32(bytes), zip.readUInt32LE(offset + 14));
    if (name.endsWith('.json')) assert.equal(bytes.toString('utf8'), publicFile);
    names.push(name);
    offset = first + size;
  }
  assert.equal(zip.readUInt32LE(offset), 0x02014b50);
  assert.deepEqual(names, [...pieces.map(piece => prefix + '_' + piece.id + '.stl'),
    'configuracion_v' + parameters.schemaVersion + '.json', 'LEEME.txt']);
}

// Simulate the published origin with no browser, network or real metrics.
// Assert the expected identity before comparing all other fields unchanged.
export function collectEvents(analytics, downloadEvent, model, files, current) {
  const events = [], callbacks = {};
  const win = { location: { href: 'https://fetitxe.github.io/killflash/?private=1#test' },
    navigator: {}, umami: { track: event => events.push(event) } };
  const doc = { createElement: () => ({ dataset: {}, addEventListener(key, fn) { callbacks[key] = fn; } }),
    head: { append(script) { assert.equal(script.dataset.autoTrack, 'false'); } } };
  let language = 'es';
  const client = analytics.createAnalytics({ win, doc, production: true, language: () => language });
  const { mode } = model.parameters;
  client.generated(model.parameters, { initial: true });
  callbacks.load();
  client.generated(model.parameters);
  client.generated({ ...model.parameters, height: model.parameters.height + 1 });
  for (const [key, file] of Object.entries(files)) {
    language = key.startsWith('en/') ? 'en' : 'es';
    client.download(downloadEvent(mode, file));
  }
  for (const category of ['configuration', 'geometry', 'timeout', 'worker', 'import']) {
    client.error(category, mode);
    client.error(category, mode);
  }
  assert.equal(events.length, 8 + Object.keys(files).length);
  return events.map(({ title, ...event }) => {
    assert.equal(title, current ? 'Killflash · ALPHA WOLVES TACTICAL' : 'Killflash · ALPHA TACTICAL');
    assert.equal(event.url, '/killflash/');
    assert.equal(event.referrer, '');
    return event;
  });
}
