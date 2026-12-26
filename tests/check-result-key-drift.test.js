/**
 * A crafting or salvage prepared check's result keeps the keys it had before gathering's trigger
 * facts: they are asked for only by the gathering descriptor's private flags, so a check without
 * them, open or secret, with or without library modifiers, gains no key at the top or in `data`.
 * The lists were read off the code before the facts existed.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  evaluatePreparedCraftingCheck,
  evaluatePreparedRunCheck,
} from '../src/systems/checkRoll.js';

import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';

const TOP = [
  'data',
  'engineEvaluated',
  'message',
  'outcome',
  'secret',
  'success',
  'value',
  'visibility',
];
const SHARED = ['cancelled', 'comparison', 'dc', 'diceGroups', 'direction', 'margin', 'product'];
const GRADED = [...SHARED, 'successes', 'target', 'total'];
const ROUTED = [...GRADED, 'breakTools', 'outcomeId', 'success', 'type'];
const SHOWN = ['resolvedFormula', 'rollFormula'];

const OVER = { product: 'sum', direction: 'over', target: { source: 'fixed' } };
/** A resolved library block as each activity's descriptor writes it: two flat entries, one rolled. */
const library = (activity) => ({
  craftingModifier: {
    activity,
    catalogue: [
      { id: 'steady', label: 'Steady hands', expression: '2' },
      { id: 'keen', label: 'Keen eye', expression: '3' },
      { id: 'lucky', label: 'Lucky', expression: '1d4' },
    ],
    systemPolicy: 'addAll',
    defaultModifierIds: ['steady', 'keen', 'lucky'],
    subjectModifierIds: null,
  },
});
const TIER = { id: 'a', name: 'A', success: true, dc: 0 };
const BAND = { id: 'f', name: 'F', success: true, start: 1, end: 30 };

function preparation(type, extra = {}) {
  return {
    slot: type ? 'routed' : 'simple',
    mode: type ? 'routedByCheck' : 'simple',
    rollFormula: '1d20',
    checkConfig: {
      rollFormula: '1d20',
      evaluation: OVER,
      checkBreakage: { triggers: [] },
      ...extra,
    },
    decisionPolicy: {
      dc: 12,
      target: 12,
      targetSource: 'fixed',
      thresholdMode: 'meet',
      type,
      relativeOutcomes: type === 'relative' ? [TIER] : [],
      fixedOutcomes: type === 'fixed' ? [BAND] : [],
      clampToNearest: Boolean(type),
    },
  };
}

const CASES = {
  simple: [preparation(null), GRADED],
  routed: [preparation('relative'), ROUTED],
  fixed: [preparation('fixed'), ROUTED],
  'library crafting': [preparation(null, library('crafting')), GRADED],
  'library salvage': [preparation('relative', library('salvage')), ROUTED],
};
const EVALUATORS = {
  crafting: [evaluatePreparedCraftingCheck, {}],
  'shared run': [evaluatePreparedRunCheck, {}],
  secret: [evaluatePreparedRunCheck, { secret: true }],
};
const sorted = (keys) => [...keys].sort((left, right) => left.localeCompare(right));

let globals;
before(() => {
  globals = installTriggerGlobals();
});
after(() => globals.restore());

describe('a crafting or salvage prepared check result', () => {
  const actor = { getRollData: () => ({ abilities: { wis: { mod: 3 } } }) };
  for (const [name, [prepared, dataKeys]] of Object.entries(CASES)) {
    for (const [via, [evaluate, options]] of Object.entries(EVALUATORS)) {
      it(`keeps its keys: ${name}, ${via}`, async () => {
        const result = await evaluate(structuredClone(prepared), actor, {}, options);
        const shown = via !== 'secret';
        assert.deepEqual(
          sorted(Object.keys(result)),
          sorted([...TOP, ...(shown ? ['rollHandoff'] : [])])
        );
        assert.deepEqual(
          sorted(Object.keys(result.data)),
          sorted([...dataKeys, ...(shown ? SHOWN : [])])
        );
        if (name.startsWith('library') && shown) {
          assert.match(result.data.resolvedFormula, /\[Modifiers\]/, 'the library applied');
        }
      });
    }
  }
});
