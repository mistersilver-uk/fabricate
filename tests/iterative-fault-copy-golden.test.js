/** The field register's lang key and slots, pinned code by code, so moving the copy cannot change which copy a fault shows. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { faultSentence } from '../src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js';

import { FIELD_GOLDEN } from './helpers/faultCopyGolden.js';
import { createKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

const { localize } = createKeyedI18n({ fillSlots: true });
const slotNames = (text) =>
  [...new Set(String(text).match(/\{\w+\}/g))].sort((a, b) => a.localeCompare(b));

/** The slots a material mark fills: its place in the list and the subject it names. */
const materialSlots = ({ material, name }) =>
  Object.fromEntries(
    Object.entries({ n: material, name }).filter(([, value]) => value !== undefined)
  );

describe('the field register golden table', () => {
  for (const { fault, key } of FIELD_GOLDEN) {
    it(`words ${fault.code}${fault.reason ? `:${fault.reason}` : ''}${fault.material ? ' for a material' : ''} as captured`, () => {
      let call = null;
      const read = faultSentence(fault, (askedKey, askedFallback) => {
        call = { key: askedKey, slots: slotNames(askedFallback) };
        return localize(askedKey);
      });
      assert.deepEqual(call, { key, slots: slotNames(localize(key)) });
      assert.equal(read, rendered(key, materialSlots(fault)));
    });
  }

  it('words an absent fault as the unreadable setting', () => {
    assert.equal(
      faultSentence(null, (key) => localized(key)),
      localized('FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry')
    );
  });
});
