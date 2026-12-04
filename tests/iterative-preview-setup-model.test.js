/**
 * The Preview Setup card's "Check" sentence (issue 3013): what the dry run's crafting check rolls
 * for a character, a count check's pool and threshold, No actor, and no usable check; and its
 * Requirements row (issue 3088, D-9), each over the real `lang/en.json`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createDryRun,
  dryRunRequirements,
  dryRunStartRefusal,
  dryRunTerms,
  nextDryRunStep,
  startDryRunStep,
  takeDryRunAction,
  treatDryRunRequirement,
  withDryRunGate,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { previewCheckPlan } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';
import {
  previewCheckSentence,
  previewPrerequisites,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewSetupModel.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { atLeast } from './helpers/iterativeAttemptFixtures.js';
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

/** A pf2e-shaped actor: its rank is a prototype getter, so a structured clone drops it. */
class GuildActor {
  get system() {
    return { skills: { crafting: { rank: 2 } } };
  }
}
const STEADY_HAND = Object.freeze({
  id: 'steady',
  name: 'Steady hand',
  path: 'abilities.str.mod',
  op: 'gte',
  value: 4,
});
const GUILD = Object.freeze({
  id: 'guild',
  name: 'Guild crafter',
  path: 'actor.system.skills.crafting.rank',
  op: 'gte',
  value: 1,
});
const DEFINITIONS = Object.freeze([STEADY_HAND, GUILD]);
const PF_IDRIN = Object.freeze({
  id: 'idrin',
  name: 'Idrin',
  getRollData: () => ({ abilities: { str: { mod: 3 } }, actor: new GuildActor() }),
});

/** A two-step forge dry run whose recipe requires `ids`, for `actor`, holding `gate` (none: `null`). */
function required(ids, { actor = PF_IDRIN, gate = GATE } = {}) {
  const json = forgeRecipe({ steps: 2 }).toJSON();
  json.iterative.prerequisiteIds = ids;
  for (const step of json.steps) step.iterative.success = [atLeast('heat', 2)];
  const terms = dryRunTerms(json, forgeSystem());
  return createDryRun({ terms, actor, seed: 7, Twister: null, gate });
}
/** The Start gate's inputs: the live union, judged under the forge system. */
const GATE = {
  prerequisites: DEFINITIONS,
  system: { ...forgeSystem(), features: { multiStepRecipes: true } },
};
const rowsOf = (dryRun) =>
  dryRunRequirements(dryRun).map(({ id, met, treated }) => [id, met, treated]);
const finishStep = (dryRun) => {
  let dry = dryRun;
  for (let n = 0; dry.phase === 'running' && n < 10; n += 1) dry = takeDryRunAction(dry, 'stoke');
  return dry;
};

describe('the recipe requirements (issue 3088, D-9)', () => {
  it('judges each requirement on the character’s live roll data, never a clone', () => {
    assert.deepEqual(rowsOf(required(['steady', 'guild'])), [
      ['steady', false, false],
      ['guild', true, false],
    ]);
  });

  it('reads an id the live union lacks as unmet, by its id', () => {
    const [row] = dryRunRequirements(required(['retired']));
    assert.deepEqual(row, {
      id: 'retired',
      name: 'retired',
      known: false,
      met: false,
      treated: false,
    });
  });

  it('treats only an unmet requirement as met, and can undo it', () => {
    const dry = required(['steady', 'guild']);
    const met = treatDryRunRequirement(dry, 'guild', true);
    assert.ok(met === dry, 'a met requirement cannot be treated as met');
    const treated = treatDryRunRequirement(dry, 'steady', true);
    assert.deepEqual(rowsOf(treated)[0], ['steady', false, true]);
    assert.deepEqual(treated.treatedAsMet, ['steady']);
    const undone = treatDryRunRequirement(treated, 'steady', false);
    assert.deepEqual(undone.treatedAsMet, []);
  });

  it('refuses step 1’s start while a requirement is unmet and untreated', () => {
    const dry = required(['steady', 'guild']);
    assert.deepEqual(dryRunStartRefusal(dry).detail.prerequisiteIds, ['steady']);
    const refused = startDryRunStep(dry);
    assert.equal(refused.phase, 'ready');
    assert.deepEqual(refused.last.refusal, {
      success: false,
      reason: 'recipe-prerequisite-unmet',
      detail: { prerequisiteIds: ['steady'] },
    });
    const treated = treatDryRunRequirement(dry, 'steady', true);
    assert.equal(dryRunStartRefusal(treated), null);
    assert.equal(startDryRunStep(treated).phase, 'running');
  });

  it('never blocks a later step’s start, and keeps its rows', () => {
    const treated = treatDryRunRequirement(required(['steady']), 'steady', true);
    const ended = finishStep(startDryRunStep(treated));
    assert.equal(ended.ended?.kind, 'success', 'the premise: step 1 succeeded');
    const second = { ...nextDryRunStep(ended), treatedAsMet: [] };
    assert.equal(second.stepIndex, 1);
    assert.deepEqual(rowsOf(second), [['steady', false, false]], 'the row still reads on step 2');
    assert.equal(dryRunStartRefusal(second), null);
    assert.equal(startDryRunStep(second).phase, 'running');
  });
});

describe('the start gate’s prerequisite ids', () => {
  const idsOf = (dry, gate = null) =>
    dryRunStartRefusal(gate ? withDryRunGate(dry, gate) : dry)?.detail.prerequisiteIds;
  const treat = (dry, id) => treatDryRunRequirement(dry, id, true);

  it('drops every copy of a treated id', () => {
    const dry = required([], { actor: IDRIN });
    const draft = forgeRecipe({ steps: 2 }).toJSON();
    draft.iterative.prerequisiteIds = ['guild', 'guild', 'steady'];
    for (const step of draft.steps) step.iterative.success = [atLeast('heat', 2)];
    const gate = { ...GATE, recipe: draft };
    assert.deepEqual(idsOf(dry, gate), ['guild', 'guild', 'steady']);
    const treated = { ...dry, treatedAsMet: ['guild'] };
    assert.deepEqual(idsOf(treated, gate), ['steady']);
  });

  it('keeps the runtime’s failing order after a partial treat', () => {
    const dry = required(['steady', 'guild'], { actor: IDRIN });
    assert.deepEqual(idsOf(dry), ['steady', 'guild']);
    assert.deepEqual(idsOf(treat(dry, 'steady')), ['guild']);
  });

  it('reads an id the union lacks as a readiness blocker, ahead of any prerequisite', () => {
    const dry = required(['ghost', 'guild'], { actor: IDRIN });
    assert.equal(dryRunStartRefusal(dry).reason, 'iterative-not-ready');
  });

  it('is null once every unmet id is treated, and ignores a stale treated id', () => {
    const dry = required(['guild', 'steady'], { actor: IDRIN });
    assert.equal(dryRunStartRefusal(treat(treat(dry, 'guild'), 'steady')), null);
    assert.deepEqual(idsOf({ ...dry, treatedAsMet: ['retired'] }), ['guild', 'steady']);
  });

  it('leaves a draft whose prerequisiteIds is not a list to readiness, naming no prerequisite', () => {
    const dry = required([], { actor: IDRIN });
    const draft = forgeRecipe({ steps: 2 }).toJSON();
    for (const step of draft.steps) step.iterative.success = [atLeast('heat', 2)];
    draft.iterative.prerequisiteIds = 'guild';
    const refusal = dryRunStartRefusal(withDryRunGate(dry, { ...GATE, recipe: draft }));
    assert.equal(refusal.reason, 'iterative-not-ready');
    assert.equal(refusal.detail.prerequisiteIds, undefined);
  });

  it('gives the gate and the rows one verdict for a draft that is not normalized', () => {
    const dry = required([' guild '], { actor: IDRIN });
    const draft = forgeRecipe({ steps: 2 }).toJSON();
    draft.iterative.prerequisiteIds = [' guild '];
    for (const step of draft.steps) step.iterative.success = [atLeast('heat', 2)];
    const refusal = dryRunStartRefusal(withDryRunGate(dry, { ...GATE, recipe: draft }));
    assert.equal(refusal.reason, 'iterative-not-ready', 'readiness reads the id as authored');
    assert.deepEqual(rowsOf(dry), [['guild', false, false]], 'the row reads it trimmed');
    assert.deepEqual(idsOf(dry), ['guild'], 'the terms’ own recipe gives the same id');
  });

  it('refuses a prerequisite union judged under no system', () => {
    const dry = required(['guild'], { actor: IDRIN });
    const gated = withDryRunGate(dry, { prerequisites: DEFINITIONS });
    assert.doesNotThrow(() => withDryRunGate(dry, { prerequisites: DEFINITIONS }));
    assert.throws(() => dryRunStartRefusal(gated), TypeError);
    assert.throws(() => startDryRunStep(gated), TypeError);
  });
});

describe('the Requirements row (issue 3088, D-9)', () => {
  const read = (dryRun) => previewPrerequisites({ dryRun, localize });
  const started = (dryRun) => startDryRunStep(dryRun);

  it('reads None with no requirement, and no gate hint', () => {
    const model = read(required([]));
    assert.deepEqual(
      [model.label, model.none, model.hint, model.fault, model.rows],
      ['Requirements', 'None, so anyone can attempt it.', '', '', []]
    );
  });

  it('reads None for a union with no requirements, and nothing with no gate', () => {
    assert.equal(read(required([])).none, 'None, so anyone can attempt it.');
    assert.equal(read(required([], { gate: null })), null, 'no gate draws no row');
    const bare = required([], { gate: { system: null, recipe: null, prerequisites: null } });
    assert.equal(read(bare), null, 'a gate with no union draws no row');
  });

  it('reads a requirement list that is not a list as a fault, never None', () => {
    const model = read(required('steady'));
    assert.equal(model.fault, 'These requirements can’t be read.');
    assert.deepEqual([model.none, model.rows], ['', []]);
  });

  it('offers Treat as met on an unmet requirement only while step 1 is ready', () => {
    const dry = required(['steady', 'guild']);
    const model = read(dry);
    assert.equal(model.hint, 'Checked only when step 1 starts.');
    const [steady, guild] = model.rows;
    assert.deepEqual(
      [steady.name, steady.met, steady.verdict, steady.toggle],
      [
        'Steady hand',
        false,
        'Not met',
        { as: 'button', on: false, label: 'Treat as met', name: 'Treat Steady hand as met' },
      ]
    );
    assert.deepEqual([guild.met, guild.verdict, guild.toggle], [true, 'Met', null]);
    const treated = read(treatDryRunRequirement(dry, 'steady', true)).rows[0];
    assert.deepEqual(
      [treated.verdict, treated.toggle],
      [
        'Not met',
        { as: 'button', on: true, label: 'Treated as met', name: 'Treat Steady hand as met' },
      ]
    );
  });

  it('locks a treated row once step 1 starts, and offers no toggle on an untreated one', () => {
    const treated = treatDryRunRequirement(required(['steady']), 'steady', true);
    const running = started(treated);
    assert.equal(running.phase, 'running');
    assert.deepEqual(read(running).rows[0].toggle, {
      as: 'indicator',
      on: true,
      label: 'Treated as met',
      name: 'Treat Steady hand as met',
    });
    assert.ok(
      treatDryRunRequirement(running, 'steady', false) === running,
      'Treat as met cannot be pressed after step 1 starts'
    );
    const untreated = { ...running, treatedAsMet: [] };
    assert.equal(read(untreated).rows[0].toggle, null);
    assert.equal(read(untreated).rows.length, 1, 'the row still shows');
  });

  it('names a gone prerequisite as an unknown requirement', () => {
    const [row] = read(required(['retired'])).rows;
    assert.deepEqual(
      [row.name, row.toggle.name],
      ['Unknown requirement (retired)', 'Treat Unknown requirement (retired) as met']
    );
  });
});
