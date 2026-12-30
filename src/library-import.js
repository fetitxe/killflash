import { serializeConfig, validateConfig } from './io/config.js';
import { workerSlot } from './worker-slot.js';
import { thumbnail } from './thumbnail.js';

// Keep bulk validation separate from the editor, its undo stack and analytics.
// At most one model is live. Only compact records reach the write transaction.
export async function prepareImport(designs, spawn, signal, progress) {
  const slot = workerSlot(spawn, { kind: 'generate' });
  const changes = [];
  try {
    for (const design of designs) {
      signal.throwIfAborted();
      progress(design.name, changes.length + 1, designs.length);
      const model = await generateSaved(slot, design, signal);
      changes.push({ design: { ...design, config: serializeConfig(model.parameters) }, thumbnail: thumbnail(model) });
    }
    return changes;
  } finally { slot.dispose(); }
}

export function generateSaved(slot, design, signal) {
  signal.throwIfAborted();
  const parameters = validateConfig(design.config).p;
  return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    function fail() {
      signal.removeEventListener('abort', cancel);
      reject(Object.assign(new Error('invalidModel'), { design: design.name }));
    }
    slot.run({ parameters }, result => {
      signal.removeEventListener('abort', cancel);
      if (result.ok) resolve(result);
      else fail();
    }, fail);
  });
}
