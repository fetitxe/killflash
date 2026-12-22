import { t, getLanguage } from './i18n.js';
import { fieldUnit } from './field-text.js';
import { pairResult } from './assembly-view.js';
import { predictField } from './prediction.js';
import { classifyNotes, functionalSummary, hintText, numberText } from './diagnostics.js';

const $ = id => document.getElementById(id);
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function createAssistance(form, inspector, focus, apply) {
  let draft;
  const cache = new Map();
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
    if (!draft?.result || target.hasAttribute('aria-invalid')) return;
    if (!cache.has(target.name)) cache.set(target.name, predictField(draft, target.name));
    const text = hintText(cache.get(target.name), target.name);
    if (!text) return;
    hint.textContent = text;
    target.closest('[data-field]').append(hint);
    target.setAttribute('aria-describedby', [target.getAttribute('aria-describedby'), hint.id].filter(Boolean).join(' '));
  }
  form.addEventListener('focusin', refresh);
  form.addEventListener('focusout', () => queueMicrotask(refresh));

  function corrections(error) {
    for (const root of [$('comparison'), $('error-fields')]) {
      const box = root.querySelector('.corrections');
      if (!box) continue;
      box.replaceChildren();
      const choices = error.verified || [];
      box.hidden = !choices.length && !error.checking;
      if (box.hidden) continue;
      box.append(element('strong', t(choices.length ? 'predict.choose' : 'predict.checking')));
      for (const { field, value } of choices) {
        const input = form.elements[field];
        const label = input.closest('[data-field]').querySelector('[data-control-label]').textContent;
        const unit = fieldUnit(field);
        const amount = new Intl.NumberFormat(getLanguage(), { maximumSignificantDigits: 17 }).format(value);
        const button = element('button');
        button.type = 'button';
        button.append(element('span', label), element('b', '→ ' + amount + (unit ? ' ' + t('unit.' + unit) : '')));
        button.addEventListener('click', () => apply(error, field, value));
        box.append(button);
      }
    }
  }
  function compare(diagnostic, fields, error) {
    refresh();
    const options = () => {
      const box = element('div', '', 'corrections');
      box.setAttribute('aria-live', 'polite');
      return box;
    };
    $('error-fields').prepend(options());
    if (!diagnostic.field) { corrections(error); return; }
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
      element('strong', name), row('diag.now', current, actual), row(diagnostic.caption, limit, bound),
      element('p', difference, 'comparison-delta'), element('p', diagnostic.reason, 'comparison-reason'), options(), controls);
    corrections(error);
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
    const report = $('assembly-results');
    report.replaceChildren();
    const { components, coupons } = model.audit;
    if (components.length) {
      const table = element('table');
      const header = table.createTHead().insertRow();
      for (const key of ['audit.parts', 'audit.model', 'audit.sample']) header.append(element('th', t(key)));
      const body = table.createTBody();
      for (const [i, pair] of components.entries()) {
        const row = body.insertRow();
        row.append(element('th', pair.ids.map(id => t('piece.' + id)).join(' / ')),
          element('td', pairResult(pair)), element('td', pairResult(coupons[i])));
      }
      report.append(table);
    } else report.append(element('p', t('audit.single')));
    if (!model.parameters.lensKnown) report.append(element('p', t('audit.unknown')));
  }
  function invalidate() {
    draft = undefined;
    cache.clear();
    refresh();
    $('functional-summary').replaceChildren();
    $('assembly-results').replaceChildren();
    $('model-warnings').hidden = true;
    $('model-notes').replaceChildren();
  }
  return { compare, corrections, summary, refresh, invalidate, setDraft(next) { draft = next; cache.clear(); refresh(); } };
}
