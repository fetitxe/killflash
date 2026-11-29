import { createSection } from './geometry.js';
const NS = 'http://www.w3.org/2000/svg';
/** Accurate 2D fallback when a device cannot create a WebGL context. */
export function createFallback(container) {
  const svg = document.createElementNS(NS, 'svg');
  svg.classList.add('fallback-plan');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Planta de la rejilla generada. Vista 3D no disponible en este navegador.');
  container.appendChild(svg);
  return {
    setMesh(data) {
      const { p, outer, holes } = createSection(data.parameters);
      const margin = p.radius * 0.2;
      svg.setAttribute('viewBox', `${-p.radius - margin} ${-p.radius - margin} ${2 * (p.radius + margin)} ${2 * (p.radius + margin)}`);
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', [outer, ...holes].map(poly => `M${poly.map(([x, y]) => `${x},${-y}`).join('L')}Z`).join(''));
      path.setAttribute('fill-rule', 'evenodd');
      path.setAttribute('fill', '#b9c9c9');
      path.setAttribute('stroke', '#d7e4df');
      path.setAttribute('stroke-width', String(p.radius * 0.002));
      svg.replaceChildren(path);
    },
    setView() {}, setEdges() {}, dispose() { svg.remove(); },
  };
}
