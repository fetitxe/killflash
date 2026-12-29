import { workspaceProjection, revealDelta } from './ui/workspace.js';

// The keyboard, a sticky preview and inline diagnostics all change how
// much of the editor is actually visible, independently of layout width.
export function setupWorkspace(form, panel) {
  const settings = form.closest('#settings');
  const nav = document.querySelector('.workspace-nav');
  const feedback = document.getElementById('model-feedback');
  const heading = settings.querySelector('.section-heading');
  const mobile = matchMedia('(max-width: 720px)');
  const viewport = window.visualViewport;
  let previous, frame, pressing = false;

  function reveal() {
    frame = null;
    if (pressing) return;
    const input = document.activeElement;
    if (!settings.contains(input) || !input.getClientRects().length) return;
    const start = viewport?.offsetTop ?? 0;
    let top = start + 8, bottom = start + (viewport?.height ?? innerHeight) - 8;
    if (mobile.matches) {
      for (const bar of [nav, feedback, panel]) {
        if (getComputedStyle(bar).position === 'sticky')
          top = Math.max(top, bar.getBoundingClientRect().bottom + 8);
      }
    } else {
      const area = settings.getBoundingClientRect();
      top = Math.max(top, area.top + 6);
      bottom = Math.min(bottom, area.bottom - 6);
      if (form.contains(input)) top = Math.max(top, heading.getBoundingClientRect().bottom + 8);
    }
    const field = input.getBoundingClientRect();
    if (input === settings) return;
    const group = input.closest('[data-field],.metric-preset');
    const delta = revealDelta(top, bottom, field, group?.getBoundingClientRect());
    if (delta) {
      if (mobile.matches) window.scrollBy({ top: delta, behavior: 'instant' });
      else settings.scrollTop += delta;
    }
  }
  function schedule() {
    if (frame == null) frame = requestAnimationFrame(reveal);
  }
  function resize() {
    const height = viewport?.height ?? innerHeight;
    const layout = workspaceProjection({ mobile: mobile.matches, height, preview: panel.offsetHeight,
      nav: nav.offsetHeight, enlarged: panel.classList.contains('enlarged') });
    panel.classList.toggle('unpinned', layout.unpinned);
    const root = document.documentElement.style;
    const pinned = mobile.matches && !layout.unpinned && getComputedStyle(panel).position === 'sticky';
    root.setProperty('--preview-height', (pinned ? panel.offsetHeight : 0) + 'px');
    root.setProperty('--nav-height', nav.offsetHeight + 'px');
    root.setProperty('--alert-height', (getComputedStyle(feedback).position === 'sticky' ? feedback.offsetHeight : 0) + 'px');
    const canvas = panel.querySelector('canvas');
    if (canvas) canvas.tabIndex = layout.canvasTabIndex;
    schedule();
  }

  nav.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    const target = document.querySelector(link.hash);
    panel.classList.toggle('enlarged', target === panel);
    resize();
    if (target === settings && previous?.isConnected && !previous.disabled && previous.getClientRects().length) {
      if (!mobile.matches) settings.scrollIntoView({ block: 'start' });
      previous.focus({ preventScroll: true });
    } else {
      target.focus({ preventScroll: true });
      if (target === settings) settings.scrollTop = 0;
      target.scrollIntoView({ block: 'start' });
    }
  });
  function enterEditor() {
    panel.classList.remove('enlarged');
    if (!mobile.matches) {
      const area = settings.getBoundingClientRect();
      if (area.top < 0 || area.bottom > innerHeight + 1)
        settings.scrollIntoView({ block: 'start' });
    }
    schedule();
  }
  // Moving the sticky header between pointerdown and click drops the click
  // (notably the user gesture needed to open the native file chooser).
  settings.addEventListener('pointerdown', () => { pressing = true; });
  function endPress() {
    if (!pressing) return;
    pressing = false;
    requestAnimationFrame(() => {
      if (form.contains(document.activeElement)) enterEditor();
    });
  }
  window.addEventListener('pointerup', endPress);
  window.addEventListener('pointercancel', endPress);
  window.addEventListener('blur', () => { pressing = false; });
  settings.addEventListener('focusin', ({ target }) => {
    if (target === settings) return;
    if (form.contains(target)) previous = target;
    if (!pressing) enterEditor();
  });
  // Pinning the preview and updating the alert height can resize another
  // observed element. Finish the current delivery before writing layout.
  let resizeFrame;
  function scheduleResize() {
    if (resizeFrame != null) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = null;
      resize();
    });
  }
  const observer = new ResizeObserver(scheduleResize);
  for (const item of [panel, nav, feedback, form]) observer.observe(item);
  viewport?.addEventListener('resize', scheduleResize);
  window.addEventListener('resize', scheduleResize);
  resize();
}
