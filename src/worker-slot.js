// One serial WASM worker. Reuse only after a complete response. A busy
// synchronous kernel cannot process a cancellation message, so terminate it.
export function workerSlot(spawn, { idleMs = 30000, maxJobs = 24, timeoutMs = 25000, release } = {}) {
  let task, active, timer, uses = 0, serial = 0, owner;
  function dispose() {
    clearTimeout(timer);
    if (task) {
      if (active || !release) task.terminate();
      else {
        task.onmessage = task.onerror = task.onmessageerror = null;
        try { release(task); } catch { task.terminate(); }
      }
    }
    active = task = owner = undefined;
    uses = 0;
  }
  function cancel() {
    if (active) dispose();
  }
  function run(payload, receive, failed, { model, more = () => false } = {}) {
    cancel();
    if (owner !== model) dispose();
    clearTimeout(timer);
    const fresh = !task;
    try { task ??= spawn(); }
    catch { failed('error.workerStart'); return; }
    owner = model;
    const current = task, id = ++serial;
    active = id;
    const fail = code => {
      if (current !== task || active !== id) return;
      dispose();
      failed(code);
    };
    current.onerror = event => {
      event?.preventDefault();
      fail('error.workerRun');
    };
    current.onmessageerror = () => fail('error.workerRun');
    current.onmessage = ({ data }) => {
      if (current !== task || active !== id || data.id !== id) return;
      if (!more(data)) {
        clearTimeout(timer);
        active = undefined;
        if (data.failed || data.ok === false || ++uses >= maxJobs) dispose();
        else {
          // Do not retain request callbacks or the returned model via closures.
          current.onmessage = current.onmessageerror = null;
          current.onerror = () => { if (task === current) dispose(); };
          timer = setTimeout(dispose, idleMs);
        }
      }
      receive(data);
    };
    timer = setTimeout(() => fail('error.timeout'), timeoutMs);
    try { current.postMessage({ ...payload, id, ...(fresh && model ? { model } : {}) }); }
    catch { fail('error.workerRun'); }
  }
  return { run, cancel, dispose };
}
