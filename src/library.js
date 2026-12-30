import { getLanguage, t, formatNumber } from './i18n.js';
import { AXES, componentIds } from './matrix.js';
import { serializeConfig, toEditorConfig } from './io/config.js';
import { backup, candidates, cleanName, copyName, nameKey, planRestore, readBackup } from './io/library.js';
import { openLibrary, newId } from './library-store.js';
import { prepareImport } from './library-import.js';
import { thumbnail } from './thumbnail.js';
import { compareDesigns } from './comparison.js';
import { saveFile } from './exports.js';

const label = (key, params) => t('library.' + key, params);
const option = (axis, value) => t('option.' + axis + '.' + value);
const axes = ['position', 'shape', 'construction', 'retention'];
const download = (name, data) => saveFile({ name, data, type: 'application/json' });
function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}
function nameOf(value) {
  try { return cleanName(value); }
  catch { throw new Error('badName'); }
}

function panel() {
  const dialog = element('dialog');
  dialog.id = 'library';
  dialog.setAttribute('aria-labelledby', 'library-title');
  // Only dictionary literals enter the template. All names use textContent.
  dialog.innerHTML = `
    <div class="library-head">
      <h2 id="library-title">${label('title')}</h2>
      <button id="library-close">${label('close')}</button>
    </div>
    <p>${label('help')}</p>
    <p id="library-status" role="status"></p>
    <div id="library-content" hidden>
      <form id="library-save">
        <input id="design-name" autocomplete="off" maxlength="100" placeholder="${label('name')}" aria-label="${label('name')}">
        <button id="save-design" class="primary">${label('save')}</button>
        <button type="button" id="update-design" hidden></button>
      </form>
      <p id="library-invalid" hidden>${label('invalid')}</p>
      <div class="library-tools">
        <button id="library-compare">${t('compare.title')}</button>
        <button id="library-import">${label('import')}</button>
        <input type="file" id="library-file" accept=".json,application/json" hidden>
        <button id="library-backup">${label('backup')}</button>
      </div>
      <div class="library-filter">
        <input type="search" id="library-search" placeholder="${label('search')}" aria-label="${label('search')}">
        <select id="library-mount" aria-label="${label('all')}"></select>
        <select id="library-sort" aria-label="${label('sort')}"></select>
      </div>
      <div id="library-list"></div>
    </div>
    <div id="restore-panel" hidden>
      <p>${label('select')}</p>
      <div class="library-tools">
        <button id="restore-selection" class="primary"></button>
        <button id="cancel-restore">${label('cancel')}</button>
      </div>
      <div id="restore-list"></div>
    </div>`;
  dialog.addEventListener('keydown', event => event.stopPropagation());
  document.body.append(dialog);
  return dialog;
}

function description(config) {
  const p = toEditorConfig(config).config;
  const diameters = [p.diameter];
  if (p.shape === 'cone') diameters.push(p.diameterEnd);
  const mount = axes.map(key => option(key, p[key])).join(' · ');
  const size = 'Ø ' + diameters.map(n => formatNumber(n, 6)).join(' → ') + ' mm';
  return [size + ' · ' + mount, label('summary', {
    size: p.hexSize, height: p.height, count: componentIds(p).length,
  })];
}

function card(d, date, observe, act) {
  const item = element('article'), body = element('div'), image = element('img');
  item.dataset.design = d.id;
  const heading = element('h3', d.name);
  heading.id = 'design-' + d.id;
  item.setAttribute('aria-labelledby', heading.id);
  image.alt = '';
  image.width = 128;
  image.height = 96;
  observe(image, d);
  body.append(heading, ...description(d.config).map(line => element('p', line)),
    element('small', label('dates', { start: date.format(d.createdAt), end: date.format(d.updatedAt) })));
  const buttons = element('div');
  buttons.className = 'library-actions';
  for (const key of ['open', 'duplicate', 'rename', 'download', 'delete']) {
    const button = element('button', label(key));
    button.dataset.action = key;
    button.onclick = () => act(key, d);
    buttons.append(button);
  }
  item.append(image, body, buttons);
  return item;
}

export function createLibrary(session, spawn, suspendDownloads) {
  const trigger = document.getElementById('open-library');
  let active, current;
  const model = () => session.model(session.revision);

  async function show() {
    if (current) return;
    const dialog = panel();
    const get = id => dialog.querySelector('#' + id);
    const status = get('library-status'), list = get('library-list'), content = get('library-content');
    const search = get('library-search'), mount = get('library-mount'), sort = get('library-sort');
    const name = get('design-name'), save = get('save-design'), update = get('update-design');
    const restore = get('restore-panel'), apply = get('restore-selection'), cancel = get('cancel-restore');
    const date = new Intl.DateTimeFormat(getLanguage(), { dateStyle: 'medium', timeStyle: 'short' });
    let db, snapshot, busy = false, batch, comparison;
    const observer = typeof IntersectionObserver === 'function' && new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) if (isIntersecting) {
        observer.unobserve(target);
        target.loadPreview();
      }
    });
    function observe(image, record) {
      image.loadPreview = async () => {
        try {
          const src = await db.thumbnail(record.id, record.token);
          if (src && image.isConnected) image.src = src;
        } catch { /* Optional cache. */ }
      };
      if (observer) observer.observe(image);
      else image.loadPreview();
    }

    function message(key, params, error = false) {
      status.textContent = key ? label(key, params) : '';
      status.classList.toggle('problem', error);
    }
    function refresh() {
      if (!snapshot) return;
      const invalid = !model();
      save.disabled = update.disabled = invalid;
      get('library-invalid').hidden = !invalid;
      save.textContent = label(active ? 'saveAs' : 'save');
      update.hidden = !active;
      if (active) update.textContent = label('update', active);
      comparison?.refresh();
      get('library-compare').disabled = get('library-backup').disabled = !snapshot.records.length;
    }
    function render() {
      observer?.disconnect();
      const query = search.value.trim().normalize('NFC').toLowerCase();
      const [axis, value] = mount.value.split('/');
      const entries = snapshot.records.filter(d => nameKey(d.name).includes(query) &&
        (!axis || toEditorConfig(d.config).config[axis] === value));
      const collate = new Intl.Collator(getLanguage(), { numeric: true });
      entries.sort((a, b) => {
        const delta = sort.value === 'alpha' ? 0 : sort.value === 'recent'
          ? b.updatedAt - a.updatedAt : b.createdAt - a.createdAt;
        return delta || collate.compare(a.name, b.name);
      });
      list.replaceChildren(...entries.map(d => card(d, date, observe, act)));
      if (!entries.length) list.append(element('p', label(snapshot.records.length ? 'none' : 'empty')));
      refresh();
    }
    async function reload() {
      snapshot = await db.list();
      if (!dialog.open) return;
      content.hidden = false;
      restore.hidden = true;
      get('restore-list').replaceChildren();
      apply.onclick = null;
      message('');
      if (active && !snapshot.records.some(d => d.id === active.id && d.token === active.token)) {
        active = undefined;
        message('stale', {}, true);
      }
      if (snapshot.damaged.length) message('damaged', {}, true);
      render();
    }

    function close() {
      if (!dialog.isConnected) return;
      comparison?.close();
      batch?.abort();
      observer?.disconnect();
      db?.close();
      dialog.close();
      dialog.remove();
      current = undefined;
      trigger.focus({ preventScroll: true });
    }
    get('library-compare').onclick = () => {
      comparison = compareDesigns({
        session, spawn, records: snapshot.records, back: close,
        edit: design => act('open', design),
        closed: () => {
          comparison = undefined;
          get('library-compare').focus({ preventScroll: true });
        },
      });
    };
    current = { close, refresh };
    dialog.oncancel = event => { event.preventDefault(); close(); };
    get('library-close').onclick = close;
    dialog.showModal();
    message('loading');

    async function attempt(action) {
      if (busy) return;
      busy = content.inert = true;
      try { await action(); }
      catch (error) {
        if (!dialog.open) return;
        let key = error.message;
        if (key === 'duplicate') key = 'taken';
        if (key === 'libraryVersion') key = 'version';
        if (key === 'conflict') {
          try { await reload(); } catch { key = 'unavailable'; }
        }
        if (error.name === 'QuotaExceededError') key = 'quota';
        if (!['quota', 'conflict', 'badName', 'badFile', 'taken', 'version', 'incompatible',
          'invalidModel', 'unavailable', 'damaged'].includes(key)) key = 'failed';
        message(key, { name: error.design }, true);
      } finally {
        busy = content.inert = false;
        if (dialog.open && !dialog.contains(document.activeElement))
          (restore.hidden ? name : cancel).focus({ preventScroll: true });
      }
    }

    function clearFilters() {
      search.value = mount.value = '';
      sort.value = 'recent';
    }
    async function store(design, image, select) {
      const token = await db.write(snapshot, [{ design, thumbnail: image }]);
      if (!dialog.open) return;
      if (select || active?.id === design.id) active = { id: design.id, token, name: design.name };
      name.value = '';
      clearFilters();
      await reload();
      message('saved', design);
    }
    function saveEditor(replace) {
      return attempt(async () => {
        const data = model();
        if (!data) return;
        const previous = replace && snapshot.records.find(d => d.id === active?.id && d.token === active.token);
        if (replace && (!previous || !confirm(label('confirm', previous)))) return;
        const now = Date.now();
        const design = { id: previous?.id ?? newId(), name: previous?.name ?? nameOf(name.value),
          createdAt: previous?.createdAt ?? now, updatedAt: Math.max(now, previous?.updatedAt ?? 0),
          config: serializeConfig(data.parameters) };
        await store(design, thumbnail(data), true);
      });
    }
    function act(key, d) {
      return attempt(async () => {
        if (key === 'open') {
          const revision = session.revision;
          const restoreDownloads = suspendDownloads();
          try {
            const latest = await db.list();
            if (!dialog.open || session.revision !== revision) return;
            if (!latest.records.some(r => r.id === d.id && r.token === d.token)) throw new Error('conflict');
            await session.importFile(new Blob([JSON.stringify(d.config)]));
          } finally { restoreDownloads(); }
          if (!dialog.open) return;
          active = { id: d.id, name: d.name, token: d.token };
          close();
        } else if (key === 'download') {
          download('killflash-' + d.name.replace(/[<>:"/\\|?*]/g, '_') + '.json', JSON.stringify(d.config, null, 2));
        } else if (key === 'delete') {
          if (!confirm(label('remove', d))) return;
          await db.write(snapshot, [], [d.id]);
          if (active?.id === d.id) active = undefined;
          await reload();
          message('removed', d);
        } else {
          const copy = key === 'duplicate';
          const initial = copy ? copyName(d.name, new Set(snapshot.records.map(r => nameKey(r.name)))) : d.name;
          const answer = prompt(label(key), initial);
          if (answer === null) return;
          const design = { ...d, name: nameOf(answer), updatedAt: Math.max(Date.now(), d.updatedAt) };
          if (copy) {
            design.id = newId();
            design.createdAt = design.updatedAt = Date.now();
          }
          await store(design, copy ? await db.thumbnail(d.id, d.token) : undefined, false);
        }
      });
    }

    function review(rows) {
      content.hidden = true;
      restore.hidden = false;
      message('');
      const options = [];
      const actions = () => options.map(select => select.value);
      function count() {
        const count = actions().filter(key => key !== 'skip').length;
        apply.textContent = label('restore', { count });
        apply.disabled = !count;
      }
      const items = rows.map(({ design, match, same, replaceable }) => {
        const entry = element('div'), info = element('div'), select = element('select');
        info.append(element('strong', design.name), element('p', description(design.config).join(' · ')));
        if (match) info.append(element('p', label(same ? 'same' : 'match', match)));
        select.setAttribute('aria-label', design.name);
        const keys = match ? ['skip', 'copy'] : ['add', 'skip'];
        if (replaceable) keys.push('replace');
        for (const key of keys) select.add(new Option(label(key), key));
        options.push(select);
        select.onchange = count;
        entry.append(info, select);
        return entry;
      });
      get('restore-list').replaceChildren(...items);
      count();
      options[0].focus();
      cancel.onclick = () => {
        if (batch) batch.abort();
        else {
          restore.hidden = true;
          content.hidden = false;
          message('');
          get('library-import').focus();
        }
      };
      apply.onclick = () => attempt(async () => {
        let selection;
        try { selection = planRestore(rows, actions(), snapshot.records, newId, Date.now()); }
        catch { throw new Error('incompatible'); }
        if (!selection.length) return;
        batch = new AbortController();
        apply.disabled = get('restore-list').inert = true;
        try {
          const changes = await prepareImport(selection, spawn, batch.signal,
            (name, index, count) => message('progress', { name, index, count }));
          batch.signal.throwIfAborted();
          cancel.disabled = true;
          await db.write(snapshot, changes);
          if (!dialog.open) return;
          if (changes.some(c => c.design.id === active?.id)) active = undefined;
          clearFilters();
          await reload();
          message('done', { count: changes.length });
        } catch (error) {
          if (!batch.signal.aborted) throw error;
          message('');
        } finally {
          batch = undefined;
          cancel.disabled = get('restore-list').inert = false;
          count();
        }
      });
    }

    get('library-save').onsubmit = event => { event.preventDefault(); saveEditor(false); };
    update.onclick = () => saveEditor(true);
    get('library-backup').onclick = () => attempt(async () => {
      const latest = await db.list();
      if (!dialog.open) return;
      if (latest.stamp !== snapshot.stamp) throw new Error('conflict');
      if (latest.damaged.length) message('damaged', {}, true);
      download('killflash-library-v1.json', backup(latest.records));
    });
    const file = get('library-file');
    get('library-import').onclick = () => file.click();
    file.onchange = () => attempt(async () => {
      const selected = file.files[0];
      file.value = '';
      if (!selected) return;
      let incoming;
      try {
        const input = JSON.parse(await selected.text());
        incoming = readBackup(input, { name: selected.name.replace(/\.json$/i, '').slice(0, 100),
          id: newId(), now: Date.now() });
      } catch (error) {
        if (error.message === 'libraryVersion') throw error;
        throw new Error('badFile');
      }
      if (dialog.open) review(candidates(incoming, snapshot.records));
    });
    mount.add(new Option(label('all'), ''));
    for (const key of axes) for (const value of AXES[key])
      mount.add(new Option(option(key, value), key + '/' + value));
    for (const key of ['recent', 'created', 'alpha']) sort.add(new Option(label(key), key));
    search.oninput = sort.onchange = mount.onchange = render;
    try {
      db = await openLibrary();
      if (!dialog.open) { db.close(); return; }
      await reload();
    } catch { message('unavailable', {}, true); }
  }

  trigger.onclick = show;
  return { detach: () => { active = undefined; }, refresh: () => current?.refresh(), dispose: () => current?.close() };
}
