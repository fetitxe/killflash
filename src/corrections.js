import { assess } from './prediction.js';
import { workerSlot, later } from './worker-slot.js';
import { proposals } from './application/session/proposals.js';

export function createCorrectionQueue(spawn, deadline = 25000) {
  const jobs = workerSlot(spawn, { kind: 'check', timeoutMs: deadline });
  return proposals(jobs, assess, later, deadline);
}
