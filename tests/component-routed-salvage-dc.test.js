import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { routedSalvageDc } from '../src/ui/svelte/apps/manager/component/routedSalvageDc.js';

describe('the DC a routed salvage note states', () => {
  it('is the relative check’s anchor, and 15 where the check authors none', () => {
    assert.equal(routedSalvageDc({ type: 'relative', dc: 12.9 }, {}), 12);
    assert.equal(routedSalvageDc({ type: 'relative' }, {}), 15);
  });

  it('shifts to the component’s own override', () => {
    assert.equal(routedSalvageDc({ type: 'relative', dc: 12 }, { salvage: { dcOverride: 14 } }), 14);
  });

  it('is none for a fixed-range check or a count check, or with no check at all', () => {
    assert.equal(routedSalvageDc({ type: 'fixed', dc: 12 }, {}), null);
    assert.equal(
      routedSalvageDc({ type: 'relative', dc: 12, evaluation: { product: 'count' } }, {}),
      null
    );
    assert.equal(routedSalvageDc(null, {}), null);
  });
});
