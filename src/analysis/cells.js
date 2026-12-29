/** @import { Path } from './ports.js' */
import { clipPolygon, polygonArea } from '../domain/polygon.js';
import { required } from '../domain/resolution/validation.js';

// Each clipped cell is convex. Both ends of the ray must be in the SAME
// cell. Intersecting two images of the entire grid would let it cross walls.
/** @param {Path} cell @param {number} dx @param {number} dy */
export function throughCell(cell, dx, dy) {
  if (!dx && !dy) return cell;
  /** @type {[number, number, number][]} */
  const limits = cell.map(([x, y], i) => {
    const [u, v] = required(cell[(i + 1) % cell.length]);
    const nx = v - y, ny = x - u;
    return [nx, ny, nx * (x - dx) + ny * (y - dy)];
  });
  return clipPolygon(cell, limits);
}

/** @param {Path[]} grid @param {number} radius */
export function cellIndex(grid, radius) {
  // A slot or a thread can split one visible cell into several polygons.
  // Map each fragment back to its original convex cell before counting.
  /** @type {{points: Path, id: number, min: number, max: number}[][]} */
  const columns = Array.from({ length: Math.ceil(Math.sqrt(grid.length)) || 1 }, () => []);
  /** @param {number} x */
  const index = x => Math.max(0, Math.min(columns.length - 1, Math.floor((x / radius + 1) * columns.length / 2)));
  grid.forEach((points, id) => {
    const min = Math.min(...points.map(p => p[0])), max = Math.max(...points.map(p => p[0]));
    const cell = { points, id, min, max };
    for (let i = index(min); i <= index(max); i++) required(columns[i]).push(cell);
  });
  return (/** @type {number} */ x) => required(columns[index(x)]);
}

/** @param {ReturnType<typeof cellIndex>} candidates @param {number} total @param {Path[]} polygons */
export function countHidden(candidates, total, polygons) {
  const visible = new Set();
  for (const poly of polygons) {
    if (polygonArea(poly) <= 0) continue;
    const x = poly.reduce((sum, p) => sum + p[0], 0) / poly.length;
    const y = poly.reduce((sum, p) => sum + p[1], 0) / poly.length;
    const cell = candidates(x).find(({ points, min, max }) => x >= min && x <= max &&
      points.every(([a, b], i) => {
        const [u, v] = required(points[(i + 1) % points.length]);
        return (u - a) * (y - b) >= (v - b) * (x - a) - 1e-8;
      }));
    if (cell) visible.add(cell.id);
  }
  return total - visible.size;
}
