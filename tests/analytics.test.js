import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnalytics, shouldTrack, WEBSITE_ID } from '../src/analytics.js';

const location = href => ({ href });
function fixture(options = {}) {
  const events = [], scripts = [], handlers = {};
  const win = { location: location('https://fetitxe.github.io/killflash/?private=secret#measurements'), navigator: {}, ...options.win };
  const doc = { createElement: () => ({ dataset: {}, addEventListener(name, fn) { handlers[name] = fn; } }),
    head: { append(script) { scripts.push(script); } } };
  let language = options.initialLanguage ?? 'es';
  const analytics = createAnalytics({ win, doc, production: true, language: () => language, ...options });
  return { analytics, events, scripts, win, handlers,
    language: value => { language = value; },
    load(track = payload => { events.push(payload); }) { win.umami = { track }; handlers.load?.(); } };
}
const parameters = { mode: 'insert', diameter: 40, height: 8, markDepth: 0.25 };

test('tracking is restricted to the production app and respects exclusions', () => {
  const publicSite = { production: true, location: location('https://fetitxe.github.io/killflash/') };
  assert.equal(shouldTrack(publicSite), true);
  for (const href of ['http://127.0.0.1:4175/hexa/', 'http://localhost:5173/killflash/', 'https://example.com/killflash/',
    'https://fetitxe.github.io/another-app/', 'https://fetitxe.github.io/killflash-copy/', 'https://fetitxe.github.io/killflash/?analytics=off']) {
    assert.equal(shouldTrack({ ...publicSite, location: location(href) }), false, href);
  }
  assert.equal(shouldTrack({ ...publicSite, production: false }), false);
  assert.equal(shouldTrack({ ...publicSite, navigator: { doNotTrack: '1' } }), false);
  assert.equal(shouldTrack({ ...publicSite, navigator: { globalPrivacyControl: true } }), false);
  for (const options of [{ production: false }, { win: { location: location('http://127.0.0.1:4175/hexa/') } },
    { win: { location: publicSite.location, navigator: { globalPrivacyControl: true } } }]) {
    const f = fixture(options);
    f.analytics.generated(parameters); f.analytics.error('geometry', 'insert');
    f.analytics.download({ mode: 'insert', kind: 'body', format: 'stl' });
    assert.deepEqual(f.scripts, []); assert.deepEqual(f.events, []);
  }
});

test('the assigned tracker sends one pageview and flushes events after loading', () => {
  const f = fixture(), script = f.scripts[0];
  assert.equal(script.src, 'https://cloud.umami.is/script.js');
  assert.equal(script.dataset.websiteId, WEBSITE_ID);
  assert.equal(script.dataset.autoTrack, 'false');
  assert.equal(script.referrerPolicy, 'no-referrer');
  f.analytics.generated(parameters, { initial: true });
  f.language('en');
  f.analytics.download({ mode: 'insert', kind: 'body', format: 'stl' });
  assert.equal(f.events.length, 0);
  f.load(); f.handlers.load();
  assert.deepEqual(f.events.map(e => e.name || 'pageview'), ['pageview', 'model_initial', 'download_started']);
  assert.equal(f.events[1].language, 'es'); assert.equal(f.events[2].language, 'en');
  for (const event of f.events) {
    assert.equal(event.url, '/killflash/'); assert.equal(event.referrer, '');
    assert.equal(event.website, WEBSITE_ID);
    assert.equal(JSON.stringify(event).includes('secret'), false);
    assert.equal(JSON.stringify(event).includes('measurements'), false);
  }
});

test('a late script records the landing route once and attributes queued events to their own pages', () => {
  const f = fixture({ initialLanguage: 'en' });
  f.win.location.href = 'https://fetitxe.github.io/killflash/es/index.html?private=42#design';
  f.language('es');
  f.analytics.download({ mode: 'outer', kind: 'body', format: 'stl' });
  f.win.location.href = 'https://fetitxe.github.io/killflash/';
  f.language('en');
  f.load();
  f.handlers.load();
  assert.deepEqual(f.events.map(e => [e.name ?? 'visit', e.url, e.language, e.referrer]), [
    ['visit', '/killflash/', 'en', ''], ['download_started', '/killflash/es/', 'es', ''],
  ]);
});

test('initial and edited models are counted separately with local configuration deduplication', () => {
  const f = fixture(); f.load();
  f.analytics.generated(parameters, { initial: true });
  f.analytics.generated({ height: 8, markDepth: 0.25, diameter: 40, mode: 'insert' });
  const edited = { ...parameters, height: 9 };
  f.analytics.generated(edited); f.analytics.generated(edited);
  f.analytics.generated(parameters);
  f.analytics.generated({ ...parameters, mode: 'untrusted' });
  assert.deepEqual(f.events.slice(1).map(e => [e.name, e.data]), [
    ['model_initial', { mode: 'insert' }], ['model_generated', { mode: 'insert' }],
  ]);
  assert.deepEqual(edited, { ...parameters, height: 9 });
  assert.equal(JSON.stringify(f.events).includes('diameter'), false);
  assert.equal(JSON.stringify(f.events).includes('markDepth'), false);
});

test('downloads distinguish each export and reject unexpected values or extra data', () => {
  const f = fixture(); f.load();
  for (const [kind, format] of [['body', 'stl'], ['sleeve', 'stl'], ['assembly', 'zip'], ['coupon', 'stl'], ['coupon', 'zip'], ['config', 'json']]) {
    f.analytics.download({ mode: 'sleeve', kind, format, filename: 'private.json', parameters });
  }
  const validCount = f.events.length;
  for (const bad of [{ mode: 'unknown', kind: 'body', format: 'stl' }, { mode: 'insert', kind: 'assembly', format: 'stl' },
    { mode: 'insert', kind: 'toString', format: 'stl' }, { mode: 'insert', kind: 'private.json', format: 'json' }]) f.analytics.download(bad);
  assert.equal(f.events.length, validCount);
  assert.equal(validCount, 7);
  for (const event of f.events.slice(1)) assert.deepEqual(Object.keys(event.data).sort(), ['format', 'kind', 'mode']);
  assert.equal(JSON.stringify(f.events).includes('private.json'), false);
});

test('error categories are deduplicated per mounting type and contain no messages or dimensions', () => {
  const f = fixture(); f.load();
  f.analytics.error('configuration', 'insert'); f.analytics.error('configuration', 'insert');
  f.analytics.error('configuration', 'sleeve'); f.analytics.error('timeout', 'insert');
  f.analytics.error('Diameter 40 is invalid', 'insert');
  assert.deepEqual(f.events.slice(1).map(e => e.data), [
    { mode: 'insert', category: 'configuration' }, { mode: 'sleeve', category: 'configuration' }, { mode: 'insert', category: 'timeout' },
  ]);
});

test('blocked, missing or rejected analytics never throw or create unhandled rejections', async () => {
  const blocked = fixture(); blocked.analytics.generated(parameters); blocked.handlers.error();
  blocked.load(); blocked.analytics.download({ mode: 'insert', kind: 'body', format: 'stl' });
  assert.deepEqual(blocked.events, []);
  const missing = fixture(); missing.handlers.load(); missing.analytics.generated(parameters);
  assert.deepEqual(missing.events, []);
  for (const track of [() => { throw new Error('Blocked'); }, () => Promise.reject(new Error('Offline'))]) {
    const f = fixture();
    assert.doesNotThrow(() => { f.load(track); f.analytics.generated(parameters); f.analytics.download({ mode: 'insert', kind: 'body', format: 'stl' }); });
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.doesNotThrow(() => createAnalytics({ production: true, win: {} }));
  assert.doesNotThrow(() => createAnalytics({ production: true, win: { location: location('https://fetitxe.github.io/killflash/') }, doc: {} }));
});

test('events waiting for a slow or unavailable script have a bounded memory queue', () => {
  const f = fixture();
  for (let i = 0; i < 100; i++) f.analytics.download({ mode: 'insert', kind: 'body', format: 'stl' });
  f.load(); assert.equal(f.events.length, 33);
});
