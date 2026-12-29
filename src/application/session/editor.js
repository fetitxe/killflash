/** @import { Draft } from '../../domain/catalog-types.js' */
/** @import { FieldId, Problem } from '../../domain/contracts.js' */
/** @import { Ports, Command, Change, Direction, Diagnostic, Notice, Evaluation, Checkpoint } from './types.js' */
import { bankFields, fieldFor } from '../../domain/catalog.js';
import { initialSession, reduce, exportable } from './reducer.js';

/** @param {Problem['code']} code @returns {Problem} */
const problem = code => ({ code, params: {}, fields: [] });

/** @param {Draft} initial @param {Ports} ports */
export function createSession(initial, ports) {
  const { bank, view, generation, checks } = ports;
  let state = initialSession({ parameters: initial, bank: bank.snapshot(), notice: undefined,
    lastValid: undefined, lastEditedField: undefined });
  /** @type {(() => void) | undefined} */
  let unschedule;
  let restoredRevision = -1;

  /** @param {Command} command */
  function dispatch(command) {
    const next = reduce(state, command);
    if (next === state) return false;
    state = next;
    if (command.type === 'record' || command.type === 'move' || command.type === 'ready')
      ports.checkpoint?.(state.present, command.type === 'ready');
    return true;
  }

  // Revoke the export first, even if cancellation synchronously fires a callback.
  /** @param {Extract<Command, {type: 'move' | 'restore'}> | {type: 'begin' | 'read' | 'close'}} command */
  function interrupt(command) {
    if (!dispatch(command)) return false;
    unschedule?.();
    unschedule = undefined;
    generation.cancel();
    checks.cancel();
    view.lock();
    return true;
  }

  /** @param {number} revision @param {boolean} [focus] @param {boolean} [first] @param {Evaluation} [prepared] */
  function evaluate(revision, focus = false, first = false, prepared) {
    if (revision !== state.revision || state.phase.status !== 'pending') return;
    unschedule = undefined;
    const draft = prepared ?? ports.assess(state.present.parameters);
    if (!prepared) view.evaluated(draft);
    if (draft.error) {
      const { conflict, choices } = ports.plan(draft, state.present.lastEditedField, state.present.lastValid);
      const error = { ...draft.error, conflict, verified: [], checking: choices.length > 0 };
      if (!dispatch({ type: 'invalid', revision, error })) return;
      generation.dispose();
      view.error(error, focus, 'configuration');
      if (choices.length && revision === state.revision) {
        checks.run(draft.input, choices, revision, accepted => {
          if (!dispatch({ type: 'verified', revision, error, choices: accepted })) return;
          if (state.phase.status === 'invalid') view.suggestions(state.phase.error);
        });
      }
      return;
    }
    if (!dispatch({ type: 'generate', revision })) return;
    view.generating();
    /** @param {Problem} error */
    const fail = error => {
      if (dispatch({ type: 'failed', revision, error })) view.error(error, focus, 'generation');
    };
    generation.run({ parameters: draft.result.p }, data => {
      if (!data.ok) { fail(data.error); return; }
      if (dispatch({ type: 'ready', revision, model: data, input: draft.input })) view.ready(data, first);
    }, code => fail(problem(code)), { revision });
  }

  /** @param {Change} change @param {string} value @param {number} [correction] */
  function edit(change, value, correction) {
    if (!interrupt({ type: 'begin' })) return;
    const { parameters: previous, notice, lastValid } = state.present;
    const { field, numeric } = change;
    const switchBank = bankFields.includes(field);
    let next;
    if (switchBank) {
      next = bank.change(previous, field, value);
    } else {
      const example = field === 'stop' || field === 'oRingCount' ? bank.change(previous, field, value) : undefined;
      if (fieldFor(field).protectsSize) bank.protect(previous);
      next = ports.edit(field, previous, example, correction);
    }
    dispatch({ type: 'record', action: { ...change, context: previous }, next: {
      parameters: next, bank: bank.snapshot(), notice: switchBank ? undefined : notice,
      lastEditedField: switchBank ? undefined : field, lastValid: numeric ? lastValid : undefined,
    } });
    if (switchBank) ports.render(next, undefined, field);
    view.history();
    view.pending();
    const revision = state.revision;
    const prepared = ports.assess(next);
    view.evaluated(prepared);
    unschedule = ports.later(550, () => evaluate(revision, false, false, prepared));
  }

  /** @param {'reset' | 'import'} kind @param {Draft} parameters @param {Notice} [notice] */
  function replace(kind, parameters, notice) {
    dispatch({ type: 'record', action: { kind, context: state.present.parameters }, next: {
      parameters, notice, bank: bank.snapshot(), lastValid: undefined, lastEditedField: undefined,
    } });
    ports.render(parameters, notice);
    view.history();
    evaluate(state.revision, kind === 'import');
  }

  /** @param {{size: number, text(): Promise<string>}} file */
  async function importFile(file) {
    if (!interrupt({ type: 'read' })) return;
    const revision = state.revision;
    view.pending();
    let design;
    try {
      if (file.size > 100000) throw problem('error.fileSize');
      const raw = await file.text();
      if (revision !== state.revision) return;
      design = ports.decode(JSON.parse(raw));
    } catch (reason) {
      if (revision !== state.revision) return;
      const cause = reason && typeof reason === 'object' && 'code' in reason &&
        typeof reason.code === 'string' && reason.code.startsWith('error.')
        ? /** @type {Problem} */ (reason) : problem('error.invalidConfig');
      const error = { ...problem('error.import'), cause };
      if (dispatch({ type: 'invalid', revision, error })) view.error(error, true, 'import');
      return;
    }
    bank.remember(state.present.parameters);
    bank.protect(design.config);
    replace('import', design.config, design.notice);
  }

  /** @param {Direction} direction */
  function move(direction) {
    if (!interrupt({ type: 'move', direction })) return;
    bank.restore(state.present.bank);
    ports.render(state.present.parameters, state.present.notice);
    view.history();
    evaluate(state.revision);
  }
  /** @param {Diagnostic} error @param {FieldId} field @param {number} value */
  function correct(error, field, value) {
    const { phase } = state;
    if (phase.status !== 'invalid' || phase.error !== error || error.checking ||
        !error.verified?.some(c => c.field === field && c.value === value)) return false;
    edit({ kind: 'correction', field, numeric: true }, String(value), value);
    return true;
  }

  return {
    /** @param {Change & {kind: 'metric' | 'edit'}} change @param {string} value */
    edit(change, value) { edit(change, value); },
    move, importFile, correct,
    /** @param {Checkpoint} next */
    restore(next) {
      if (!interrupt({ type: 'restore', next })) return;
      restoredRevision = state.revision;
      bank.restore(next.bank);
      ports.render(next.parameters, next.notice);
      view.history();
      view.pending();
      evaluate(state.revision);
    },
    start() {
      if (state.phase.status !== 'idle') return;
      ports.render(initial);
      interrupt({ type: 'begin' });
      evaluate(state.revision, false, true);
    },
    submit() {
      dispatch({ type: 'finish' });
      if (interrupt({ type: 'begin' })) evaluate(state.revision, true);
    },
    reset() {
      if (interrupt({ type: 'begin' })) replace('reset', bank.reset(state.present.parameters));
    },
    finish() { dispatch({ type: 'finish' }); },
    dispose() {
      if (interrupt({ type: 'close' })) generation.dispose();
    },
    get undo() { return state.history.past.at(-1)?.action; },
    get redo() { return state.history.future.at(-1)?.action; },
    get recovering() { return state.revision === restoredRevision; },
    get revision() { return state.revision; },
    get status() { return state.phase.status; },
    get error() { return 'error' in state.phase ? state.phase.error : undefined; },
    get draft() { return state.present.parameters; },
    get notice() { return state.phase.status === 'reading' ? undefined : state.present.notice; },
    get preferred() { return state.present.lastEditedField; },
    /** @param {number} revision */
    model(revision) { return exportable(state, revision); },
  };
}
