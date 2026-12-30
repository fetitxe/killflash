import { sharedFrame } from './ui/comparison.js';
import { svgElement, polygonPath } from './fallback.js';
import { t } from './i18n.js';
import { label, node } from './comparison-table.js';
import { PALETTE } from './palette.js';

const colors = [PALETTE.olive, PALETTE.oxide];

export function geometryView(content, models, state) {
  const toolbar = node('div', '', 'cmp-line');
  toolbar.innerHTML = `<select id="cmp-mode" aria-label="${label('options')}">
    ${['split','overlay','single'].map(key => `<option value="${key}">${label(key)}</option>`).join('')}
  </select>
  <div id="cmp-toggle"><button>A</button><button>B</button></div>
  <select id="cmp-align" aria-label="${label('align')}">
    <option>${label('face')}</option><option>${label('datum')}</option>
  </select>
  <select id="cmp-view" aria-label="${label('show')}">
    <option value="3d">3D</option><option value="top">${t('ui.top')}</option>
    <option value="front">${t('ui.front')}</option><option value="section">${t('inspect.section')}</option>
  </select>
  <label class="cmp-check"><input type="checkbox" id="cmp-edges">${t('ui.edges')}</label>
  <button id="cmp-minus" aria-label="${label('zoomOut')}">−</button>
  <button id="cmp-plus" aria-label="${label('zoomIn')}">+</button>
  <button id="cmp-reset">${t('opt.reset')}</button>`;
  const get = id => toolbar.querySelector('#cmp-' + id);
  const stage = node('div', '', 'cmp-stage'), layers = node('div', '', 'cmp-layers');
  const help = node('p', label('scale'));
  content.append(toolbar, stage, layers, help);
  const mode = get('mode'), align = get('align'), view = get('view'), edges = get('edges');
  mode.value = state.mode;
  align.options[1].disabled = !sharedFrame(models, false).available;
  if (align.options[1].disabled) state.mounting = false;
  align.selectedIndex = +state.mounting;
  edges.checked = state.edges;
  let scene, disposed = false, svgOnly = false;
  const badges = ['A','B'].map((side, i) => {
    const group = node('div', '', 'cmp-line');
    const color = i ? 'cmp-b' : 'cmp-a';
    group.append(node('b', side, color));
    for (const piece of models[i].components) {
      const field = node('label', '', 'cmp-check'), box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !state.hidden[i].has(piece.id);
      box.setAttribute('aria-label', side + ' · ' + t('piece.' + piece.id));
      box.onchange = () => {
        state.hidden[i][box.checked ? 'delete' : 'add'](piece.id);
        draw();
      };
      field.append(box, t('piece.' + piece.id));
      group.append(field);
    }
    layers.append(group);
    return node('span', side, 'cmp-badge ' + color);
  });

  function flat(frame, indices) {
    const span = frame.span / state.zoom;
    let svg;
    for (const i of indices) {
      if (!svg || state.mode === 'split') {
        svg = svgElement('svg', { viewBox: [-span/2,-span/2,span,span].join(' '),
          role: 'img', 'aria-label': view.selectedOptions[0].text + ' ' + (state.mode === 'overlay' ? 'A + B' : 'AB'[i]) });
        stage.append(svg);
      }
      const section = state.view === 'section';
      for (const piece of models[i].components) {
        if (state.hidden[i].has(piece.id)) continue;
        svg.append(svgElement('path', { d: polygonPath(section ? piece.longitudinal : piece.plan),
          transform: section ? `scale(1 -1) translate(0 ${frame.offsets[i]})` : '', fill: colors[i],
          'fill-rule': 'evenodd', 'fill-opacity': state.mode === 'overlay' ? .6 : 1,
          stroke: state.edges ? PALETTE.carbon : colors[i], 'stroke-width': state.edges ? span / 550 : 0 }));
      }
    }
  }

  function draw() {
    const frame = sharedFrame(models, state.mounting);
    const indices = state.mode === 'single' ? [state.side] : [0,1];
    view.value = state.view;
    align.disabled = align.options[1].disabled;
    get('toggle').hidden = state.mode !== 'single';
    [...get('toggle').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.side)));
    stage.classList.toggle('split', state.mode === 'split');
    const useSVG = svgOnly || state.view === 'section';
    for (const child of stage.querySelectorAll('svg')) child.remove();
    if (scene) scene.canvas.hidden = useSVG;
    if (useSVG) flat(frame, indices);
    else scene?.update(frame, indices);
    badges.forEach((b,i) => {
      b.hidden = !indices.includes(i);
      if (!b.parentNode) stage.append(b);
    });
  }
  function fallback() {
    if (disposed) return;
    scene?.dispose();
    scene = undefined;
    svgOnly = true;
    view.options[0].disabled = view.options[2].disabled = true;
    if (state.view !== 'section') state.view = 'top';
    help.textContent = label('scale') + ' · ' + label('fallback');
    draw();
  }
  function reset() {
    state.zoom = 1;
    state.pose = null;
    scene?.reset();
    draw();
  }
  mode.onchange = () => { state.mode = mode.value; draw(); };
  align.onchange = () => { state.mounting = !!align.selectedIndex; draw(); };
  view.onchange = () => { state.view = view.value; reset(); };
  edges.onchange = () => { state.edges = edges.checked; draw(); };
  [...get('toggle').children].forEach((b,i) => b.onclick = () => { state.side = i; draw(); });
  get('reset').onclick = reset;
  function zoom(factor) {
    state.zoom = Math.max(.25, Math.min(20, state.zoom * factor));
    draw();
  }
  get('plus').onclick = () => zoom(1.25);
  get('minus').onclick = () => zoom(.8);

  draw();
  if (new URLSearchParams(location.search).get('view') === 'svg') fallback();
  else import('./comparison-scene.js').then(({ createScene }) => {
    if (disposed) return;
    scene = createScene(stage, models, state, colors, fallback);
    draw();
  }).catch(fallback);
  return { dispose() { disposed = true; scene?.dispose(); } };
}
