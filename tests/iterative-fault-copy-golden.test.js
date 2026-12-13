/** The field register's sentences, pinned code by code, so moving the copy cannot reword one. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { faultSentence } from '../src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js';

import { FIELD_GOLDEN } from './helpers/faultCopyGolden.js';
import { localized } from './helpers/localizedCopy.js';

describe('the field register golden table', () => {
  for (const { fault, key, fallback, output } of FIELD_GOLDEN) {
    it(`words ${fault.code}${fault.reason ? `:${fault.reason}` : ''}${fault.material ? ' for a material' : ''} as captured`, () => {
      let call = null;
      const read = faultSentence(fault, (askedKey, askedFallback) => {
        call = { key: askedKey, fallback: askedFallback };
        return askedFallback;
      });
      assert.deepEqual(call, { key, fallback });
      assert.equal(read, output);
    });
  }

  it('words an absent fault as the unreadable setting', () => {
    assert.equal(
      faultSentence(null, (key) => localized(key)),
      localized('FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry')
    );
  });
});
