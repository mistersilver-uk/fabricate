import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createJournalEffectSequence,
  setJournalWriteProgressSink,
} from '../src/systems/journalEffectSequence.js';

test('a throwing flush callback never keeps a landed write from the progress sink', async (t) => {
  const heard = [];
  setJournalWriteProgressSink((run) => {
    heard.push(run);
  });
  t.after(() => setJournalWriteProgressSink(null));
  const sequence = createJournalEffectSequence({
    persist: async () => ({ id: 'run-1' }),
    onFlush: () => {
      throw new Error('flush listener failed');
    },
  });

  await sequence.commit({});

  assert.deepEqual(heard, [{ id: 'run-1' }]);
});
