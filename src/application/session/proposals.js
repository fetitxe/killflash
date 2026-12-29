/** @import { Draft } from '../../domain/catalog-types.js' */
/** @import { Choice, Ports, Later } from './types.js' */
/** @import { createSlot } from './jobs.js' */

// Each batch has a single deadline. Results remain private until the batch
// completes, and cannot be appended to a diagnostic from a later edit.
/** @param {ReturnType<typeof createSlot<'check'>>} jobs @param {Ports['assess']} assess
 * @param {Later} later @param {number} deadline @returns {Ports['checks']} */
export function proposals(jobs, assess, later, deadline) {
  let batch = 0;
  /** @type {(() => void) | undefined} */
  let stop;
  function cancel() {
    batch++;
    stop?.();
    stop = undefined;
    jobs.dispose();
  }
  /** @param {Draft} input @param {readonly Choice[]} choices @param {number} revision
   * @param {(verified: readonly Choice[]) => void} done */
  function run(input, choices, revision, done) {
    cancel();
    const turn = batch;
    /** @type {Choice[]} */
    const verified = [];
    function finish() {
      if (turn !== batch) return;
      cancel();
      done(verified);
    }
    const pending = choices.values();
    function next() {
      if (turn !== batch) return;
      for (const choice of pending) {
        const { result } = assess({ ...input, [choice.field]: choice.value });
        if (!result) continue;
        jobs.run({ parameters: result.p, checkOnly: true }, data => {
          if (turn !== batch) return;
          if (data.ok && data.checkOnly) verified.push(choice);
          next();
        }, finish, { revision });
        return;
      }
      finish();
    }
    stop = later(deadline, finish);
    next();
  }
  return { run, cancel };
}
