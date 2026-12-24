export const WEBSITE_ID = '30a26dac-a732-45a4-aa40-129d2b02a03e';
const SCRIPT_URL = 'https://cloud.umami.is/script.js';
const MODES = new Set(['insert', 'outer', 'sleeve', 'slotted']);
const DOWNLOADS = { body: ['stl'], sleeve: ['stl'], cartridge: ['stl'], retainer: ['stl'], assembly: ['zip'], coupon: ['stl', 'zip'], config: ['json'] };
const CATEGORIES = new Set(['configuration', 'geometry', 'timeout', 'worker', 'import']);

export function shouldTrack({ production, location, navigator = {} }) {
  if (!production || !location) return false;
  const url = new URL(location.href);
  return url.origin === 'https://fetitxe.github.io'
    && ['/killflash', '/killflash/', '/killflash/index.html'].includes(url.pathname)
    && !url.searchParams.getAll('analytics').includes('off')
    && navigator.doNotTrack !== '1' && navigator.globalPrivacyControl !== true;
}

/** Optional telemetry: no geometry, configuration values or persistent identifiers. */
export function createAnalytics({ win = globalThis.window, doc = globalThis.document, production = false, language = () => 'es' } = {}) {
  let enabled = false, ready = false, failed = false;
  const pending = [], generated = new Set(), errors = new Set();
  try { enabled = shouldTrack({ production, location: win?.location, navigator: win?.navigator }); } catch { /* Analytics is optional. */ }
  function payload(name, data) {
    const locale = language() === 'en' ? 'en' : 'es';
    return { website: WEBSITE_ID, hostname: 'fetitxe.github.io', url: '/killflash/',
      title: 'Killflash · ALPHA WOLVES TACTICAL', language: locale, referrer: '',
      ...(name ? { name, data } : {}) };
  }
  function send(event) {
    try { Promise.resolve(win.umami.track(event)).catch(() => {}); } catch { /* Never block generation or downloads. */ }
  }
  function record(name, data) {
    if (!enabled || failed) return;
    const event = payload(name, data);
    if (ready) send(event);
    else if (pending.length < 32) pending.push(event);
  }
  if (enabled) {
    try {
      const script = doc.createElement('script');
      script.defer = true; script.src = SCRIPT_URL;
      script.referrerPolicy = 'no-referrer';
      Object.assign(script.dataset, { websiteId: WEBSITE_ID, autoTrack: 'false',
        domains: 'fetitxe.github.io', excludeSearch: 'true', excludeHash: 'true', doNotTrack: 'true' });
      script.addEventListener('load', () => {
        if (ready || failed) return;
        ready = typeof win.umami?.track === 'function';
        if (!ready) { failed = true; pending.length = 0; return; }
        send(payload());
        pending.splice(0).forEach(send);
      }, { once: true });
      script.addEventListener('error', () => { failed = true; pending.length = 0; }, { once: true });
      doc.head.append(script);
    } catch { failed = true; pending.length = 0; }
  }
  return {
    generated(parameters, { initial = false } = {}) {
      if (!enabled || failed || !MODES.has(parameters?.mode)) return;
      // Deduplication stays in memory; no configuration or fingerprint is transmitted.
      const key = JSON.stringify(Object.keys(parameters).sort().map(key => [key, parameters[key]]));
      if (generated.has(key)) return;
      generated.add(key);
      record(initial ? 'model_initial' : 'model_generated', { mode: parameters.mode });
    },
    download({ mode, kind, format }) {
      if (MODES.has(mode) && Object.hasOwn(DOWNLOADS, kind) && DOWNLOADS[kind].includes(format)) record('download_started', { mode, kind, format });
    },
    error(category, mode) {
      if (!CATEGORIES.has(category) || !MODES.has(mode)) return;
      const key = category + ':' + mode;
      if (errors.has(key)) return;
      errors.add(key); record('generation_error', { mode, category });
    },
  };
}
