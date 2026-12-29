import type { Plan, Work } from '../domain/resolution/types.js'
import type { PieceId } from '../domain/contracts.js'

// Handles stay inside the adapter callback. Only concrete arrays and
// validated measurements may be returned to the worker.
declare const handle: unique symbol
export type Solid = { readonly [handle]: 'solid' }
export type Section = { readonly [handle]: 'section' }
export type Point = [number, number]
export type Path = Point[]
export type Vec3 = [number, number, number]
export type Grid = { outer: Path, holes: Path[] }
export type Bounds = { min: Vec3, max: Vec3 }
export type Triangles = { positions: Float32Array, indices: Uint32Array }
export type Surface = Triangles & { volume: number, triangles: number }
export type PieceData = Surface & {
  id: PieceId
  bounds: Bounds
  plan: Path[]
  longitudinal: Path[]
  slotCut: Path[] | undefined
  sectorCut: Path[] | undefined
}
export interface Kernel<S extends Solid = Solid, C extends Section = Section> {
  cross(contours: Path[]): C
  difference(a: C, b: C): C
  extrude(section: C, height: number): S
  revolve(profile: Path): S
  cube(size: Vec3): S
  fromTriangles(mesh: Triangles): S
  rotate(a: S, angles: Vec3): S
  translate(a: S, offset: Vec3): S
  transform(a: S, matrix: number[]): S
  subtract(a: S, b: S): S
  add(a: S, b: S): S
  intersect(a: S, b: S): S
  volume(a: S): number
  isEmpty(a: S): boolean
  bounds(a: S): Bounds
  surface(a: S): Surface
  piece(a: S, id: PieceId, coupon: boolean): PieceData
}

export type BodyPlan = Plan & { p: Work & { markHeight: number, markDepth: number } }
export type CartridgePlan = BodyPlan & {
  minZ: number
  maxZ: number
  bodyRadius: number
  pocketRadius: number
  supportRadius: number
  supportZ: number
  lipZ: number
  bodyFront: number
  retainerZ: number
  seatTop?: number
}
export type ThreadPlan = BodyPlan & {
  p: Work & { retention: 'threaded' }
  thread: NonNullable<Plan['thread']>
}

export type SamplePlan = ReturnType<typeof import('../domain/resolution/coupon.js').couponPlan>
