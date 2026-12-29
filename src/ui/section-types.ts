import type { FieldId } from '../domain/contracts.js'
import type { Plan, Work } from '../domain/resolution/types.js'
import type { Polygon } from '../application/ports.js'

type Bearing = 'frontBearing' | 'rearBearing' | 'seatBearing' | 'tipBearing'
type Dimensions = Pick<Plan, 'fitEntrance' | 'fitEnd' | 'opticalFree' | 'gridStart' |
  'ringStart' | 'supportZ' | 'bodyFront' | 'sleeveInnerEntrance' | 'sleeveOuterEntrance' |
  'sleeveInnerEnd' | 'oRings' | 'thread' | 'lens'> &
  { ribs?: NonNullable<Plan['ribs']>['dimensions'] | null } &
  Partial<Record<Bearing | 'cartridgeDiameter' | 'pocketDiameter' | 'gridDiameter' |
    'plugDiameter' | 'shiftedOpticalFree' | 'frameActual', number | undefined>>

export type SectionModel = {
  parameters: Work
  stats: { diameter: number, minZ: number, maxZ: number }
  dimensions: Dimensions
  components: readonly { slotCut?: readonly Polygon[] }[]
}

export type Dimension = {
  id: string
  field: FieldId | null
  title: string | undefined
  axis: 'x' | 'z' | 'plan' | 'slot'
  from: number
  to: number
  at: number
  value: number
}

export type Linear = (...args:
  | [id: FieldId, from: number, to: number, at: number]
  | [id: string, from: number, to: number, at: number, field: FieldId | null,
    title?: string | undefined, value?: number | undefined]
) => void
