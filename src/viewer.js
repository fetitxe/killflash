import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PALETTE } from './palette.js';
import { t } from './i18n.js';

export function createViewer(container, onUnavailable = () => {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.setClearColor(PALETTE.carbon, 1);
  const refreshLabels = () => renderer.domElement.setAttribute('aria-label', t('view.canvas'));
  refreshLabels();
  renderer.domElement.tabIndex = 0; container.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-30, 30, 30, -30, 0.1, 3000);
  camera.up.set(0, 0, 1);
  let controls = new OrbitControls(camera, renderer.domElement);
  scene.add(new THREE.HemisphereLight(PALETTE.mineral, PALETTE.carbon, 2.3));
  const light = new THREE.DirectionalLight(PALETTE.mineral, 3.2); light.position.set(40, -50, 100); scene.add(light);
  const fill = new THREE.DirectionalLight(PALETTE.mineral, 1); fill.position.set(-50, 20, 25); scene.add(fill);
  let objects = [], model, options = { body: true, sleeve: true, separated: false, clamp: false }, currentView = 'perspective', edgesVisible = true;
  let disposed = false, frame, extent = 40, center = new THREE.Vector3();
  function clear() {
    for (const object of objects) { scene.remove(object); object.geometry.dispose(); object.material.dispose(); }
    objects = [];
  }
  function size() {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight), aspect = w / h;
    const span = extent * 0.75 / Math.min(1, aspect);
    camera.left = -span * aspect; camera.right = span * aspect; camera.top = span; camera.bottom = -span;
    camera.updateProjectionMatrix(); renderer.setSize(w, h);
  }
  function setView(view) {
    currentView = view; const d = extent;
    camera.up.set(0, 0, 1);
    if (view === 'top') { camera.position.copy(center).add(new THREE.Vector3(0, 0, d * 3)); camera.up.set(0, 1, 0); }
    else if (view === 'front') camera.position.copy(center).add(new THREE.Vector3(0, -d * 3, 0));
    else camera.position.copy(center).add(new THREE.Vector3(d, -d * 1.4, d * 1.55));
    controls.dispose(); controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.minZoom = 0.35; controls.maxZoom = 8; controls.enableRotate = view === 'perspective';
    controls.target.copy(center); camera.lookAt(center); camera.zoom = 1; controls.update(); size();
  }
  function build() {
    clear(); if (!model) return;
    const bounds = new THREE.Box3();
    for (const piece of model.pieces) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(piece.positions, 3)); geometry.setIndex(new THREE.BufferAttribute(piece.indices, 1));
      const flat = geometry.toNonIndexed(); geometry.dispose(); flat.computeVertexNormals();
      const mesh = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ color: piece.color, roughness: 0.57, metalness: piece.id === 'sleeve' ? 0 : 0.27 }));
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(flat, 25), new THREE.LineBasicMaterial({ color: PALETTE.carbon, transparent: true, opacity: 0.45 }));
      const x = piece.id === 'sleeve' && options.separated ? model.stats.diameter * 1.15 : 0;
      mesh.position.x = x; edge.position.x = x; mesh.visible = options[piece.id]; edge.visible = mesh.visible && edgesVisible;
      scene.add(mesh, edge); objects.push(mesh, edge);
      if (mesh.visible) bounds.expandByObject(mesh);
    }
    const p = model.parameters;
    if (p.mode === 'slotted' && options.clamp) {
      const t = (p.clampPosition + p.clampWidth / 2) / p.mountLength;
      const radius = (model.dimensions.skirtOuterEntrance + t * (model.dimensions.skirtOuterEnd - model.dimensions.skirtOuterEntrance)) / 2 + 0.4;
      const reference = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, p.clampWidth, 64, 1, true), new THREE.MeshBasicMaterial({ color: PALETTE.oxide, transparent: true, opacity: 0.5, side: THREE.DoubleSide, wireframe: true }));
      reference.rotation.x = Math.PI / 2; reference.position.z = -p.mountLength + p.clampPosition + p.clampWidth / 2;
      scene.add(reference); objects.push(reference);
    }
    if (p.lensKnown) {
      const reference = new THREE.Mesh(new THREE.CircleGeometry(model.dimensions.opticalFree / 2, 64), new THREE.MeshBasicMaterial({ color: PALETTE.olive, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
      reference.position.z = -p.lensDistance; scene.add(reference); objects.push(reference);
    }
    if (bounds.isEmpty()) { center.set(0, 0, 0); extent = model.stats.diameter; }
    else { bounds.getCenter(center); const s = bounds.getSize(new THREE.Vector3()); extent = Math.max(s.x, s.y, s.z); }
    setView(currentView);
  }
  const observer = new ResizeObserver(size); observer.observe(container);
  const render = () => { if (disposed) return; controls.update(); renderer.render(scene, camera); frame = requestAnimationFrame(render); };
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); onUnavailable(); });
  renderer.domElement.addEventListener('keydown', event => {
    if (event.key === '+' || event.key === '=') camera.zoom = Math.min(camera.zoom * 1.15, 8);
    else if (event.key === '-') camera.zoom = Math.max(camera.zoom / 1.15, 0.35); else return;
    event.preventDefault(); camera.updateProjectionMatrix();
  });
  setView('perspective'); render();
  return { setMesh(data) { model = data; build(); }, setView, refreshLabels, setOptions(value) { options = { ...options, ...value }; build(); },
    setEdges(value) { edgesVisible = value; for (const object of objects) if (object.isLineSegments) object.visible = value && objects[objects.indexOf(object) - 1].visible; },
    dispose() { disposed = true; cancelAnimationFrame(frame); observer.disconnect(); controls.dispose(); clear(); renderer.dispose(); renderer.domElement.remove(); } };
}
