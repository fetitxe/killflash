import type { Calculation, FieldId, Fields, Mode, Thread } from './contracts.js'

// The editor may hold incomplete numbers (NaN). A valid quantity is branded
// only at the solver boundary, never by a control or an imported text value.
type Plain<T> = T extends number ? number : T
type Values = { [K in FieldId]: Plain<Fields[K]> }
export type Draft = Readonly<Omit<Values, keyof Thread> & Partial<Pick<Values, keyof Thread>> & {
  mode: Mode
  calculation: Calculation
}>
export type Input = keyof Draft
export type Predicate = (draft: Draft) => boolean
export type Rule = Predicate & { readonly inputs: readonly Input[] }
export type Unit = 'mm' | 'degrees' | 'percent' | 'ribs' | 'slots' | 'starts' | 'segments'
export type Option = readonly [string | number, string]
export type Transfer = 'shared' | 'integrated' | 'cartridge' | 'liner' | 'slots'
export type Metadata = {
  context?: readonly Input[]
  label?: string
  hint?: string
  symbol?: string
  unit?: Unit
  nullable?: boolean
  segmented?: boolean
  measured?: boolean
  signed?: boolean
  transfer?: readonly Transfer[]
  protectsSize?: boolean
  exampleSize?: 'sleeve' | 'slotted'
  automatic?: {
    when: Rule
    control: FieldId
    sources: (draft: Draft) => readonly FieldId[]
  }
}
export type Field = Readonly<Metadata & {
  key: FieldId
  label: string
  hint: string
  group: string
  step?: number
  checkbox?: boolean
  options?: readonly Option[]
  show: Rule
  persist: Rule
  dependencies: readonly Input[]
  integer: boolean
  numeric: boolean
  unit?: Unit
  paths: readonly string[]
}>
export type Group = readonly [string, readonly Field[], boolean]
