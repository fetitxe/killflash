import { t, formatNumber } from './i18n.js';
import { compareRows, groups } from './ui/comparison.js';

export const label = key => t('compare.' + key);
export function node(tag, value, className) {
  const item = document.createElement(tag);
  item.textContent = value;
  if (className) item.className = className;
  return item;
}

export function number(value) {
  if (Math.abs(value) < 1e-10) return '0';
  if (Math.abs(value) < 0.00001) return value.toExponential(2);
  return formatNumber(value, Math.abs(value) < 0.1 ? 6 : 4);
}
function display(metric) {
  if (!metric) return label('na');
  return typeof metric.value === 'number' ? number(metric.value) : metric.text;
}
function change(value, unit) {
  return value == null ? '—' : (value > 0 ? '+' : '') + number(value) + (unit ? ' ' + unit : '');
}

export function table(metrics, { only = false, grouped = false, summary = false } = {}) {
  const rows = compareRows(...metrics).filter(r => !only || r.changed);
  if (!rows.length) return node('p', label('equal'));
  const element = document.createElement('table');
  element.className = 'cmp-table';
  const header = element.createTHead().insertRow();
  const labels = [grouped ? label('dimensions') : summary ? label('assembly') : t('opt.tab'), 'A', 'B', 'B − A'];
  if (grouped) labels.push(label('relative'));
  labels.forEach((v, i) => header.append(node('th', v, i === 1 ? 'cmp-a' : i === 2 ? 'cmp-b' : '')));
  function section(items, title) {
    if (!items.length) return;
    const body = element.createTBody();
    if (title) {
      const head = node('th', title);
      head.scope = 'rowgroup';
      head.colSpan = labels.length;
      body.insertRow().append(head);
    }
    for (const r of items) {
      const row = body.insertRow();
      row.dataset.metric = r.id;
      if (r.changed) row.className = 'cmp-changed';
      const th = node('th', r.label);
      th.scope = 'row';
      if (r.unit) th.append(node('small', ' · ' + (r.unit.startsWith('unit.') ? t(r.unit) : r.unit)));
      row.append(th, node('td', display(r.left)), node('td', display(r.right)),
        node('td', change(r.delta, r.unit === '%' ? label('pp') : '')));
      if (grouped) row.append(node('td', change(r.relative, '%')));
    }
  }
  if (grouped) {
    for (const group of groups) for (const kind of ['derived', 'input']) {
      section(rows.filter(r => r.group === group && r.kind === kind),
        label(group) + ' · ' + t(kind === 'input' ? 'inspect.entered' : 'inspect.derived'));
    }
  } else section(rows);
  return element;
}
