import { createSlot } from './application/session/jobs.js';

export function later(ms, callback) {
  const timer = setTimeout(callback, ms);
  return () => clearTimeout(timer);
}

export const workerSlot = (spawn, options) => createSlot(spawn, later, options);
