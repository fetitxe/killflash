import { strict as assert } from 'node:assert';
import { createSession } from '../src/application/session/editor.js';
import { header } from '../src/application/protocol.js';
import { createDrafts, matrixDefaults } from '../src/matrix.js';
import { serializeConfig, toEditorConfig, validateConfig } from '../src/io/config.js';
import { assess } from '../src/prediction.js';

// The only substitute for the browser is synchronous delivery of the real
// kernel result. The benchmark consumes the model authorized for export.
export function replaySession(cases, run) {
  const noop = () => {};
  const unexpected = () => assert.fail('Unexpected editor operation');
  const encode = p => JSON.stringify(serializeConfig(validateConfig(p).p));
  const inputs = cases.map(({ id, config }) => ({ id, json: encode(config) }));
  let job = 0, last;
  const session = createSession(matrixDefaults(), {
    bank: createDrafts(), render: noop, edit: unexpected, later: unexpected,
    assess, decode: toEditorConfig, plan: unexpected,
    view: { lock() { assert.equal(session.model(session.revision), null); },
      history: noop, ready: noop, pending: noop, evaluated: noop, generating: noop,
      suggestions: unexpected, error(error) { assert.fail(error.code); } },
    checks: { cancel: noop, run: unexpected },
    generation: {
      cancel: noop, dispose: noop,
      run({ parameters }, receive, fail, { revision }) {
        last = run(parameters, model => {
          receive({ ...model, ...header('generate', ++job, revision), ok: true });
          const published = session.model(revision);
          assert.equal(published?.components, model.components);
          assert.equal(session.model(revision - 1), null);
          return published;
        });
      },
    },
  });
  // Bookend both ends so the first and last design also round-trip.
  session.start();
  return async pass => {
    const rows = [];
    for (const { id, json } of pass === 1 ? [...inputs].reverse() : inputs) {
      const before = session.revision;
      if (!pass) await session.importFile({ size: json.length, text: async () => json });
      else session.move(pass === 1 ? 'undo' : 'redo');
      assert.equal(session.revision, before + 1);
      assert.equal(session.status, 'ready');
      assert.equal(encode(session.draft), json, id);
      rows.push({ id, ...last });
    }
    if (!pass) session.reset();
    else {
      const direction = pass === 1 ? 'undo' : 'redo';
      session.move(direction);
      assert.equal(session[direction], undefined);
      if (pass === 2) session.dispose();
    }
    return rows;
  };
}
