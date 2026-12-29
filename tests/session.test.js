import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/application/session/editor.js';
import { proposals } from '../src/application/session/proposals.js';
import { createSlot } from '../src/application/session/jobs.js';
import { header } from '../src/application/protocol.js';
import { assess } from '../src/prediction.js';
import { createDrafts, matrixDefaults } from '../src/matrix.js';
import { toEditorConfig } from '../src/io/config.js';

// Canceled callbacks may still have been queued. Keep them available for
// explicit out-of-order delivery in addition to the simulated clock.
function clock() {
  let now = 0;
  const timers = [];
  function later(ms, callback) {
    const item = { at: now + ms, callback, canceled: false };
    timers.push(item);
    return () => { item.canceled = true; };
  }
  function tick(ms) {
    const end = now + ms;
    while (true) {
      const t = timers.filter(t => !t.canceled && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!t) break;
      t.canceled = true;
      now = t.at;
      t.callback();
    }
    now = end;
  }
  return { timers, later, tick };
}

const empty = () => {};
const file = obj => ({ size: 12, text: async () => JSON.stringify(obj) });
const choice = { field: 'height', value: 8 };

function editor() {
  const timers = clock();
  const jobs = [], batches = [], ready = [], errors = [];
  let input;
  const bank = createDrafts();
  const session = createSession(matrixDefaults(), {
    bank, later: timers.later, assess, decode: toEditorConfig,
    plan: () => ({ choices: [choice] }),
    render(p) { input = p; },
    edit(field, previous, example, correction) {
      if (correction !== undefined) input = { ...input, [field]: correction };
      return input;
    },
    view: {
      lock() { assert.equal(session.model(session.revision), null); },
      ready(model) { ready.push(model); },
      history: empty, evaluated: empty, generating: empty, pending: empty, suggestions: empty,
      error(e) { errors.push(e.code); },
    },
    generation: {
      run({ parameters }, receive, fail, { revision }) {
        const response = { ...header('generate', jobs.length + 1, revision), ok: true, parameters };
        jobs.push({ revision, succeed: () => receive(response), fail });
      },
      cancel: empty, dispose: empty,
    },
    checks: {
      run(input, choices, revision, done) { batches.push({ revision, done }); },
      cancel: empty,
    },
  });
  function type(height) {
    input = { ...input, height };
    session.edit({ kind: 'edit', field: 'height', numeric: true }, String(height));
  }
  session.start();
  return { session, jobs, ready, errors, batches, type, ...timers };
}

test('debounce binds a captured draft to one revision and cannot overwrite a failure', () => {
  const { session, jobs, timers, tick, type, ready, errors } = editor();
  jobs[0].succeed();
  const revision = session.revision;
  assert.equal(session.model(revision), ready[0]);
  type(11);
  assert.equal(session.model(revision), null);
  tick(549);
  type(12);
  timers[0].callback();
  tick(549);
  assert.equal(jobs.length, 1);
  tick(1);
  assert.equal(session.revision, revision + 2);
  assert.equal(jobs[1].revision, session.revision);
  jobs[1].fail('error.timeout');
  jobs[0].succeed();
  jobs[1].succeed();
  assert.equal(session.status, 'failed');
  assert.equal(session.model(session.revision), null);
  session.submit();
  jobs[2].succeed();
  jobs[2].fail('error.workerRun');
  assert.equal(session.model(session.revision).parameters.height, 12);
  assert.equal(session.model(revision), null);
  assert.deepEqual(errors, ['error.timeout']);
  session.move('undo');
  assert.equal(session.draft.height, 8);
  assert.equal(session.undo, undefined);
});

test('overlapping file reads, decode failure and undo never share a revision or a history entry', async () => {
  const { session, jobs, errors, type } = editor();
  jobs[0].succeed();
  const a = Promise.withResolvers(), b = Promise.withResolvers();
  const first = session.importFile({ size: 15, text: () => a.promise });
  const second = session.importFile({ size: 15, text: () => b.promise });
  assert.equal(session.status, 'reading');
  b.resolve(JSON.stringify({ height: 11, diameter: 40 }));
  await second;
  jobs.at(-1).succeed();
  const revision = session.revision;
  a.reject(new Error('stale'));
  await first;
  assert.deepEqual(errors, []);
  assert.equal(session.model(revision).parameters.height, 11);
  const c = Promise.withResolvers();
  const third = session.importFile({ size: 1, text: () => c.promise });
  assert.equal(session.notice, undefined);
  session.move('undo');
  c.resolve('{"height":16}');
  await third;
  assert.equal(session.draft.height, 8);
  assert.equal(session.undo, undefined);
  assert.equal(session.redo.kind, 'import');
  await session.importFile({ size: 100001, text: () => assert.fail() });
  assert.equal(session.error.cause.code, 'error.fileSize');
  await session.importFile({ size: 2, text: async () => '{x' });
  assert.equal(session.error.cause.code, 'error.invalidConfig');
  assert.equal(session.redo.kind, 'import');
  session.move('redo');
  assert.equal(session.draft.height, 11);
  assert.ok(session.notice?.key);
  type(13);
  assert.equal(session.model(revision), null);
  await session.importFile(file({ diameter: 40, height: 14 }));
  session.move('undo');
  assert.equal(session.draft.height, 13);
});

test('only the current completed proposal batch can create a correction, as one undoable edit', () => {
  const { session, batches, type, tick } = editor();
  type(NaN);
  tick(550);
  const first = session.error;
  assert.equal(session.correct(first, 'height', 8), false);
  session.submit();
  batches[0].done([choice]);
  assert.equal(session.error.checking, true);
  batches[1].done([choice]);
  const active = session.error;
  batches[1].done([]);
  assert.equal(session.correct(first, 'height', 8), false);
  assert.equal(session.correct(active, 'height', 9), false);
  assert.equal(session.correct(active, 'height', 8), true);
  assert.equal(session.undo.kind, 'correction');
  assert.equal(session.correct(active, 'height', 8), false);
  session.move('undo');
  assert.ok(Number.isNaN(session.draft.height));
  assert.equal(session.status, 'invalid');
  session.move('undo');
  assert.equal(session.draft.height, 8);
  assert.equal(session.undo, undefined);
});

test('a closed editor cannot restart or retain an export through any pending operation', async () => {
  const { session, timers, jobs, ready, type } = editor();
  type(7);
  const pending = Promise.withResolvers();
  const file = session.importFile({ size: 1, text: () => pending.promise });
  session.dispose();
  jobs[0].succeed();
  timers[0].callback();
  pending.resolve('{}');
  await file;
  session.start();
  session.reset();
  session.submit();
  assert.equal(session.status, 'closed');
  assert.equal(session.undo, undefined);
  assert.equal(jobs.length, 1);
  assert.deepEqual(ready, []);
  assert.equal(session.model(session.revision), null);
});

test('one deadline covers the entire batch and a stale timer cannot stop the next batch', () => {
  const { later, timers, tick } = clock();
  const sent = [], delivered = [];
  const jobs = createSlot(() => ({
    postMessage(data) {
      const handler = this.onmessage;
      sent.push({ data, reply: () => handler({ data: { ...header('check', data.id, data.revision), ok: true, checkOnly: true } }) });
    },
    terminate: empty,
  }), later, { kind: 'check', timeoutMs: 25000 });
  const queue = proposals(jobs, assess, later, 25000);
  const run = revision => queue.run(matrixDefaults(), [choice, { ...choice, value: 9 }], revision, list => delivered.push(list));
  run(22);
  tick(24000);
  sent[0].reply();
  assert.deepEqual(sent.map(s => s.data.revision), [22, 22]);
  tick(1000);
  assert.deepEqual(delivered, [[choice]]);
  run(23);
  timers[0].callback();
  sent[1].reply();
  sent[2].reply();
  sent[3].reply();
  assert.deepEqual(delivered.map(list => list.length), [1, 2]);
  assert.ok(timers.every(t => t.canceled));
});

test('an old idle timeout or error cannot dispose a reused worker, even with its former callbacks queued', () => {
  const { later, timers, tick } = clock();
  const emitted = [], failures = [];
  let task;
  const slot = createSlot(() => (task = {
    postMessage(data) { this.request = data; }, terminate() { this.closed = true; },
  }), later, { kind: 'optics' });
  const run = revision => slot.run({}, r => emitted.push(r.id), code => failures.push(code), { revision });
  run(5);
  const stale = task.onmessage;
  stale({ data: { ...task.request, result: {} } });
  const idleError = task.onerror, expire = timers.at(-1).callback;
  run(6);
  expire();
  idleError();
  stale({ data: { ...task.request, result: {} } });
  assert.ok(!task.closed);
  assert.deepEqual(emitted, [1]);
  task.onmessage({ data: { ...task.request, result: {} } });
  tick(30000);
  assert.ok(task.closed);
  assert.deepEqual(emitted, [1, 2]);
  assert.deepEqual(failures, []);
});
