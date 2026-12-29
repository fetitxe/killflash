/** @import { Direction, Timeline } from './types.js' */

export const HISTORY_LIMIT = 100;

/** @template S,A @returns {Timeline<S,A>} */
export function emptyHistory() {
  return { past: [], future: [], group: undefined };
}

/** @template S,A @param {Timeline<S,A>} stack @param {S} state @param {A} action @param {string} [group]
 * @returns {Timeline<S,A>} */
export function record(stack, state, action, group) {
  if (group && group === stack.group) return stack;
  const past = [...stack.past, { state, action }];
  if (past.length > HISTORY_LIMIT) past.shift();
  return { past, future: [], group };
}

/** @template S,A @param {Timeline<S,A>} stack @param {Direction} direction @param {S} present */
export function move(stack, direction, present) {
  const undo = direction === 'undo';
  const from = undo ? stack.past : stack.future;
  const entry = from.at(-1);
  if (!entry) return;
  const rest = from.slice(0, -1);
  const added = [...(undo ? stack.future : stack.past), { state: present, action: entry.action }];
  return { state: entry.state, history: {
    past: undo ? rest : added, future: undo ? added : rest, group: undefined,
  } };
}
