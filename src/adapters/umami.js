/** @import { Usage } from '../application/public.js' */
import { usageEvents } from '../application/public.js';

export const WEBSITE_ID = '30a26dac-a732-45a4-aa40-129d2b02a03e';
const hostname = 'fetitxe.github.io';
const path = '/killflash/';

/** @param {{production:boolean, origin:string, pathname:string, disabled:boolean,
 * doNotTrack?: string|null, globalPrivacyControl?:boolean}} context */
export function publicPage(context) {
  return context.production && context.origin === 'https://' + hostname &&
    [path.slice(0, -1), path, path + 'index.html'].includes(context.pathname) &&
    !context.disabled && context.doNotTrack !== '1' && context.globalPrivacyControl !== true;
}

/** @typedef {{website:string, hostname:string, url:string, title:string, language:string, referrer:string}} Visit */
/** @typedef {Visit | Visit & Usage} Payload */
/** @typedef {(event:Payload) => unknown} Track */

/** @param {() => string} language */
export function channel(language) {
  /** @type {Payload[]} */
  const pending = [];
  /** @type {Track | undefined} */
  let track;
  let failed = false;

  /** @returns {Visit} */
  function visit() {
    return { website: WEBSITE_ID, hostname, url: path, title: 'Killflash · ALPHA WOLVES TACTICAL',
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
    send(visit());
    pending.splice(0).forEach(send);
  }
  const events = usageEvents(event => {
    if (failed) return;
    const payload = { ...visit(), ...event };
    if (track) send(payload);
    else if (pending.length < 32) pending.push(payload);
  });
  return { events, connect, disable, active: () => !failed };
}
