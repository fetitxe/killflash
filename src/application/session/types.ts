import type { Draft } from '../../domain/catalog-types.js'
import type { Assessment, FieldId, Limit, Parameters, Problem } from '../../domain/contracts.js'
import type { Reply } from '../ports.js'

export type Direction = 'undo' | 'redo'
export type Change = { kind: 'edit' | 'correction' | 'metric', field: FieldId, numeric: boolean }
export type Action = (Change | { kind: 'import' | 'reset' }) & { context: Draft }
export type Bank = {
  drafts: ReadonlyMap<string, Draft>
  positions: ReadonlyMap<string, Draft>
  protectedSizes: ReadonlySet<string>
}
export type Notice = { key: string, params?: Record<string, unknown> }
export type Checkpoint = Readonly<{
  parameters: Draft
  bank: Bank
  lastValid: Draft | undefined
  lastEditedField: FieldId | undefined
  notice: Notice | undefined
}>
export type Timeline<S, A> = {
  past: readonly { state: S, action: A }[]
  future: readonly { state: S, action: A }[]
  group: string | undefined
}
export type Choice = { field: FieldId, value: number, rule?: unknown }
export type Diagnostic = Problem & {
  conflict?: unknown
  cause?: Problem
  checking?: boolean
  verified?: readonly Choice[]
}
export type Result = Extract<Reply<'generate'>, { ok: true }>
export type Phase =
  | { status: 'idle' | 'pending' | 'reading' | 'generating' | 'closed' }
  | { status: 'invalid' | 'failed', error: Diagnostic }
  | { status: 'ready', model: Result }
export interface Session {
  revision: number
  present: Checkpoint
  history: Timeline<Checkpoint, Action>
  phase: Phase
}
export type Command =
  | { type: 'finish' | 'close' | 'begin' | 'read' }
  | { type: 'move', direction: Direction }
  | { type: 'restore', next: Checkpoint }
  | { type: 'record', next: Checkpoint, action: Action }
  | { type: 'generate', revision: number }
  | { type: 'invalid' | 'failed', revision: number, error: Diagnostic }
  | { type: 'ready', revision: number, model: Result, input: Draft }
  | { type: 'verified', revision: number, error: Diagnostic, choices: readonly Choice[] }

export type Later = (milliseconds: number, callback: () => void) => () => void
export type Evaluation = Assessment & { input: Draft, conflict?: Limit }
export interface Ports {
  checkpoint?(state: Checkpoint, validated: boolean): void
  later: Later
  bank: {
    snapshot(): Bank
    restore(bank: Bank): void
    remember(p: Draft): void
    protect(p: Draft): void
    reset(p: Draft): Draft
    change(p: Draft, key: FieldId, value: string): Draft
  }
  edit(field: FieldId, previous: Draft, example?: Draft, correction?: number): Draft
  render(p: Draft, notice?: Notice, focus?: FieldId): void
  decode(raw: unknown): { config: Draft, notice?: Notice }
  assess(input: Draft): Evaluation
  plan(draft: Evaluation, field: FieldId | undefined, previous: Draft | undefined): {
    choices: readonly Choice[], conflict?: unknown
  }
  generation: {
    run(payload: { parameters: Parameters }, receive: (result: Reply<'generate'>) => void,
        failed: (code: Problem['code']) => void, options: { revision: number }): void
    cancel(): void
    dispose(): void
  }
  checks: {
    run(input: Draft, choices: readonly Choice[], revision: number, done: (verified: readonly Choice[]) => void): void
    cancel(): void
  }
  view: {
    lock(): void
    history(): void
    pending(): void
    evaluated(draft: Evaluation): void
    generating(): void
    ready(data: Result, initial: boolean): void
    error(error: Diagnostic, focus: boolean, source: 'configuration' | 'generation' | 'import'): void
    suggestions(error: Diagnostic): void
  }
}
