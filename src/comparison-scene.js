import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FEATURE_ANGLE } from './silhouette.js';
import { PALETTE } from './palette.js';
import { t } from './i18n.js';

// One orthographic camera drives both viewports. No transform touches a mesh buffer.
export function createScene(stage, models, state, colors, unavailable) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(PALETTE.carbon);
  renderer.autoClear = false;
  canvas.setAttribute('aria-label', t('view.canvas'));
  canvas.addEventListener('webglcontextlost', unavailable);
  stage.prepend(canvas);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 1000);
  // Both passes need the exact same depth bias, including with edges hidden.
  const bias = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, ...bias });
  const line = new THREE.LineBasicMaterial({ color: PALETTE.carbon });
  const layers = models.map((model, i) => {
    const scene = new THREE.Scene();
    const light = new THREE.DirectionalLight(0xffffff, 2.4);
    light.position.set(-2,-4,6);
    scene.add(new THREE.AmbientLight(0xffffff, 1.65), light);
    const group = new THREE.Group();
    scene.add(group);
    const meshes = model.components.map(piece => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(piece.positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(piece.indices, 1));
      const color = new THREE.Color(colors[i]).lerp(new THREE.Color(PALETTE.mineral), piece.id === 'body' ? .06 : .25);
      const material = new THREE.MeshStandardMaterial({ color, flatShading: true, ...bias });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = piece.id;
      group.add(mesh);
      return mesh;
    });
    return { scene, group, meshes };
  });
  let frame, indices, controls, raf;
  function paint() {
    raf = 0;
    if (!frame || canvas.hidden) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const width = state.mode === 'split' ? w / 2 : w;
    renderer.setSize(w, h, false);
    const scale = frame.span / (2 * Math.min(width, h));
    camera.right = width * scale;
    camera.top = h * scale;
    camera.left = -camera.right;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.clear();
    for (const i of indices) {
      const { scene, meshes } = layers[i];
      renderer.setViewport(width === w ? 0 : width * i, 0, width, h);
      if (i && state.mode === 'overlay') {
        // Keep only the nearest B surface, including where A would occlude it.
        renderer.clearDepth();
        for (const mesh of meshes) if (mesh.children.length) mesh.children[0].visible = false;
        scene.overrideMaterial = depth;
        renderer.render(scene, camera);
        scene.overrideMaterial = null;
        for (const mesh of meshes) if (mesh.children.length) mesh.children[0].visible = state.edges;
      }
      renderer.render(scene, camera);
    }
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(paint); }
  function reset() {
    controls?.dispose();
    const top = state.view === 'top';
    camera.up.set(0, top ? 1 : 0, top ? 0 : 1);
    camera.position.fromArray(state.pose ?? (top ? [0,0,1] : state.view === 'front' ? [0,-1,0] : [1,-1.45,1.5]));
    camera.position.normalize().multiplyScalar(5);
    camera.zoom = state.zoom;
    controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.enableRotate = state.view === '3d';
    controls.minZoom = .25;
    controls.maxZoom = 20;
    controls.addEventListener('change', () => {
      state.pose = camera.position.toArray();
      state.zoom = camera.zoom;
      schedule();
    });
  }
  reset();
  const observer = new ResizeObserver(schedule);
  observer.observe(stage);
  function update(bounds, sides) {
    frame = bounds;
    indices = sides;
    camera.position.setLength(frame.span * 2);
    camera.near = frame.span * .1;
    camera.far = frame.span * 4;
    camera.zoom = state.zoom;
    layers.forEach(({ group, meshes }, i) => {
      group.position.z = frame.offsets[i];
      for (const mesh of meshes) {
        mesh.visible = !state.hidden[i].has(mesh.name);
        const overlay = !!i && state.mode === 'overlay';
        if (mesh.material.transparent !== overlay) {
          mesh.material.transparent = overlay;
          mesh.material.needsUpdate = true;
        }
        mesh.material.opacity = overlay ? .58 : 1;
        if (state.edges && !mesh.children.length)
          mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, FEATURE_ANGLE), line));
        if (mesh.children.length) mesh.children[0].visible = state.edges;
      }
    });
    schedule();
  }
  function dispose() {
    observer.disconnect();
    controls.dispose();
    cancelAnimationFrame(raf);
    canvas.removeEventListener('webglcontextlost', unavailable);
    for (const { meshes } of layers) for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.children[0]?.geometry.dispose();
      mesh.material.dispose();
    }
    line.dispose();
    depth.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  return { canvas, update, reset, dispose };
}
