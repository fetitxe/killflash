import type { Calculation, Fields, Mode, Resolution, Thread } from '../contracts.js'
import type { quiet } from './limits.js'

export type Checks = typeof quiet
export type Fail = (code: string, fields: string[], params?: Record<string, unknown>) => never

// Arithmetic uses plain millimetres. Nominal units belong to the checked
// design boundary, before derived values replace automatic inputs.
type Plain<T> = T extends number ? number : T
type ThreadInput = { [K in keyof Thread]: Plain<Thread[K]> }
type Retention = ({ retention: 'threaded' } & ThreadInput)
  | ({ retention: Exclude<Fields['retention'], 'threaded'> } & Partial<ThreadInput>)

export type Work = { [K in Exclude<keyof Fields, keyof Thread | 'retention'>]: Plain<Fields[K]> } & Retention & {
  mode: Mode
  schemaVersion: number
  design: string
  calculation: Calculation
  lensKnown?: boolean
  lensDistance?: number
  mark?: boolean
  markHeight?: number
  markDepth?: number
}
export type GridInput = Pick<Work, 'hexSize' | 'diameter' | 'height' | 'wall' | 'rim' |
  'clearance' | 'rotation' | 'segments'> & {
  construction?: Work['construction']
  openingRadius?: number
}
export type Profile = {
  cos: number
  fitEntrance: number
  fitEnd: number
  fitAt(z: number): number
  innerAt(z: number): number
  outerAt(z: number): number
  sleeveInnerEntrance?: number | undefined
  sleeveInnerEnd?: number | undefined
  sleeveOuterEntrance?: number | undefined
  sleeveOuterEnd?: number | undefined
}
export type Ribs = {
  profile: number[][]
  dimensions: { centers: number[], gap: number, fit: number, minimum: number }
} | null
export type ThreadProfile = {
  male: boolean
  start: number
  end: number
  length: number
  full: number
  lead: number
  flank: number
  lowFlat: number
  turns: number
  crestOverlap: number
  minorA: number
  majorA: number
  minorB: number
  majorB: number
}
type Groove = {
  id: number
  x: number
  z: number
  diameter: number
  edges: { surface: number, root: number, wall: number }[]
  wall: number
  meanDiameter: number
  depth: number
  width: number
  start: number
  end: number
  h: number
} & ({ seat: number, stretch: number, cord: number } | { passage: number })
export type RingProfile = {
  count: number
  grooves: Groove[]
  slope: number
  lower: number
  span: number
  lands: number[]
  external: boolean
  onRim: boolean
  h: number
  depth: number
  passage: number | null
  wall: number
  cartridgeFirst: boolean
}
// The fit report contains only the interfaces present in this assembly.
export type AssemblyFit = {
  thread?: { turns: number, lead: number, overlap: number }
  entry?: number
  flange?: number
  shoulder?: number
  land?: number
  bandMargin?: number
  transit?: number
  travel?: { radial: number, low: number, high: number }
  loading?: Loading
  plug?: { straight: number, entry: number }
}
export type Pocket = {
  drift: number
  supportRadius: number
  cartridgeRadius: number
  plugRadius: number | undefined
  bodyRadius: number
}
export type Plan = Profile & {
  p: Work
  gridInput: GridInput
  openingRadius: number
  opticalFree: number
  ribs?: Ribs
  thread?: ThreadProfile
  oRings?: RingProfile | null
  assemblyFit?: AssemblyFit
  lens?: { gridGap: number, tipGap: number | null } | null
  sleeveTransit?: number
  markZ?: number
  minZ?: number
  maxZ?: number
  gridStart?: number
  ringStart?: number
  lipZ?: number
  retainerZ?: number
  supportZ?: number
  bodyFront?: number
  cartridgeRadius?: number
  pocketRadius?: number
  supportRadius?: number
  plugRadius?: number | undefined
}

export type Loading = {
  back: boolean
  diameter: number
  passage: number
  radial: number
  linerGap?: number
  ringGap?: number
  first?: 'sleeve' | 'rings' | null
}

export type ResolvedDesign = Resolution & Readonly<Omit<Plan, keyof Resolution>> & {
  readonly assemblyFit: AssemblyFit
  readonly oRings: RingProfile | null
  readonly lens: Exclude<Plan['lens'], undefined>
}
