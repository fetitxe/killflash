import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createViewer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x111d28, 1);
  renderer.domElement.setAttribute('aria-label', 'Modelo 3D interactivo: arrastra para girar y usa la rueda para acercar');
  renderer.domElement.tabIndex = 0;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-30, 30, 30, -30, 0.1, 2000);
  camera.up.set(0, 0, 1);
  let controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = true;
  controls.minZoom = 0.35;
  controls.maxZoom = 8;
  scene.add(new THREE.HemisphereLight(0xe7f3ff, 0x24302d, 2.3));
  const light = new THREE.DirectionalLight(0xffffff, 3.2);
  light.position.set(40, -50, 100);
  scene.add(light);
  const fill = new THREE.DirectionalLight(0xc7f16b, 1.0);
  fill.position.set(-50, 20, 25);
  scene.add(fill);
  let model, edges, stats, currentView = 'perspective', visibleEdges = true;
  let disposed = false, frame;
  const render = () => { if (disposed) return; controls.update(); renderer.render(scene, camera); frame = requestAnimationFrame(render); };
  const size = () => {
    const w = container.clientWidth, h = container.clientHeight, aspect = w / h;
    const span = stats ? Math.max(stats.diameter, stats.height * 2) * 0.72 : 30;
    camera.left = -span * aspect; camera.right = span * aspect;
    camera.top = span; camera.bottom = -span;
    camera.updateProjectionMatrix(); renderer.setSize(w, h);
  };
  const observer = new ResizeObserver(size);
  observer.observe(container);
  function setView(view) {
    currentView = view;
    const d = stats?.diameter || 40, h = stats?.height || 8;
    const target = new THREE.Vector3(0, 0, h / 2);
    camera.up.set(0, 0, 1);
    if (view === 'top') { camera.position.set(0, 0, h / 2 + d * 2); camera.up.set(0, 1, 0); }
    else if (view === 'front') camera.position.set(0, -d * 2, h / 2);
    else camera.position.set(d * 1.0, -d * 1.4, h / 2 + d * 1.55);
    // OrbitControls caches the camera-up quaternion when constructed.
    // Recreate it after switching between Z-up 3D and Y-up plan view.
    controls.dispose();
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.minZoom = 0.35; controls.maxZoom = 8;
    controls.target.copy(target); camera.lookAt(target); camera.zoom = 1;
    controls.enableRotate = view === 'perspective';
    controls.update(); size();
  }
  function clearModel() {
    if (model) { scene.remove(model); model.geometry.dispose(); model.material.dispose(); model = null; }
    if (edges) { scene.remove(edges); edges.geometry.dispose(); edges.material.dispose(); edges = null; }
  }
  function setMesh(data) {
    clearModel(); stats = data.stats;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
    // Flat normals keep cell walls and top faces distinct without changing STL data.
    const flat = geometry.toNonIndexed(); geometry.dispose(); flat.computeVertexNormals();
    model = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ color: 0xb4c5c7, roughness: 0.57, metalness: 0.27 }));
    scene.add(model);
    edges = new THREE.LineSegments(new THREE.EdgesGeometry(flat, 25), new THREE.LineBasicMaterial({ color: 0x32464d, transparent: true, opacity: 0.45 }));
    edges.visible = visibleEdges; scene.add(edges);
    setView(currentView);
  }
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); document.getElementById('webgl-error').hidden = false; });
  renderer.domElement.addEventListener('keydown', event => {
    if (event.key === '+' || event.key === '=') camera.zoom = Math.min(camera.zoom * 1.15, 8);
    else if (event.key === '-') camera.zoom = Math.max(camera.zoom / 1.15, 0.35);
    else return;
    event.preventDefault(); camera.updateProjectionMatrix();
  });
  setView('perspective'); render();
  return { setMesh, setView, setEdges(value) { visibleEdges = value; if (edges) edges.visible = value; }, dispose() { disposed = true; cancelAnimationFrame(frame); observer.disconnect(); controls.dispose(); clearModel(); renderer.dispose(); renderer.domElement.remove(); } };
}
