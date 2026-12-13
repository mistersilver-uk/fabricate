/**
 * The Preview Setup card's "Check" sentence reads a check's formula as the GM would write it:
 * no chat-card flavour in it, and no unresolved character value in a pool.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dryRunTerms } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { previewCheckPlan } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';
import { previewCheckSentence } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewSetupModel.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { forgeLibrary, forgeRecipe, ROUTED_CHECK } from './helpers/iterativeCommandWorld.js';
import { createKeyedI18n, localized } from './helpers/localizedCopy.js';
import { recordedRollDouble } from './helpers/recordedRollParse.js';
import { createLabRoll } from './view-lab/foundry/labRoll.js';

installFoundryUtilsEnv();
const KEYED = createKeyedI18n();
const localize = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const SENTENCE = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';

const REAL = recordedRollDouble();
const Roll = createLabRoll({
  random: () => 0.5,
  replaceFormulaData: REAL.replaceFormulaData,
  validate: REAL.validate,
});

const IDRIN = Object.freeze({
  id: 'idrin',
  name: 'Idrin',
  getRollData: () => ({ skills: { smith: { rank: 4 } } }),
});

/** The sentence for `routed` over a one-step recipe, for `actor` (`null` for No actor). */
function sentenceOf(routed, { actor = IDRIN, json = {} } = {}) {
  const system = {
    id: 'forge',
    resolutionMode: 'iterative',
    modifiers: [{ id: 'steady', label: 'Steady', expression: '2' }],
    craftingCheck: {
      routed: { ...structuredClone(ROUTED_CHECK), dc: 10, ...routed },
      consumption: {},
      defaultModifierPolicy: 'bySubject',
    },
    iterative: forgeLibrary(),
  };
  const draft = { ...forgeRecipe({ steps: 1 }).toJSON(), ...json };
  const plan = previewCheckPlan({ terms: dryRunTerms(draft, system), system, actor });
  return previewCheckSentence({ plan, actor, name: actor?.name ?? '', localize, Roll });
}

describe('the Preview check sentence, as the GM reads it', () => {
  it('shows a picked modifier as its value, without the chat card’s flavour', () => {
    assert.equal(
      sentenceOf({}, { json: { craftingModifier: { modifierIds: ['steady'] } } }),
      localized(`${SENTENCE}.CheckRolls`, { name: 'Idrin', formula: '1d20 + 2' })
    );
  });

  it('states that every session succeeds while the check is off, whatever the roll', () => {
    const plan = previewCheckPlan({ terms: { craftingCheck: null }, system: {} });
    assert.equal(
      previewCheckSentence({ plan, actor: IDRIN, name: 'Idrin', localize, off: true }),
      localized(`${SENTENCE}.CheckOff`)
    );
  });

  it('reads a count pool whose size is a character value as 0 under No actor', () => {
    const pool = { die: 10, base: '@skills.smith.rank + 2', threshold: '8', required: 2 };
    const counted = { evaluation: { product: 'count', direction: 'over', pool } };
    assert.equal(
      sentenceOf(counted, { actor: null }),
      localized(`${SENTENCE}.CheckNoActor`, { formula: '2d10' })
    );
  });
});
