import { channel, publicPage, WEBSITE_ID } from './adapters/umami.js';
export { WEBSITE_ID };

const SCRIPT_URL = 'https://cloud.umami.is/script.js';

export function shouldTrack({ production, location, navigator = {} }) {
  if (!production || !location) return false;
  const url = new URL(location.href);
  return publicPage({ production, origin: url.origin, pathname: url.pathname,
    disabled: url.searchParams.getAll('analytics').includes('off'),
    doNotTrack: navigator.doNotTrack, globalPrivacyControl: navigator.globalPrivacyControl });
}

/** Only this adapter touches the browser or the remote script. */
export function createAnalytics({ win = globalThis.window, doc = globalThis.document, production = false, language = () => 'es' } = {}) {
  const sink = channel(language, () => new URL(win.location.href).pathname);
  try {
    if (shouldTrack({ production, location: win?.location, navigator: win?.navigator })) {
      sink.captureArrival();
      const script = doc.createElement('script');
      script.defer = true; script.src = SCRIPT_URL;
      script.referrerPolicy = 'no-referrer';
      Object.assign(script.dataset, { websiteId: WEBSITE_ID, autoTrack: 'false',
        domains: 'fetitxe.github.io', excludeSearch: 'true', excludeHash: 'true', doNotTrack: 'true' });
      script.addEventListener('load', () => {
        try { sink.connect(win.umami?.track?.bind(win.umami)); }
        catch { sink.disable(); }
      }, { once: true });
      script.addEventListener('error', sink.disable, { once: true });
      doc.head.append(script);
    } else sink.disable();
  } catch { sink.disable(); }
  return {
    generated(p, options) { if (sink.active()) sink.events.generated(p, options); },
    download(event) { if (sink.active()) sink.events.download(event); },
    error(category, mode) { if (sink.active()) sink.events.error(category, mode); },
  };
}
