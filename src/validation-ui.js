import { t } from './i18n.js';
/** Present errors using field IDs supplied by validation, never parsed messages. */
export function createValidationFeedback(form, panel, status, actions) {
  function clear() {
    for (const input of form.querySelectorAll('[aria-invalid]')) {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-errormessage');
      const description = (input.getAttribute('aria-describedby') || '').split(' ').filter(id => id && id !== `error-${input.name}` && id !== 'status');
      if (description.length) input.setAttribute('aria-describedby', description.join(' '));
      else input.removeAttribute('aria-describedby');
    }
    form.querySelectorAll('.field-error').forEach(node => node.remove());
    actions.replaceChildren(); actions.hidden = true;
    panel.classList.remove('error');
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  }
  function focus(input) {
    let parent = input.parentElement;
    while (parent && parent !== form) { if (parent.tagName === 'DETAILS') parent.open = true; parent = parent.parentElement; }
    input.focus({ preventScroll: true });
    const wrapper = input.closest('[data-field]') || input;
    const settings = form.closest('.settings');
    if (settings && settings.scrollHeight > settings.clientHeight + 1) {
      const area = settings.getBoundingClientRect();
      const bounds = wrapper.getBoundingClientRect();
      if (bounds.top < area.top + 76 || bounds.bottom > area.bottom - 12)
        settings.scrollTop += bounds.top - area.top - Math.max(80, (area.height - bounds.height) / 2);
    }
    const rect = wrapper.getBoundingClientRect();
    const preview = document.getElementById('preview');
    const pinned = preview && getComputedStyle(preview).position === 'sticky' &&
      window.matchMedia('(max-width: 720px)').matches;
    const margin = pinned
      ? preview.offsetHeight + (parseFloat(getComputedStyle(preview).top) || 0) + 14
      : panel.classList.contains('error') && getComputedStyle(panel).position === 'sticky'
      ? (parseFloat(getComputedStyle(panel).top) || 0) + panel.offsetHeight + 16
      : (parseFloat(getComputedStyle(wrapper).scrollMarginTop) || 0) + 16;
    if (rect.top < margin || rect.bottom > window.innerHeight - 20) {
      window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - margin), behavior: 'instant' });
    }
  }
  function show(error, { focus: moveFocus = false, preferredField } = {}) {
    clear(); panel.classList.add('error');
    status.setAttribute('role', 'alert'); status.setAttribute('aria-live', 'assertive');
    status.textContent = error.message;
    const fields = [...new Set(Array.isArray(error.fields) ? error.fields : [])];
    if (fields.includes(preferredField)) fields.unshift(...fields.splice(fields.indexOf(preferredField), 1));
    const controls = fields.map(key => {
      const item = form.elements.namedItem(key);
      return item && !item.closest ? Array.from(item).find(input => input.checked) : item;
    }).filter(input => input && !input.disabled && !input.closest('[hidden]'));
    let remaining;
    for (const input of controls) {
      const message = document.createElement('p');
      message.id = `error-${input.name}`; message.className = 'field-error'; message.textContent = error.message;
      if (input === controls[0]) input.closest('[data-field]').append(message);
      const messageID = input === controls[0] ? message.id : 'status';
      input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-errormessage', messageID);
      input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), messageID].filter(Boolean).join(' '));
      const button = document.createElement('button'); button.type = 'button'; button.className = 'error-field';
      const label = input.closest('[data-field]').querySelector('[data-control-label]');
      button.textContent = t('controls.review', { field: label.textContent.trim() });
      if (controls.length > 2 && input === controls[1]) {
        remaining = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = t('controls.moreErrors', { count: controls.length - 1 });
        remaining.append(summary); actions.append(remaining);
      }
      button.addEventListener('click', () => {
        if (remaining) remaining.open = false;
        focus(input);
      });
      (remaining || actions).append(button);
    }
    actions.hidden = controls.length === 0;
    if (moveFocus) {
      if (controls.length) focus(controls[0]);
      else { status.focus({ preventScroll: true }); panel.scrollIntoView({ block: 'start' }); }
    }
  }
  return { clear, show, focus };
}
