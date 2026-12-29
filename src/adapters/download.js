/** @import { Download } from '../application/ports.js' */
/** @typedef {{href:string, download:string, click():void, remove():void}} Anchor */
/**
 * The browser may start reading a blob after click returns. Defer revocation
 * on success, but release failed preparations immediately.
 * @param {Download} file
 * @param {{createURL:(file:Download)=>string, revoke:(url:string)=>void,
 *   anchor:()=>Anchor, append:(anchor:Anchor)=>void, later:(callback:()=>void,ms:number)=>void}} host
 */
export function saveDownload(file, host) {
  const anchor = host.anchor();
  const url = host.createURL(file);
  let started = false;
  try {
    anchor.href = url;
    anchor.download = file.name;
    host.append(anchor);
    anchor.click();
    started = true;
  } finally {
    try { anchor.remove(); }
    finally {
      if (started) host.later(() => host.revoke(url), 10000);
      else host.revoke(url);
    }
  }
}
