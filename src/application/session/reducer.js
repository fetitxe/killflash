/** @import { Session, Checkpoint, Command } from './types.js' */
import { emptyHistory, record, move } from './history.js';

/** @param {Checkpoint} present @returns {Session} */
export function initialSession(present) {
  return { present, revision: 0, history: emptyHistory(), phase: { status: 'idle' } };
}

// Revisions belong to the live session, never to an undo checkpoint.
/** @param {Session} state @param {Command} command @returns {Session} */
export function reduce(state, command) {
  const { phase, history, present, revision } = state;
  if (phase.status === 'closed') return state;
  if ('revision' in command && command.revision !== revision) return state;
  switch (command.type) {
    case 'finish':
      return history.group ? { ...state, history: { ...history, group: undefined } } : state;
    case 'close':
      return { ...state, revision: revision + 1, phase: { status: 'closed' }, history: emptyHistory() };
    case 'begin':
      return { ...state, revision: revision + 1, phase: { status: 'pending' } };
    case 'restore':
      return { present: command.next, revision: revision + 1, history: emptyHistory(), phase: { status: 'pending' } };
    case 'read':
      return { ...state, revision: revision + 1, phase: { status: 'reading' },
        history: { ...history, group: undefined } };
    case 'move': {
      const next = move(history, command.direction, present);
      if (!next) return state;
      return { present: next.state, revision: revision + 1, history: next.history, phase: { status: 'pending' } };
    }
    case 'record': {
      const { action, next } = command;
      if (phase.status !== (action.kind === 'import' ? 'reading' : 'pending')) return state;
      const group = action.kind === 'edit' && action.numeric ? action.field : undefined;
      return { ...state, present: next, phase: { status: 'pending' },
        history: record(history, present, action, group) };
    }
    case 'generate':
      return phase.status === 'pending' ? { ...state, phase: { status: 'generating' } } : state;
    case 'invalid':
      if (phase.status !== 'pending' && phase.status !== 'reading') return state;
      return { ...state, present: phase.status === 'reading' ? { ...present, notice: undefined } : present,
        phase: { status: 'invalid', error: command.error } };
    case 'failed':
      return phase.status === 'generating' ? { ...state, phase: { status: 'failed', error: command.error } } : state;
    case 'verified':
      if (phase.status !== 'invalid' || phase.error !== command.error || !phase.error.checking) return state;
      return { ...state, phase: { status: 'invalid', error: {
        ...phase.error, checking: false, verified: command.choices,
      } } };
    case 'ready':
      if (phase.status !== 'generating' || command.model.revision !== revision || command.model.kind !== 'generate')
        return state;
      return { ...state, present: { ...present, lastValid: command.input },
        phase: { status: 'ready', model: command.model } };
  }
}

/** @param {Session} state @param {number} revision */
export function exportable(state, revision) {
  return state.phase.status === 'ready' && state.revision === revision && state.phase.model.revision === revision
    ? state.phase.model : null;
}
