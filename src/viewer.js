import { sceneProjection } from './ui/scene.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PALETTE } from './palette.js';
import { t } from './i18n.js';
import { clampContact } from './slotted.js';
import { FEATURE_ANGLE, createSilhouetteTopology, writeSilhouette } from './silhouette.js';

export function createViewer(container, onUnavailable = () => {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.setClearColor(PALETTE.carbon, 1);
  const refreshLabels = () => renderer.domElement.setAttribute('aria-label', t('view.canvas'));
  refreshLabels();
  renderer.domElement.tabIndex = 0; container.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-30, 30, 30, -30, 0.1, 3000);
  camera.up.set(0, 0, 1);
  let controls = new OrbitControls(camera, renderer.domElement);
  const adaptMotion = () => { controls.enableDamping = !reduced.matches; };
  reduced.addEventListener('change', adaptMotion);
  scene.add(new THREE.HemisphereLight(PALETTE.mineral, PALETTE.carbon, 2.3));
  const light = new THREE.DirectionalLight(PALETTE.mineral, 3.2); light.position.set(40, -50, 100); scene.add(light);
  const fill = new THREE.DirectionalLight(PALETTE.mineral, 1); fill.position.set(-50, 20, 25); scene.add(fill);
  let objects = [], model, options = { body: true, sleeve: true, cartridge: true, retainer: true, separated: false, clamp: false }, currentView = 'perspective', edgesVisible = true;
  let disposed = false, frame, extent = 40, center = new THREE.Vector3(), wireframeVisible = false;
  const silhouetteCache = new WeakMap(), viewDirection = new THREE.Vector3(), lastDirection = new THREE.Vector3();
  let silhouetteDirty = true;
  function requestRender() {
    if (!disposed && frame == null && !document.hidden) frame = requestAnimationFrame(render);
  }
  function render() {
    frame = undefined;
    if (disposed || document.hidden || !container.clientWidth || !container.clientHeight) return;
    // OrbitControls emits change while inertia still moves the camera.
    controls.update();
    updateSilhouettes();
    renderer.render(scene, camera);
  }
  function stylePiece(mesh) {
    const data = mesh.userData;
    if (!data.surfaceMaterial) return;
    data.surfaceMaterial.visible = !wireframeVisible && !data.outlineOnly;
    const edge = data.edge;
    edge.material = wireframeVisible ? edge.userData.inspectionMaterial : edge.userData.solidMaterial;
    edge.renderOrder = wireframeVisible ? 10 + data.pieceIndex : 0;
    edge.visible = mesh.visible && (data.outlineOnly || wireframeVisible || (edgesVisible && !data.reference));
    if (data.silhouette) data.silhouette.visible = mesh.visible && wireframeVisible;
  }
  function addReference(reference, outlineOnly = false) {
    const style = { color: reference.material.color, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false };
    const material = outlineOnly ? new THREE.LineDashedMaterial({ ...style, dashSize: 0.8, gapSize: 0.5 }) : new THREE.LineBasicMaterial(style);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(reference.geometry, FEATURE_ANGLE), material);
    if (outlineOnly) edge.computeLineDistances();
    edge.position.copy(reference.position); edge.quaternion.copy(reference.quaternion); edge.scale.copy(reference.scale);
    edge.userData = { solidMaterial: material, inspectionMaterial: material.clone() };
    reference.userData = { surfaceMaterial: reference.material, pieceIndex: -1, edge, reference: true, outlineOnly };
    stylePiece(reference); scene.add(reference, edge); objects.push(reference, edge);
  }
  function updateSilhouettes() {
    if (!wireframeVisible) return;
    camera.getWorldDirection(viewDirection).negate();
    if (!silhouetteDirty && viewDirection.distanceToSquared(lastDirection) < 1e-12) return;
    const direction = viewDirection.toArray();
    for (const mesh of objects) {
      const data = mesh.userData;
      if (!data.piece || !mesh.visible) continue;
      if (!data.silhouette) {
        let topology = silhouetteCache.get(data.piece.positions);
        if (!topology) {
          topology = createSilhouetteTopology(data.piece.positions, data.piece.indices);
          silhouetteCache.set(data.piece.positions, topology);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(topology.points.length), 3).setUsage(THREE.DynamicDrawUsage));
        const line = new THREE.LineSegments(geometry, data.edge.userData.inspectionMaterial.clone());
        line.position.copy(mesh.position); line.frustumCulled = false; line.renderOrder = 10 + data.pieceIndex;
        line.userData.topology = topology; scene.add(line); objects.push(line); data.silhouette = line;
      }
      const line = data.silhouette, attribute = line.geometry.getAttribute('position');
      line.geometry.setDrawRange(0, writeSilhouette(line.userData.topology, direction, attribute.array));
      attribute.needsUpdate = true;
    }
    lastDirection.copy(viewDirection); silhouetteDirty = false;
  }
  function clear() {
    for (const object of objects) {
      scene.remove(object); object.geometry.dispose();
      if (object.userData.inspectionMaterial) {
        object.userData.solidMaterial.dispose(); object.userData.inspectionMaterial.dispose();
      } else object.material.dispose();
    }
    objects = [];
  }
  function size() {
    if (disposed || !container.clientWidth || !container.clientHeight) return;
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight), aspect = w / h;
    const span = extent * 0.75 / Math.min(1, aspect);
    camera.near = extent / 1000; camera.far = extent * 5;
    camera.left = -span * aspect; camera.right = span * aspect; camera.top = span; camera.bottom = -span;
    camera.updateProjectionMatrix(); renderer.setSize(w, h);
    requestRender();
  }
  function setView(view) {
    currentView = view; const d = extent;
    camera.up.set(0, 0, 1);
    if (view === 'top') { camera.position.copy(center).add(new THREE.Vector3(0, 0, d * 3)); camera.up.set(0, 1, 0); }
    else if (view === 'front') camera.position.copy(center).add(new THREE.Vector3(0, -d * 3, 0));
    else camera.position.copy(center).add(new THREE.Vector3(d, -d * 1.4, d * 1.55));
    controls.removeEventListener('change', requestRender);
    controls.dispose(); controls = new OrbitControls(camera, renderer.domElement);
    controls.addEventListener('change', requestRender);
    adaptMotion(); controls.minZoom = 0.35; controls.maxZoom = 8; controls.enableRotate = view === 'perspective';
    controls.target.copy(center); camera.lookAt(center); camera.zoom = 1; controls.update(); size();
  }
  function build() {
    clear(); silhouetteDirty = true; if (!model) return;
    const bounds = new THREE.Box3();
    for (const { piece, index, visible, x } of sceneProjection(model, options).slots) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(piece.positions, 3)); geometry.setIndex(new THREE.BufferAttribute(piece.indices, 1));
      const flat = geometry.toNonIndexed(); geometry.dispose(); flat.computeVertexNormals();
      const mesh = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ color: piece.color, roughness: 0.57, metalness: piece.id === 'sleeve' ? 0 : 0.27 }));
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(flat, FEATURE_ANGLE), new THREE.LineBasicMaterial({ color: PALETTE.carbon, transparent: true, opacity: 0.45 }));
      // EdgesGeometry removes coplanar diagonals and small cylindrical facets.
      // The inspection view hides faces and exposes back edges in each part's color.
      edge.userData = { solidMaterial: edge.material,
        inspectionMaterial: new THREE.LineBasicMaterial({ color: piece.color,
          transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }) };
      mesh.userData = { surfaceMaterial: mesh.material, pieceIndex: index, edge, piece };
      mesh.position.x = x; edge.position.x = x; mesh.visible = visible; stylePiece(mesh);
      scene.add(mesh, edge); objects.push(mesh, edge);
      if (mesh.visible) bounds.expandByObject(mesh);
    }
    const p = model.parameters;
    const rings = model.dimensions.oRings;
    if (rings && options.oRings) for (const { z, meanDiameter, h, width } of rings.grooves) {
      const shape = new THREE.TorusGeometry(meanDiameter / 2, h / 2, 24, p.segments);
      const reference = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: PALETTE.oxide }));
      shape.scale(1, 1, width / h);
      if (rings.slope) {
        const points = shape.attributes.position;
        for (let i = 0; i < points.count; i++) {
          const x = points.getX(i), y = points.getY(i);
          const k = 1 + rings.slope * points.getZ(i) / Math.hypot(x, y);
          points.setXY(i, x * k, y * k);
        }
        shape.computeVertexNormals();
      }
      reference.position.z = z;
      addReference(reference);
      bounds.expandByObject(reference);
      // Smooth tori have no sharp edges. Reuse the view-dependent contour
      // in wireframe without including this reference in the printable set.
      reference.userData.piece = { positions: shape.attributes.position.array, indices: shape.index.array };
    }
    if (model.reference && options.body) {
      const r = model.reference;
      const reference = new THREE.Mesh(new THREE.RingGeometry(r.innerRadius, r.outerRadius, p.segments), new THREE.MeshBasicMaterial({ color: PALETTE.oxide, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
      reference.position.z = r.z; addReference(reference, true);
    }
    if (p.mode === 'slotted' && options.clamp) {
      const points = clampContact(p, model.dimensions).map(([r, z]) => new THREE.Vector2(r, z));
      const band = new THREE.LatheGeometry(points, p.segments);
      const reference = new THREE.Mesh(band, new THREE.MeshBasicMaterial({ color: PALETTE.oxide, transparent: true,
        opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      reference.rotation.x = Math.PI / 2;
      addReference(reference);
    }
    if (p.lensKnown) {
      const reference = new THREE.Mesh(new THREE.CircleGeometry(model.dimensions.opticalFree / 2, 64), new THREE.MeshBasicMaterial({ color: PALETTE.olive, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
      reference.position.z = -p.lensDistance; addReference(reference);
    }
    fit(bounds);
  }
  function fit(bounds) {
    if (bounds.isEmpty()) { center.set(0, 0, 0); extent = model.stats.diameter; }
    else { bounds.getCenter(center); const s = bounds.getSize(new THREE.Vector3()); extent = Math.max(s.x, s.y, s.z); }
    setView(currentView);
  }
  const observer = new ResizeObserver(size); observer.observe(container);
  document.addEventListener('visibilitychange', requestRender);
  function contextLost(event) {
    event.preventDefault();
    onUnavailable();
  }
  function keydown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = { ArrowRight: [-1, 0], ArrowLeft: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (direction) {
      event.preventDefault();
      const [x, y] = direction;
      if (event.shiftKey || !controls.enableRotate) controls.pan(x * 24, y * 24);
      else if (x) controls.rotateLeft(x * Math.PI / 24);
      else controls.rotateUp(y * Math.PI / 24);
      requestRender();
      return;
    }
    if (event.key === 'Home') { event.preventDefault(); setView(currentView); return; }
    if (event.key === '+' || event.key === '=') camera.zoom = Math.min(camera.zoom * 1.15, 8);
    else if (event.key === '-') camera.zoom = Math.max(camera.zoom / 1.15, 0.35); else return;
    event.preventDefault(); camera.updateProjectionMatrix(); requestRender();
  }
  renderer.domElement.addEventListener('webglcontextlost', contextLost);
  renderer.domElement.addEventListener('keydown', keydown);
  setView('perspective');
  return {
    setMesh(data, value) { model = data; options = { ...options, ...value }; build(); },
    setView, refreshLabels,
    setOptions(value) {
      const previous = options;
      options = { ...options, ...value };
      if (!model) return;
      if (previous.clamp !== options.clamp || previous.oRings !== options.oRings ||
          (model.reference && previous.body !== options.body)) { build(); return; }
      const bounds = new THREE.Box3();
      const { slots } = sceneProjection(model, options);
      for (const mesh of objects) {
        const data = mesh.userData;
        if (!data.piece) continue;
        if (!data.reference) {
          const { x, visible } = slots[data.pieceIndex];
          mesh.position.x = data.edge.position.x = x;
          if (data.silhouette) data.silhouette.position.x = x;
          mesh.visible = visible;
          stylePiece(mesh);
        }
        if (mesh.visible) bounds.expandByObject(mesh);
      }
      silhouetteDirty = true;
      fit(bounds);
    },
    setEdges(value) { edgesVisible = value; objects.forEach(stylePiece); requestRender(); },
    setWireframe(value) { wireframeVisible = value; silhouetteDirty = true; objects.forEach(stylePiece); requestRender(); },
    dispose() {
      if (disposed) return;
      disposed = true; cancelAnimationFrame(frame); observer.disconnect();
      renderer.domElement.removeEventListener('keydown', keydown);
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      document.removeEventListener('visibilitychange', requestRender);
      reduced.removeEventListener('change', adaptMotion);
      controls.removeEventListener('change', requestRender);
      controls.dispose(); clear(); renderer.dispose();
      // Three.js owns scratch framebuffers and placeholder textures for the
      // lifetime of the context. This canvas will never be used again.
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
