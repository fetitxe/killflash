// Only editor data belongs in these checkpoints. In particular, do not
// retain meshes, validation objects, DOM nodes or workers in the history.
export function createHistory() {
  const past = [], future = [];
  let editing;
  function finish() { editing = undefined; }
  function record(before, action, group) {
    if (group && group === editing) return;
    editing = group;
    past.push({ state: before, action });
    if (past.length > 100) past.shift();
    future.length = 0;
  }
  function move(direction, present) {
    finish();
    const [from, to] = direction === 'undo' ? [past, future] : [future, past];
    const entry = from.pop();
    if (!entry) return;
    to.push({ state: present, action: entry.action });
    return entry.state;
  }
  return {
    record, move, finish,
    get undo() { return past.at(-1)?.action; },
    get redo() { return future.at(-1)?.action; },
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
