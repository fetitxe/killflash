/** @import { Usage } from '../application/public.js' */
import { usageEvents } from '../application/public.js';

export const WEBSITE_ID = '30a26dac-a732-45a4-aa40-129d2b02a03e';
const hostname = 'fetitxe.github.io';
const path = '/killflash/';
/** @param {string} pathname */
function route(pathname) {
  for (const root of [path, path + 'es/']) {
    if ([root.slice(0, -1), root, root + 'index.html'].includes(pathname)) return root;
  }
  return undefined;
}

/** @param {{production:boolean, origin:string, pathname:string, disabled:boolean,
 * doNotTrack?: string|null, globalPrivacyControl?:boolean}} context */
export function publicPage(context) {
  return context.production && context.origin === 'https://' + hostname &&
    !!route(context.pathname) &&
    !context.disabled && context.doNotTrack !== '1' && context.globalPrivacyControl !== true;
}

/** @typedef {{website:string, hostname:string, url:string, title:string, language:string, referrer:string}} Visit */
/** @typedef {Visit | Visit & Usage} Payload */
/** @typedef {(event:Payload) => unknown} Track */

/** @param {() => string} language @param {() => string} [pathname] */
export function channel(language, pathname = () => path) {
  /** @type {Payload[]} */
  const pending = [];
  /** @type {Track | undefined} */
  let track;
  let failed = false;
  /** @type {Visit | undefined} */
  let arrival;

  /** @returns {Visit} */
  function visit() {
    return { website: WEBSITE_ID, hostname, url: route(pathname()) ?? path, title: 'Killflash · ALPHA WOLVES TACTICAL',
      language: language() === 'en' ? 'en' : 'es', referrer: '' };
  }
  /** @param {Payload} event */
  function send(event) {
    try { Promise.resolve(track?.(event)).catch(() => {}); } catch { /* Optional service. */ }
  }
  function disable() {
    failed = true;
    pending.length = 0;
  }
  /** @param {Track | undefined} transport */
  function connect(transport) {
    if (failed || track) return;
    if (typeof transport !== 'function') { disable(); return; }
    track = transport;
    send(arrival ?? visit());
    pending.splice(0).forEach(send);
  }
  const events = usageEvents(event => {
    if (failed) return;
    const payload = { ...visit(), ...event };
    if (track) send(payload);
    else if (pending.length < 32) pending.push(payload);
  });
  return { events, connect, disable, captureArrival() { arrival = visit(); }, active: () => !failed };
}
