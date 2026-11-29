/**
 * The Preview Setup card's "Check" sentence (issue 3013): what the dry run's crafting check rolls
 * for a character, a count check's pool and threshold, No actor, and no usable check, over the real
 * `lang/en.json`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dryRunTerms } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { previewCheckPlan } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';
import { previewCheckSentence } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewSetupModel.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { forgeLibrary, forgeRecipe, ROUTED_CHECK } from './helpers/iterativeCommandWorld.js';
import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { recordedRollDouble } from './helpers/recordedRollParse.js';
import { repoRoot } from './helpers/sourceScan.js';
import { createLabRoll } from './view-lab/foundry/labRoll.js';

installFoundryUtilsEnv();
const LANG = createLangBackedI18n(repoRoot);
const localize = (key, data) => (data ? LANG.format(key, data) : LANG.localize(key));

const REAL = recordedRollDouble();
const Roll = createLabRoll({
  random: () => 0.5,
  replaceFormulaData: REAL.replaceFormulaData,
  validate: REAL.validate,
});

const STEADY = Object.freeze({ id: 'steady', label: 'Steady', expression: '2' });
const IDRIN = Object.freeze({
  id: 'idrin',
  name: 'Idrin',
  getRollData: () => ({ abilities: { str: { mod: 3 } }, skills: { smith: { rank: 4 } } }),
});

const routedWith = (extra = {}) => ({
  ...structuredClone(ROUTED_CHECK),
  dc: 10,
  ...extra,
});

function forgeSystem(routed = routedWith()) {
  return {
    id: 'forge',
    resolutionMode: 'iterative',
    modifiers: [STEADY],
    craftingCheck: { routed, consumption: {}, defaultModifierPolicy: 'bySubject' },
    iterative: forgeLibrary(),
  };
}

/** The sentence for a check `routed` over `json`'s recipe, for `actor` (`null` for No actor). */
function sentenceOf(routed, { actor = IDRIN, json = {}, mutate = () => {} } = {}) {
  const system = forgeSystem(routed);
  mutate(system);
  const draft = { ...forgeRecipe({ steps: 1 }).toJSON(), ...json };
  const terms = dryRunTerms(draft, system);
  const plan = previewCheckPlan({ terms, system, actor });
  return previewCheckSentence({ plan, actor, name: actor?.name ?? '', localize, Roll });
}

const COUNT = (direction, base = '@skills.smith.rank + 2') =>
  routedWith({
    rollFormula: '1d20',
    evaluation: {
      product: 'count',
      direction,
      pool: { die: 10, base, threshold: '8', required: 2 },
    },
  });

describe('the Preview check sentence', () => {
  it('names the character and the formula they roll', () => {
    assert.equal(sentenceOf(routedWith()), 'Idrin rolls 1d20.');
  });

  it('reads the formula with the character’s values', () => {
    assert.equal(
      sentenceOf(routedWith({ rollFormula: '1d20 + @abilities.str.mod' })),
      'Idrin rolls 1d20 + 3.'
    );
  });

  it('includes the recipe’s picked modifier in the formula', () => {
    const sentence = sentenceOf(routedWith(), {
      json: { craftingModifier: { modifierIds: ['steady'] } },
    });
    assert.match(sentence, /^Idrin rolls 1d20 \+ 2(\[Modifiers\])?\.$/);
  });

  it('reads a count threshold that is a character value as the number it resolves to', () => {
    const route = COUNT('over');
    route.evaluation.pool.threshold = '@skills.smith.rank + 4';
    assert.equal(sentenceOf(route), 'Idrin rolls 6d10; each die showing 8 or higher is a success.');
  });

  it('reads every character value as 0 under No actor, naming no one', () => {
    assert.equal(
      sentenceOf(routedWith({ rollFormula: '1d20 + @abilities.str.mod' }), { actor: null }),
      'The check rolls 1d20 + @abilities.str.mod, with every character value read as 0.'
    );
  });

  it('says no check is set up when the check has no formula or no tier', () => {
    const none = 'No crafting check is set up.';
    assert.equal(sentenceOf(routedWith({ rollFormula: '' })), none);
    assert.equal(sentenceOf(routedWith({ fixedOutcomes: [] })), none);
    assert.equal(sentenceOf(routedWith({ rollFormula: '' }), { actor: null }), none);
    assert.equal(
      sentenceOf(routedWith(), { mutate: (system) => (system.craftingCheck = null) }),
      none
    );
  });

  it('reads a count check as its pool and threshold, over or under', () => {
    assert.equal(
      sentenceOf(COUNT('over')),
      'Idrin rolls 6d10; each die showing 8 or higher is a success.'
    );
    assert.equal(
      sentenceOf(COUNT('under')),
      'Idrin rolls 6d10; each die showing 8 or lower is a success.'
    );
  });

  it('reads a count check under No actor as the pool with every character value read as 0', () => {
    assert.equal(
      sentenceOf(COUNT('over', '4'), { actor: null }),
      'The check rolls 4d10, with every character value read as 0.'
    );
  });
});
