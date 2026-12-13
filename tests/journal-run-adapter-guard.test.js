import assert from 'node:assert/strict';
import test from 'node:test';

import {
  JOURNAL_RUN_ADAPTER_CODES,
  installEngineAuthority,
} from '../src/systems/journalRunAdapterGuard.js';

test('the journal run adapter codes keep their stable values', () => {
  assert.deepEqual(
    { ...JOURNAL_RUN_ADAPTER_CODES },
    { ENGINE_ADAPTER_UNAVAILABLE: 'JOURNAL_RUN_ENGINE_ADAPTER_UNAVAILABLE' }
  );
});

test('an engine with an authority adapter receives the authority and is returned', () => {
  const installed = [];
  const engine = {
    installVersionedRunAuthority: (authority) => {
      installed.push(authority);
    },
  };
  const authority = { id: 'authority' };
  assert.equal(installEngineAuthority(engine, authority), engine);
  assert.deepEqual(installed, [authority]);
});

test('an engine without an authority adapter is refused with a coded TypeError', () => {
  for (const engine of [undefined, {}]) {
    assert.throws(() => installEngineAuthority(engine, {}), {
      name: 'TypeError',
      code: JOURNAL_RUN_ADAPTER_CODES.ENGINE_ADAPTER_UNAVAILABLE,
    });
  }
});
