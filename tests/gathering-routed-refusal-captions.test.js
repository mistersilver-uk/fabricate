/**
 * The Routed Results rail's refusal captions, read pure: one per cause in the router's order, one
 * sentence for one outcome and another for several joined by the list formatter, and the count
 * check's Botch row never named, since the GM fixes the outcome it copies.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ROUTED_TIER_AMBIGUOUS,
  ROUTED_TIER_UNROUTED,
} from '../src/systems/gatheringRoutedGroups.js';
import { routedRefusalCaptions } from '../src/ui/svelte/apps/manager/gathering-task/gatheringRoutedRefusalCaptions.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Preview.';
const text = (key, _fallback, data) => `${key}${JSON.stringify(data)}`;
const formatList = (names) => `list(${names.join('|')})`;
const tier = (id, name, refused = null) => ({ id, name, ...(refused && { refused }) });

describe("the Routed rail's refusal captions", () => {
  it('draws none while no outcome is refused', () => {
    assert.deepEqual(routedRefusalCaptions([tier('a', 'A')], { text, formatList }), []);
  });

  it('says each cause once, in the router order, one name or several', () => {
    const tiers = [
      tier('shared', 'Poor', ROUTED_TIER_AMBIGUOUS),
      tier('rich', 'Rich', ROUTED_TIER_UNROUTED),
      tier('grand', 'Grand', ROUTED_TIER_UNROUTED),
    ];
    assert.deepEqual(routedRefusalCaptions(tiers, { text, formatList }), [
      {
        code: ROUTED_TIER_UNROUTED,
        text: text(`${KEY}OutcomesUnroutedMany`, '', { names: 'list(Rich|Grand)' }),
      },
      { code: ROUTED_TIER_AMBIGUOUS, text: text(`${KEY}OutcomesSharedOne`, '', { name: 'Poor' }) },
    ]);
  });

  it("never names the count check's Botch row, which copies its lowest outcome", () => {
    const tiers = [
      tier('count-botch', 'Botch', ROUTED_TIER_UNROUTED),
      tier('low', 'Low', ROUTED_TIER_UNROUTED),
    ];
    assert.deepEqual(routedRefusalCaptions(tiers, { text, formatList }), [
      { code: ROUTED_TIER_UNROUTED, text: text(`${KEY}OutcomesUnroutedOne`, '', { name: 'Low' }) },
    ]);
  });
});
