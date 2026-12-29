/** @typedef {{delete(): void}} Native */

// Each handle belongs to one scope. Borrowing an existing solid for a
// coupon does not transfer it or register another deletion.
export function nativeScope() {
  /** @type {Set<Native>} */
  const live = new Set();
  let closed = false;

  /** @template {Native} T @param {T} value @returns {T} */
  function own(value) {
    if (closed) throw new Error('Closed native scope');
    live.add(value);
    return value;
  }

  /** @param {unknown[]} [failures] */
  function dispose(failures = []) {
    if (closed) return;
    closed = true;
    const pending = Array.from(live);
    live.clear();
    const before = failures.length;
    while (pending.length) {
      try { pending.pop()?.delete(); }
      catch (error) { failures.push(error); }
    }
    if (failures.length > before)
      throw new AggregateError(failures, 'Native cleanup failed', { cause: failures[0] });
  }
  return { own, dispose };
}

/** @template T @param {(own: ReturnType<typeof nativeScope>['own']) => T} execute */
export function withResources(execute) {
  const { own, dispose } = nativeScope();
  /** @type {unknown[]} */
  const failures = [];
  try {
    return execute(own);
  } catch (error) {
    failures.push(error);
    throw error;
  } finally {
    dispose(failures);
  }
}

// A native result may outlive a short-lived vector. If deleting that vector
// fails, the result must be destroyed here because no caller can receive it.
/** @template {Native} V @template {Native} T @param {V} temp @param {(value: V) => T} convert */
export function convertNative(temp, convert) {
  /** @type {T | undefined} */
  let result;
  try {
    return withResources(own => (result = convert(own(temp))));
  } catch (error) {
    if (result) {
      const cleanup = nativeScope();
      cleanup.own(result);
      cleanup.dispose([error]);
    }
    throw error;
  }
}
