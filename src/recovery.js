import { getLanguage, t } from './i18n.js';
import { openStorage } from './local-storage.js';

const $ = id => document.getElementById(id);

export function createRecovery(restore) {
  const panel = $('local-work'), auto = $('autosave'), offer = $('work-offer');
  const warning = $('work-warning'), summary = panel.querySelector('summary');
  let db, closed = false, fault, enabled, saved, pending = 0;
  let offered = false, edited = false, current, backup, verified = false, reopening = false;

  function translate() {
    const damaged = offered && saved.damaged;
    const message = fault || (damaged && 'work.damaged') || (offered && edited && 'work.paused');
    warning.hidden = !message;
    warning.textContent = message ? t(message) : '';
    auto.disabled = !db || !!fault;
    auto.checked = !!enabled && !fault;
    const status = fault ? 'error' : !enabled ? 'off' : offered ? 'title' :
      pending ? 'saving' : saved?.savedAt && edited ? 'saved' : 'title';
    panel.dataset.state = status;
    summary.textContent = t('work.' + status);
    $('clear-work').hidden = !saved?.savedAt || !!fault || offered;
    $('restore-valid').hidden = offered || !edited || !backup || verified || !enabled;
    offer.hidden = !offered;
    if (!offered) return;
    const date = new Date(saved.savedAt).toLocaleString(getLanguage(), { dateStyle: 'medium', timeStyle: 'short' });
    $('work-description').textContent = t(saved.verified ? 'work.design' : 'work.draft', { date });
    $('resume-work').hidden = !saved.current;
    $('resume-valid').hidden = !saved.backup || (saved.current && saved.verified);
    $('new-work').hidden = !!fault || (!saved.current && !saved.backup);
    $('new-work').textContent = t(edited ? 'work.keep' : 'work.new');
    $('discard-work').hidden = !!fault;
  }

  function failed(error) {
    if (closed || fault) return;
    fault = error?.name === 'ConflictError' ? 'work.conflict'
      : error?.name === 'QuotaExceededError' ? 'work.quota'
      : error?.name === 'VersionError' || error instanceof RangeError ? 'work.future' : 'work.unavailable';
    db?.close();
    translate();
  }

  function commit(clear = false) {
    if (!db || closed || fault || offered || (!clear && (!enabled || !edited))) return;
    const data = clear ? { enabled, verified: false } : { enabled, current, backup, verified };
    pending++;
    db.save(data).then(meta => {
      if (closed || fault) return;
      pending--;
      saved = { ...data, ...meta };
      translate();
    }, failed);
    translate();
  }

  // Never publish the startup example over an existing record. Only a genuine
  // edit can start autosaving. A validated reply belongs to the active revision.
  function checkpoint(next, validated) {
    current = next;
    verified = validated;
    if (validated) backup = next;
    else edited = true;
    const unchanged = validated && reopening;
    reopening = false;
    if (unchanged) { translate(); return; }
    if (offered && !validated) translate();
    commit();
  }

  function resume(next, last) {
    if (!next || (edited && !confirm(t('work.replace')))) return;
    backup = last;
    current = next;
    // Reading a valid copy must not change its timestamp or claim another tab's writes.
    reopening = offered && saved.verified && !saved.damaged && next === saved.current;
    offered = false;
    edited = true;
    verified = false;
    panel.open = false;
    restore(next);
    translate();
    $('settings').focus({ preventScroll: true });
  }
  $('resume-work').onclick = () => resume(saved.current, saved.backup);
  $('resume-valid').onclick = () => resume(saved.backup, saved.backup);
  $('restore-valid').onclick = () => resume(backup, backup);
  $('new-work').onclick = () => {
    if (edited && !confirm(t('work.overwrite'))) return;
    offered = false;
    commit();
    translate();
    $('settings').focus({ preventScroll: true });
  };

  function erase() {
    offered = false;
    edited = false;
    backup = undefined;
    commit(true);
    translate();
    summary.focus({ preventScroll: true });
  }
  $('discard-work').onclick = $('clear-work').onclick = () => {
    if (confirm(t('work.confirmClear'))) erase();
  };
  auto.onchange = () => {
    if (!auto.checked && (saved?.savedAt || pending) && !confirm(t('work.disable'))) {
      auto.checked = true;
      return;
    }
    enabled = auto.checked;
    if (!enabled) erase();
    else commit(!edited);
  };

  return {
    checkpoint, translate,
    async start() {
      try {
        db = await openStorage(failed);
        if (closed) { db.close(); return; }
        saved = db.initial;
        enabled = saved.enabled;
        offered = !!(saved.savedAt || saved.damaged);
        translate();
        if (offered) requestAnimationFrame(() => {
          if (closed || !offered || edited) return;
          const rect = offer.getBoundingClientRect();
          if (rect.top < 0 || rect.bottom > innerHeight) offer.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        });
      } catch (error) { failed(error); }
    },
    close() { closed = true; db?.close(); },
  };
}
