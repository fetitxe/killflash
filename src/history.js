import { emptyHistory, record, move } from './application/session/history.js';

// Compatibility API for history replay and callers outside the editor.
export function createHistory() {
  let stack = emptyHistory();
  return {
    finish() { stack = { ...stack, group: undefined }; },
    record(before, action, group) { stack = record(stack, before, action, group); },
    move(direction, present) {
      const next = move(stack, direction, present);
      if (next) stack = next.history;
      return next?.state;
    },
    get undo() { return stack.past.at(-1)?.action; },
    get redo() { return stack.future.at(-1)?.action; },
  };
}

export function shortcut(event) {
  if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)) return;
  const target = event.target;
  if (target.isContentEditable || target.matches?.('textarea,input[type=number],input[type=text],input:not([type])')) return;
  const key = event.key.toLowerCase();
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (key === 'y' && event.ctrlKey && !event.shiftKey) return 'redo';
}
