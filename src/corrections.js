import { assess } from './prediction.js';
import { workerSlot } from './worker-slot.js';

// A batch has one deadline, including worker setup. Cancellation also
// detaches the callback for a late success or an interrupted kernel.
export function createCorrectionQueue(spawn, deadline = 25000) {
  const jobs = workerSlot(spawn, { timeoutMs: deadline });
  let timer;
  function cancel() {
    clearTimeout(timer);
    jobs.dispose();
  }
  function verify(error, choices, input, notify) {
    cancel();
    if (!choices.length) return;
    const finish = () => {
      cancel();
      error.checking = false;
      notify(error);
    };
    const pending = choices[Symbol.iterator]();
    function next() {
      for (const choice of pending) {
        const { result } = assess({ ...input, [choice.field]: choice.value });
        if (!result) continue;
        jobs.run({ parameters: result.p, checkOnly: true }, data => {
          if (data.ok && data.checkOnly) error.verified.push(choice);
          next();
        }, finish);
        return;
      }
      finish();
    }
    timer = setTimeout(finish, deadline);
    next();
  }
  return { cancel, verify };
}
