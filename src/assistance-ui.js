import { t } from './i18n.js';
import { classifyNotes, functionalSummary, hintText, numberText } from './diagnostics.js';

const $ = id => document.getElementById(id);
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function createAssistance(form, inspector, focus) {
  let limits = [];
  const hint = element('p', '', 'limit-hint');
  hint.id = 'active-limit';
  let target;
  function refresh() {
    if (target && hint.isConnected) {
      const ids = (target.getAttribute('aria-describedby') || '').split(' ').filter(id => id && id !== hint.id);
      if (ids.length) target.setAttribute('aria-describedby', ids.join(' '));
      else target.removeAttribute('aria-describedby');
    }
    hint.remove();
    target = document.activeElement;
    if (!form.contains(target) || !target.matches('input[type=number]') || target.disabled) return;
    const text = hintText(limits, target.name);
    if (!text || target.hasAttribute('aria-invalid')) return;
    hint.textContent = text;
    target.closest('[data-field]').append(hint);
    target.setAttribute('aria-describedby', [target.getAttribute('aria-describedby'), hint.id].filter(Boolean).join(' '));
  }
  form.addEventListener('focusin', refresh);
  form.addEventListener('focusout', () => queueMicrotask(refresh));

  function compare(diagnostic, fields) {
    refresh();
    if (!diagnostic.field) return;
    const container = $('comparison');
    const { actual, bound, current, limit, difference, name } = diagnostic;
    const lo = Math.min(0, actual, bound), hi = Math.max(0, actual, bound);
    const x = value => hi === lo ? 0 : (value - lo) / (hi - lo) * 100;
    const row = (key, text, value) => {
      const line = element('div', '', 'comparison-row');
      const track = element('div', '', 'comparison-track');
      track.setAttribute('aria-hidden', 'true');
      track.style.setProperty('--extent', Math.abs(x(value) - x(0)) + '%');
      track.style.setProperty('--origin', Math.min(x(0), x(value)) + '%');
      track.style.setProperty('--bound', x(bound) + '%');
      line.append(element('span', t(key)), track, element('strong', text));
      return line;
    };
    const controls = element('div', '', 'comparison-links');
    for (const key of new Set([diagnostic.field, ...fields])) {
      const input = form.elements.namedItem(key);
      if (!input?.closest || input.disabled || input.closest('[hidden]')) continue;
      const label = input.closest('[data-field]').querySelector('[data-control-label]').textContent;
      const button = element('button', label);
      button.type = 'button';
      button.setAttribute('aria-controls', input.id);
      button.setAttribute('aria-label', t('guide.edit', { label }));
      button.addEventListener('click', () => {
        $('preview').classList.remove('enlarged');
        focus(input);
      });
      controls.append(button);
    }
    container.replaceChildren(element('span', t('diag.draft'), 'comparison-kicker'),
      element('strong', name), row('diag.now', current, actual), row('diag.limit', limit, bound),
      element('p', difference, 'comparison-delta'), element('p', diagnostic.reason, 'comparison-reason'), controls);
    inspector.compare();
  }

  function summary(model) {
    const { warning, info } = classifyNotes(model);
    const notice = $('model-warnings');
    notice.hidden = !warning.length;
    notice.replaceChildren(element('strong', t('diag.warning')), ...warning.map(text => element('p', text)));
    $('model-notes').replaceChildren(...(info.length
      ? [element('strong', t('diag.info') + ' '), document.createTextNode(info.join(' '))] : []));
    const buttons = functionalSummary(model).map(({ id, key, value }) => {
      const button = element('button');
      button.type = 'button';
      const text = numberText(value) + ' mm';
      button.setAttribute('aria-label', t('diag.complete', { name: t(key) + ' · ' + text }));
      button.append(element('span', t(key)), element('strong', text));
      button.addEventListener('click', () => {
        const kind = $('preview-kind');
        if (kind.value === 'coupon') {
          kind.selectedIndex = 0;
          kind.dispatchEvent(new Event('change'));
        }
        inspector.select(id);
      });
      return button;
    });
    $('functional-summary').replaceChildren(...buttons);
  }
  function invalidate() {
    limits = [];
    refresh();
    $('functional-summary').replaceChildren();
    $('model-warnings').hidden = true;
    $('model-notes').replaceChildren();
  }
  return { compare, summary, refresh, invalidate, setLimits(next) { limits = next; refresh(); } };
}
