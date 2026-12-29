/** @import { Kind, Reply, Request } from '../ports.js' */
/** @import { Later } from './types.js' */
import { header, accepts } from '../protocol.js';

/** @typedef {{ postMessage(data: object): void, terminate(): void,
 * onmessage: ((event: {data: unknown}) => void) | null,
 * onerror: ((event?: {preventDefault(): void}) => void) | null,
 * onmessageerror: (() => void) | null }} Channel */
/** @template {Kind} K @typedef {{ revision?: number, model?: object, more?: (data: Reply<K>) => boolean }} Routing */
/** @template {Kind} K @typedef {{ kind: K, idleMs?: number, maxJobs?: number, timeoutMs?: number,
 * release?: (task: Channel) => void }} Options */

const ignore = () => {};

// A channel owns one kernel, at most one active request, and one idle timer.
// Only a completed request may be reused. Interrupting WASM requires termination.
/** @template {Kind} K @param {() => Channel} spawn @param {Later} later @param {Options<K>} options */
export function createSlot(spawn, later, { kind, idleMs = 30000, maxJobs = 24, timeoutMs = 25000, release }) {
  /** @type {Channel | undefined} */
  let task;
  /** @type {object | undefined} */
  let owner;
  /** @type {() => void} */
  let stop = ignore;
  let active = 0, uses = 0, serial = 0;

  function dispose() {
    const current = task, busy = !!active;
    task = owner = undefined;
    active = uses = 0;
    stop();
    stop = ignore;
    if (!current) return;
    current.onmessage = current.onmessageerror = current.onerror = ignore;
    if (busy || !release) current.terminate();
    else {
      try { release(current); } catch { current.terminate(); }
    }
  }
  function cancel() {
    if (active) dispose();
  }
  /** @param {Omit<Request<K>, 'kind' | 'protocol' | 'revision' | 'id'>} payload @param {(data: Reply<K>) => void} receive
   * @param {(code: 'error.workerRun' | 'error.workerStart' | 'error.timeout') => void} failed
   * @param {Routing<K>} [routing] */
  function run(payload, receive, failed, { model, revision, more = () => false } = {}) {
    if (active || owner !== model) dispose();
    stop();
    const fresh = !task;
    try { task ??= spawn(); }
    catch { failed('error.workerStart'); return; }
    owner = model;
    const current = task, id = ++serial;
    const route = header(kind, id, revision ?? id);
    active = id;
    const ownsTurn = () => current === task && active === id && owner === model;
    /** @param {'error.workerRun' | 'error.timeout'} code */
    function fail(code) {
      if (!ownsTurn()) return;
      dispose();
      failed(code);
    }
    current.onerror = event => {
      event?.preventDefault();
      fail('error.workerRun');
    };
    current.onmessageerror = () => fail('error.workerRun');
    current.onmessage = ({ data }) => {
      if (!ownsTurn()) return;
      if (typeof data === 'object' && data && 'id' in data &&
          Number.isSafeInteger(data.id) && data.id !== id) return;
      if (!accepts(route, data)) { fail('error.workerRun'); return; }
      const result = /** @type {Reply<K>} */ (data);
      if (!more(result)) {
        stop();
        active = 0;
        if (('failed' in result && result.failed) || ('ok' in result && !result.ok) || ++uses >= maxJobs)
          dispose();
        else park(current, id);
      }
      receive(result);
    };
    stop = later(timeoutMs, () => fail('error.timeout'));
    try { current.postMessage({ ...payload, ...route, ...(fresh && model ? { model } : {}) }); }
    catch { fail('error.workerRun'); }
  }

  // Keep the idle callbacks outside run so they cannot retain its payload.
  /** @param {Channel} current @param {number} id */
  function park(current, id) {
    const expire = () => { if (!active && task === current && serial === id) dispose(); };
    current.onmessage = current.onmessageerror = null;
    current.onerror = expire;
    stop = later(idleMs, expire);
  }
  return { run, cancel, dispose };
}
