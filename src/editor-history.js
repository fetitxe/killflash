import { createHistory, shortcut } from './history.js';
import { t } from './i18n.js';
import { fieldPresentation } from './field-text.js';
import { FIELDS } from './controls.js';

export function setupHistory(form, capture, restore, focus) {
  const stack = createHistory();
  const buttons = { undo: document.getElementById('undo'), redo: document.getElementById('redo') };
  const inline = document.createElement('button');
  inline.type = 'button';
  inline.className = 'undo-change';

  function describe(action) {
    if (action.kind === 'import') return t('controls.historyImport');
    if (action.kind === 'reset') return t('controls.historyReset');
    if (action.kind === 'metric') return t('controls.metric');
    const field = fieldPresentation(FIELDS.find(f => f.key === action.field), action.context).label;
    return action.kind === 'correction' ? t('controls.historyCorrection', { field }) : field;
  }

  function refresh() {
    for (const [direction, button] of Object.entries(buttons)) {
      const action = stack[direction];
      button.disabled = !action;
      const label = t(direction === 'undo' ? 'controls.undo' : 'controls.redo');
      button.title = action ? label + ' · ' + describe(action) : label;
      button.setAttribute('aria-label', button.title);
    }
    const input = stack.undo?.numeric && form.elements[stack.undo.field];
    if (!input || input.disabled) { inline.remove(); return; }
    inline.textContent = t('predict.undo');
    inline.setAttribute('aria-controls', input.id);
    const row = input.closest('[data-field]');
    if (inline.parentNode !== row) row.append(inline);
  }

  function record(kind, field, numeric = false) {
    const before = capture();
    stack.record(before, { kind, field, numeric, context: before.parameters },
      numeric && kind === 'edit' ? field : undefined);
  }
  function move(direction, local = false) {
    if (!stack[direction]) return;
    const field = stack[direction].field;
    const button = buttons[direction];
    const hadFocus = button === document.activeElement;
    const active = form.contains(document.activeElement) ? document.activeElement : null;
    restore(stack.move(direction, capture()));
    refresh();
    if (local) focus(form.elements[field]);
    else if (hadFocus && button.disabled) buttons[direction === 'undo' ? 'redo' : 'undo'].focus({ preventScroll: true });
    else if (active) {
      const target = active.type === 'radio' ? form.querySelector('[name="' + active.name + '"]:checked')
        : active.id && document.getElementById(active.id);
      if (target && !target.disabled && !target.closest('[hidden]')) focus(target);
      else button.parentNode.querySelector(':enabled')?.focus();
    }
  }
  inline.addEventListener('click', () => move('undo', true));
  for (const [direction, button] of Object.entries(buttons))
    button.addEventListener('click', () => move(direction));
  document.addEventListener('keydown', event => {
    const direction = shortcut(event);
    if (!direction || !stack[direction]) return;
    event.preventDefault();
    move(direction);
  });
  form.addEventListener('focusout', stack.finish);
  form.addEventListener('submit', stack.finish);
  refresh();
  return { record, refresh, finish: stack.finish };
}
