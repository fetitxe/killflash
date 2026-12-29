import type { Reply } from '../../src/application/ports.js'
import type { Checkpoint, Ports, Session } from '../../src/application/session/types.js'
import { reduce } from '../../src/application/session/reducer.js'
import { createSession } from '../../src/application/session/editor.js'
import { createSlot } from '../../src/application/session/jobs.js'

declare const ports: Ports
declare const saved: Checkpoint
declare const session: Session
declare const proposal: Extract<Reply<'check'>, { ok: true }>
declare const result: Extract<Reply<'generate'>, { ok: true }>
const editor = createSession(saved.parameters, ports)
reduce(session, { type: 'ready', revision: result.revision, model: result, input: saved.parameters })
// @ts-expect-error Proposal verdicts contain no mesh and cannot authorize export.
reduce(session, { type: 'ready', revision: proposal.revision, model: proposal, input: saved.parameters })
// @ts-expect-error A lookup must explicitly select an authorized revision.
editor.model()
// @ts-expect-error Corrections need a verified diagnostic and a current value.
editor.edit({ kind: 'correction', field: 'height', numeric: true }, '12')
// @ts-expect-error Movement must use an existing direction.
editor.move('restore')
// @ts-expect-error Draft banks in the history are read-only.
saved.bank.drafts.clear()
// @ts-expect-error Restore points cannot carry a published mesh.
const wrong: Checkpoint = { ...saved, model: result }
declare const worker: ReturnType<typeof createSlot<'check'>>
// @ts-expect-error Never transfer the entire assembly for a proposal.
worker.run({ parameters: result.parameters }, () => {}, () => {})
worker.run({ parameters: result.parameters, checkOnly: true }, response => {
  // @ts-expect-error Checking a suggestion never returns component buffers.
  if (response.ok) response.components
}, () => {})
