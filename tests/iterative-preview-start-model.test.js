/**
 * The Preview start model's slice (issue 3013, D-4): the Start control and its blocked or refused note, the requirements row, the check controls, the action cards and key line, and the circumstance picker, read over `previewReads` from dry runs over the forge library.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { iterativeIssueTarget } from '../src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipeReadiness.js';
import {
  dryRunRefusal,
  refuseDryRun,
  setDryRunCircumstance,
  startDryRunStep,
  treatDryRunRequirement,
  withDryRunGate,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { TAB_KEYS } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewStartModel.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { atLeast } from './helpers/iterativeAttemptFixtures.js';
import {
  forgeLibrary,
  RELATIVE_ROUTED_CHECK,
  ROUTED_CHECK,
} from './helpers/iterativeCommandWorld.js';
import {
  effect,
  action,
  library,
  system,
  twoSteps,
  oneStep,
  preview,
  press,
  addEdge,
  card,
  materialPreview,
  circumstanceLibrary,
  circumstanceRun,
  STEADY_HAND,
  requiring,
} from './helpers/iterativePreviewWorld.js';

installFoundryUtilsEnv();

describe('Start', () => {
  it('reads the ready note, and the label by step', () => {
    const single = preview(oneStep());
    assert.deepEqual(single.startModel(single.dryRun).start, {
      label: 'Start crafting',
      disabled: false,
      noteState: 'ready',
      note: 'Ingredients, tools and materials count as available. Nothing is used up or kept.',
      refusal: null,
    });
    const multi = preview(twoSteps());
    assert.equal(multi.startModel(multi.dryRun).start.label, 'Start step 1');
  });

  it('is disabled by a blocker, naming the issue, its step and its tab', () => {
    const recipe = preview(oneStep((json) => (json.iterative.step.success = [])));
    assert.deepEqual(recipe.startModel(recipe.dryRun).start, {
      label: 'Start crafting',
      disabled: true,
      noteState: 'blocked',
      note: 'This recipe has a blocking issue: A step has no success rule yet, so it needs iterative setup. Fix it on the Overview tab first.',
      refusal: null,
    });
    const step = preview(twoSteps((json) => (json.steps[1].iterative.success = [])));
    assert.equal(
      step.startModel(step.dryRun).start.note,
      'Step 2 has a blocking issue: A step has no success rule yet, so it needs iterative setup. Fix it on the Overview tab first.'
    );
    assert.equal(step.startModel(step.dryRun).start.disabled, true);
  });

  it('sends a recipe-scoped unknown prerequisite to the Requirements tab', () => {
    const recipe = preview(oneStep((json) => (json.iterative.prerequisiteIds = ['ghost'])));
    const { disabled, note } = recipe.startModel(recipe.dryRun).start;
    assert.equal(disabled, true);
    assert.match(
      note,
      /^This recipe has a blocking issue: .* Fix it on the Requirements tab first\.$/
    );
  });

  it('keys every issue target to a tab the blocked note can name', () => {
    const targets = [
      iterativeIssueTarget({ code: 'iterativeNoSuccessRule', entityKind: 'recipe' }),
      iterativeIssueTarget({ code: 'iterativeSuccessLineOnFailureGroup', entityKind: 'recipe' }),
      iterativeIssueTarget({ code: 'iterativeUnknownPrerequisite', entityKind: 'recipe' }),
    ];
    assert.deepEqual(new Set(targets), new Set(Object.keys(TAB_KEYS)));
  });

  it('carries a refused start in the GM voice, naming the counter whose start fails', () => {
    const draft = oneStep(addEdge('@abilities.str.mod'));
    const { dryRun, startModel } = preview(draft, { actor: null });
    const refused = startDryRunStep(dryRun);
    assert.deepEqual(startModel(refused).start.refusal, {
      title: 'Couldn’t start crafting',
      text: 'Edge’s start value doesn’t work out with No actor. Choose a character, or fix it in the recipe or the system.',
    });
    assert.equal(startModel(dryRun).start.refusal, null);
    const valueless = { id: 'a-valueless', getRollData: () => ({}) };
    const character = preview(draft, { actor: valueless });
    assert.equal(
      character.startModel(startDryRunStep(character.dryRun)).start.refusal.text,
      'Edge’s start value doesn’t work out for this character. Choose another character, or fix it in the recipe or the system.'
    );
    const multi = preview(twoSteps(addEdge('@abilities.str.mod')), { actor: null });
    assert.equal(
      multi.startModel(startDryRunStep(multi.dryRun)).start.refusal.title,
      'Couldn’t start the step'
    );
  });

  it('reads any other refusal of a start by its code alone, in the GM voice', () => {
    const { dryRun, startModel } = preview(oneStep());
    const read = (refusal) => startModel(refuseDryRun(dryRun, refusal)).start.refusal;
    const code =
      'One of this action’s amounts doesn’t work out. Fix it in the recipe or the system.';
    assert.equal(
      read(dryRunRefusal('expression-invalid', { entryId: 'ghost' })).text,
      `${code} Nothing was spent and the session wasn’t counted.`,
      'a counter the library does not know is not named'
    );
    assert.equal(read(dryRunRefusal('expression-invalid')).text.startsWith(code), true);
    const notReady = read(dryRunRefusal('iterative-not-ready', { entryId: 'heat' })).text;
    const dice = read(dryRunRefusal('roll-unavailable', { entryId: 'heat' })).text;
    assert.deepEqual(
      [notReady, dice],
      [
        'This recipe isn’t ready to run. Fix the issues on its Validation tab first.',
        'A start value’s dice couldn’t be rolled. Restart the preview, or fix it in the recipe or the system.',
      ],
      'the Preview words its own start refusals, and only an unreadable amount names its counter'
    );
    for (const text of [notReady, dice]) {
      assert.doesNotMatch(text, /workpiece|Nothing was spent/);
    }
  });

  it('shows a refusal as the start notice only on the ready face', () => {
    const { dryRun, startModel } = preview(oneStep());
    const refusal = dryRunRefusal('expression-invalid', { entryId: 'heat' });
    assert.equal(typeof startModel(refuseDryRun(dryRun, refusal)).start.refusal.text, 'string');
    const running = refuseDryRun(startDryRunStep(dryRun), refusal);
    assert.equal(startModel(running).start.refusal, null, 'a running step has no Start notice');
  });
});

/** Each refusal's note and tone as the Preview read them before it stopped judging cards itself. */
const EXPECTED_REFUSAL_NOTES = {
  ghost: [
    'This action uses a counter that isn’t tracked here. Fix it in the recipe or the system.',
    'muted',
  ],
  bodge: ['The Fuel cost doesn’t work out. Fix it in the recipe or the system.', 'muted'],
  garble: ['This action’s setup can’t be read. Fix it in the recipe or the system.', 'muted'],
  gated: ['Its requirements aren’t met yet', 'muted'],
  temper: ['Needs Heat ≥ 2', 'muted'],
  heave: ['Needs 5 Fuel; the piece has 4', 'danger'],
};

describe('the cards', () => {
  const running = () => {
    const { dryRun, startModel } = preview(oneStep());
    return { dry: startDryRunStep(dryRun), startModel };
  };

  it('reads each sub-line', () => {
    const { dry, startModel } = running();
    const ready = startModel(dry);
    const notes = Object.fromEntries(
      ready.cards.map((entry) => [entry.actionId, [entry.note, entry.card.noteTone]])
    );
    assert.deepEqual(notes, {
      stoke: ['No check', 'muted'],
      hammer: ['Rolls the crafting check', 'muted'],
      idle: ['No check', 'muted'],
      blast: ['No check', 'muted'],
      heave: ['No check', 'muted'],
      grind: ['No check', 'muted'],
      warp: ['No check', 'muted'],
      temper: ['Needs Heat ≥ 2', 'muted'],
      quench: ['Heat 0 is at or above 0: also Heat +1', 'danger'],
      chase: ['Rolls the crafting check', 'muted'],
      polish: ['Rolls the crafting check', 'muted'],
      flare: ['Rolls the crafting check', 'muted'],
    });
    const routed = { ...dry.terms.craftingCheck.routed, name: 'Smithing check' };
    const named = startModel({
      ...dry,
      terms: { ...dry.terms, craftingCheck: { ...dry.terms.craftingCheck, routed } },
    });
    assert.equal(card(named, 'hammer').note, 'Rolls the Smithing check', 'the terms’ Check Name');
    const short = startModel(press(dry, 'stoke', 'stoke'));
    assert.deepEqual(
      [card(short, 'heave').note, card(short, 'heave').card.noteTone],
      ['Needs 5 Fuel; the piece has 4', 'danger']
    );
    assert.equal(card(short, 'heave').card.enabled, false);
    assert.equal(
      card(ready, 'warp').card.enabled,
      true,
      'a refusal only the resolver sees is not disabled'
    );
  });

  it('reads each effect line from the dry resolutions', () => {
    const ready = running().startModel(running().dry);
    const effects = Object.fromEntries(ready.cards.map((entry) => [entry.actionId, entry.effect]));
    assert.deepEqual(effects.stoke, { line: 'Heat +1', detail: 'Heat +1' });
    assert.deepEqual(effects.idle, { line: 'No change', detail: 'No change' });
    assert.deepEqual(effects.hammer, {
      line: 'Heat 0 / +1',
      detail: 'Miss: No change\nHit: Heat +1',
    });
    assert.deepEqual(effects.polish, { line: 'Heat +2', detail: 'Miss: Heat +2\nHit: Heat +2' });
    assert.deepEqual(effects.chase, {
      line: 'Miss: Fuel −1 · Hit: Heat +1',
      detail: 'Miss: Fuel −1\nHit: Heat +1',
    });
    assert.deepEqual(effects.flare, {
      line: 'Miss: Heat +1 · Hit: Increment Heat by 1d4 · when 1 condition holds',
      detail: 'Miss: Heat +1\nHit: Increment Heat by 1d4 · when 1 condition holds',
    });
    assert.equal(effects.grind.line, 'Increment Heat by 1d4 · every session');
    assert.equal(effects.warp.line, 'Increment Heat by 1 / 0 · every session');
    assert.equal(
      ready.fxKey,
      'Amounts that depend on the roll read Miss / Hit. Hover an action for details.'
    );
    assert.deepEqual(card(ready, 'stoke').ariaLabel, {
      ready: 'Take Stoke',
      busy: 'Take Stoke, working…',
    });
  });

  it('names a status effect by its library label, and by its id once the status is deleted', () => {
    const lib = library();
    lib.statuses = [{ id: 'roaring', label: 'Roaring', maxStacks: 1 }];
    const applies = (id, statusId, amount) => ({
      id,
      when: { combine: 'all' },
      target: { kind: 'status', statusId },
      op: 'apply',
      amount,
    });
    lib.actions.push(
      action('light', { effects: [applies('kindle', 'roaring', '1 / 0')] }),
      action('lost', { effects: [applies('fade', 'ghost', '2')] })
    );
    const { dryRun, startModel } = preview(oneStep(), { sys: system(lib) });
    const ready = startModel(startDryRunStep(dryRun));
    assert.equal(
      card(ready, 'light').effect.line,
      'Apply Roaring for 1 / 0 sessions · every session'
    );
    assert.equal(card(ready, 'lost').effect.line, 'Apply ghost for 2 sessions · every session');
  });

  it('reads each rolling card at the one Landing Outcome while the terms check is off', () => {
    const sys = system({ ...library(), check: { enabled: false } });
    const { dryRun, startModel } = preview(oneStep(), { sys });
    const ready = startModel(startDryRunStep(dryRun));
    assert.equal(ready.fxKey, '', 'no per-tier key without tiers');
    assert.equal(ready.checks, null, 'Choose mode is not offered');
    assert.deepEqual(card(ready, 'hammer').effect, { line: 'Heat +1', detail: 'Hit: Heat +1' });
  });

  it('falls back to the landing outcome’s id when its name is blank, never an empty tier label', () => {
    const routed = structuredClone(ROUTED_CHECK);
    routed.fixedOutcomes[1].name = '';
    const sys = system({ ...library(), check: { enabled: false } }, routed);
    const { dryRun, startModel } = preview(oneStep(), { sys });
    const { detail } = card(startModel(startDryRunStep(dryRun)), 'hammer').effect;
    assert.equal(detail, 'hit: Heat +1');
  });

  it('lists a refused tier’s effects that hold against the counters now', () => {
    const lib = library();
    lib.actions.push(
      action('gated', {
        check: 'roll',
        effects: [
          effect('kindle', 'heat', '1d4', { combine: 'all', success: true }),
          effect('steady', 'heat', '2', {
            combine: 'all',
            success: true,
            rules: [atLeast('heat', 0)],
          }),
          effect('never', 'fuel', '5', {
            combine: 'all',
            success: true,
            rules: [atLeast('heat', 9)],
          }),
        ],
      })
    );
    const { dryRun, startModel } = preview(oneStep(), { sys: system(lib) });
    const gated = card(startModel(startDryRunStep(dryRun)), 'gated');
    const hit =
      'Hit: Increment Heat by 1d4 · when 1 condition holds, Increment Heat by 2 · when 2 conditions hold';
    assert.deepEqual(gated.effect, {
      line: `Miss: No change · ${hit}`,
      detail: `Miss: No change
${hit}`,
    });
  });

  it('reads a card at its own action’s difficulty, so a custom pick changes its value-gated reading', () => {
    const lib = library();
    const gated = (id, extra = {}) =>
      action(id, {
        check: 'roll',
        ...extra,
        effects: [effect('big', 'heat', '3', { combine: 'all', value: { op: '>=', value: 12 } })],
      });
    lib.actions.push(gated('plain'), gated('hard', { difficulty: { dc: 18 } }));
    const sys = system(lib, structuredClone(RELATIVE_ROUTED_CHECK));
    const { dryRun, startModel } = preview(oneStep(), { sys });
    const ready = startModel(startDryRunStep(dryRun));
    assert.equal(card(ready, 'plain').effect.line, 'Heat 0 / 0 / +3');
    assert.equal(card(ready, 'hard').effect.line, 'Heat +3');
  });

  it('reads a setup fault in the GM voice, with nothing said about what was spent', () => {
    const lib = library();
    lib.actions.push(
      action('bodge', {
        costs: [{ id: 'botch', counterId: 'fuel', amount: '1 / 0', needsEnough: true }],
      })
    );
    const { dryRun, startModel } = preview(oneStep(), { sys: system(lib) });
    const bodge = card(startModel(startDryRunStep(dryRun)), 'bodge');
    assert.equal(bodge.note, 'The Fuel cost doesn’t work out. Fix it in the recipe or the system.');
    assert.equal(bodge.card.noteTone, 'muted', 'a setup fault is a quiet note, not a hazard');
  });

  it('reads each preflight refusal the Preview can reach by the card’s own note', () => {
    const lib = library();
    const costed = (id, costs) => action(id, { costs });
    lib.actions.push(
      costed('ghost', [{ id: 'c1', counterId: 'nowhere', amount: '1', needsEnough: true }]),
      costed('bodge', [{ id: 'botch', counterId: 'fuel', amount: '1 / 0', needsEnough: true }]),
      action('gated', { prerequisiteIds: ['steady'] }),
      action('garble', { check: 'sometimes' })
    );
    const { dryRun, startModel } = preview(oneStep(), {
      sys: system(lib),
      prerequisites: [STEADY_HAND],
    });
    const read = (ready, id) => [card(ready, id).note, card(ready, id).card.noteTone];
    const start = startModel(startDryRunStep(dryRun));
    const short = startModel(press(startDryRunStep(dryRun), 'stoke', 'stoke'));
    assert.deepEqual(
      {
        ...Object.fromEntries(
          ['ghost', 'bodge', 'garble', 'gated', 'temper'].map((id) => [id, read(start, id)])
        ),
        heave: read(short, 'heave'),
      },
      EXPECTED_REFUSAL_NOTES
    );
  });

  it('carries a refusal’s detail only on a setup card, never a cost card’s', () => {
    const lib = library();
    lib.actions.push(
      action('ghost', {
        costs: [{ id: 'c1', counterId: 'nowhere', amount: '1', needsEnough: true }],
      })
    );
    const { dryRun, startModel } = preview(oneStep(), { sys: system(lib) });
    const short = startModel(press(startDryRunStep(dryRun), 'stoke', 'stoke'));
    const withDetail = short.cards.filter((entry) => 'setupDetail' in entry.card);
    assert.deepEqual(
      withDetail.map((entry) => entry.actionId),
      ['ghost']
    );
    assert.equal(card(short, 'heave').card.note, 'cost');
    assert.ok(!('setupDetail' in card(short, 'heave').card));
  });

  it('reads a short cost on a counter with no label as the hidden-cost note', () => {
    const lib = library();
    lib.counters.find((entry) => entry.id === 'fuel').label = '';
    const { dryRun, startModel } = preview(oneStep(), { sys: system(lib) });
    const short = startModel(press(startDryRunStep(dryRun), 'stoke', 'stoke'));
    assert.deepEqual(
      [card(short, 'heave').note, card(short, 'heave').card.noteTone],
      ['The workpiece can’t cover this yet', 'danger']
    );
  });

  it('draws no key with no usable check, and names a step that allows no actions', () => {
    const sys = system(library(), null);
    const { dryRun, startModel } = preview(oneStep(), { sys });
    const ready = startModel(startDryRunStep(dryRun));
    assert.equal(ready.fxKey, '');
    assert.equal(
      card(ready, 'hammer').effect.line,
      'Increment Heat by 1 · when 1 condition holds',
      'a refused tier reads its effects'
    );
    const empty = { sys: system({ ...library(), actions: [] }) };
    const none = preview(
      oneStep((json) => (json.iterative.step.actions = { mode: 'all', actionIds: [] })),
      empty
    );
    assert.equal(none.startModel(none.dryRun).start.disabled, false, 'nothing blocks the start');
    const blank = none.startModel(startDryRunStep(none.dryRun));
    assert.deepEqual(
      [blank.cards, blank.noActions],
      [[], 'This recipe allows no actions, so it can’t be worked.']
    );
    const multi = preview(
      twoSteps((json) => (json.steps[0].iterative.actions = { mode: 'all', actionIds: [] })),
      { sys: { ...empty.sys, features: { multiStepRecipes: true } } }
    );
    assert.equal(multi.startModel(multi.dryRun).start.disabled, false, 'nothing blocks step 1');
    assert.equal(
      multi.startModel(startDryRunStep(multi.dryRun)).noActions,
      'This step allows no actions, so it can’t be worked.'
    );
    assert.equal(startModel(dryRun).cards.length, 0, 'no card before the step starts');
  });
});

describe('Used up, and what a card uses', () => {
  it('gives each card one Uses chip and no materials note, every material counted as held', () => {
    const { dryRun, startModel } = materialPreview();
    const running = startModel(startDryRunStep(dryRun));
    assert.deepEqual(card(running, 'stoke').materials, [
      { id: 'uses', label: 'Uses Coal ×1 or Charcoal ×2, Charcoal ×1', options: null },
    ]);
    assert.deepEqual(card(running, 'idle').materials, [
      { id: 'uses', label: 'Uses Charcoal ×1, 5 gp', options: null },
    ]);
    assert.deepEqual(card(running, 'hammer').materials, []);
    for (const id of ['stoke', 'idle']) {
      assert.equal(card(running, id).card.enabled, true, id);
      assert.notEqual(card(running, id).card.note, 'materials', id);
      assert.equal(card(running, id).card.noCost, false, `${id} is not free`);
    }
  });
});

describe('the circumstance picker, the ledger’s bonus and the log', () => {
  it('offers the step’s circumstances while running, each described, the one in force picked', () => {
    const { dryRun, startModel } = circumstanceRun(system(circumstanceLibrary()));
    assert.deepEqual(startModel(dryRun).circumstance, {
      label: 'Circumstance',
      value: 'normal',
      options: [
        { value: 'normal', label: 'Normal', hint: 'The forge burns steady.' },
        { value: 'good', label: 'Good', hint: '' },
        { value: 'poor', label: 'Poor', hint: 'The coal is wet.' },
      ],
    });
    assert.equal(startModel(setDryRunCircumstance(dryRun, 'poor')).circumstance.value, 'poor');
  });

  it('offers no picker before the start or while circumstances are off', () => {
    const { dryRun, startModel } = preview(oneStep(), { sys: system(circumstanceLibrary()) });
    assert.equal(startModel(dryRun).circumstance, null);
    const off = circumstanceRun(system(circumstanceLibrary(false)));
    assert.equal(off.startModel(off.dryRun).circumstance, null);
  });
});

const TREAT_HINT = 'Turn on Treat as met in Setup to simulate it anyway.';

describe('the requirements and Start', () => {
  const prerequisites = [STEADY_HAND];
  const multi = { ...system(), features: { multiStepRecipes: true } };

  it('blocks step 1’s Start while a requirement is unmet, naming the character', () => {
    const {
      dryRun: bare,
      startModel,
      gate,
    } = preview(twoSteps(requiring), {
      prerequisites,
      sys: multi,
    });
    const dryRun = withDryRunGate(bare, gate);
    const ready = startModel(dryRun);
    assert.deepEqual(
      ready.prerequisites.rows.map(({ id, met }) => [id, met]),
      [['steady', false]]
    );
    assert.deepEqual(
      [ready.start.disabled, ready.start.noteState, ready.start.note],
      [true, 'blocked', `Idrin doesn’t meet this recipe’s requirements. ${TREAT_HINT}`]
    );
    const treated = startModel(treatDryRunRequirement(dryRun, 'steady', true));
    assert.deepEqual([treated.start.disabled, treated.start.noteState], [false, 'ready']);
  });

  it('states No actor’s unmet requirements without a name', () => {
    const { dryRun, startModel } = preview(twoSteps(requiring), {
      prerequisites,
      actor: null,
      sys: multi,
    });
    assert.equal(
      startModel(dryRun).start.note,
      `With no actor, this recipe’s requirements aren’t met. ${TREAT_HINT}`
    );
  });

  it('lets a legacy-only requirement the character meets start, judged on the live union', () => {
    const strong = {
      id: 'strong',
      name: 'Strong',
      getRollData: () => ({ abilities: { str: { mod: 5 } } }),
    };
    // The projection carries no legacy `characterPrerequisites`, and the world library is empty;
    // the live union holds the legacy entry.
    const { dryRun, startModel } = preview(twoSteps(requiring), {
      prerequisites,
      sys: multi,
      actor: strong,
    });
    const previous = globalThis.game;
    const store = {
      isSeeded: () => true,
      listCharacterPrerequisites: () => [],
      listModifiers: () => [],
    };
    Object.assign(globalThis, {
      game: { ...previous, fabricate: { getCharacterLibrariesStore: () => store } },
    });
    let ready;
    try {
      ready = startModel(dryRun);
    } finally {
      Object.assign(globalThis, { game: previous });
    }
    assert.deepEqual(
      ready.prerequisites.rows.map(({ id, met }) => [id, met]),
      [['steady', true]]
    );
    assert.deepEqual([ready.start.disabled, ready.start.noteState], [false, 'ready']);
  });

  it('reads a refused start by the character, as the blocked note does', () => {
    const { dryRun, startModel, gate } = preview(twoSteps(requiring), {
      prerequisites,
      sys: multi,
    });
    const refused = startModel(startDryRunStep(withDryRunGate(dryRun, gate)));
    assert.equal(refused.start.refusal.text, 'Idrin doesn’t meet this recipe’s requirements.');
  });
});

describe('the cards’ own choices (Choose on each click)', () => {
  const COUNTED = () => ({
    ...structuredClone(ROUTED_CHECK),
    type: 'relative',
    dc: 10,
    thresholdMode: 'meet',
    evaluation: { product: 'count', pool: { die: 10, base: '6', threshold: '8', required: 2 } },
    relativeOutcomes: [
      { id: 'great', name: 'Great', success: true, dc: 2 },
      { id: 'pass', name: 'Pass', success: true, dc: 0 },
      { id: 'short', name: 'Short', success: false, dc: -2 },
    ],
    tiers: [{ id: 'zero', name: 'Zero', dc: null, adjustment: null, successes: 0 }],
  });
  const rolling = (id, extra = {}) =>
    action(id, {
      check: 'roll',
      effects: [effect(`${id}fx`, 'heat', '1', { combine: 'all', success: true })],
      ...extra,
    });
  /** The counted check, the forge actions that do not roll and the rolling `actions`. */
  const counted = (actions, edit = () => {}, unusable = []) => {
    const lib = forgeLibrary();
    lib.actions = [...lib.actions.filter((entry) => entry.check !== 'roll'), ...actions];
    const json = oneStep(edit);
    return preview(json, { sys: system(lib, COUNTED()), unusable });
  };
  const choicesOf = (ready, id) => card(ready, id).choices.map((choice) => choice.id);
  const ready = ({ dryRun, startModel }) => startModel(startDryRunStep(dryRun));

  describe('the key line', () => {
    const KEY =
      'Amounts that depend on the roll read Great / Pass / Short. Hover an action for details.';

    it('shows only when every rolling action has the same non-empty tiers', () => {
      const same = ready(counted([rolling('one'), rolling('two')]));
      assert.equal(same.fxKey, KEY);
      assert.equal(card(same, 'one').effect.line, 'Heat +1 / +1 / 0');
    });

    it('is empty with the check off, with no rolling action and with differing lists', () => {
      const none = ready(counted([]));
      assert.equal(none.fxKey, '');
      const off = ready(
        preview(oneStep(), { sys: system({ ...library(), check: { enabled: false } }) })
      );
      assert.equal(off.fxKey, '');
      const differ = ready(
        counted([rolling('plain'), rolling('own', { difficulty: { successes: 0 } })])
      );
      assert.equal(differ.fxKey, '');
    });

    it('is empty for two custom picks whose tiers differ, and for an action with no tier', () => {
      const lib = forgeLibrary();
      const hammer = (id, successes) => rolling(id, { difficulty: { successes } });
      lib.actions = lib.actions.filter((entry) => entry.check !== 'roll');
      lib.actions.push(hammer('a', 0), hammer('b', 1));
      const sys = system(lib, COUNTED());
      const { dryRun, startModel } = preview(oneStep(), { sys });
      assert.equal(ready({ dryRun, startModel }).fxKey, '', 'a shared tier no longer makes a key');
      const blank = counted([rolling('plain'), rolling('void')], undefined, ['void']);
      const read = ready(blank);
      assert.deepEqual(card(read, 'void').choices, []);
      assert.equal(read.fxKey, '', 'an action with no tier counts as differing');
    });

    it('collapses a card to its amounts only while the key shows, else names its tiers', () => {
      const keyed = ready(counted([rolling('plain')]));
      assert.equal(card(keyed, 'plain').effect.line, 'Heat +1 / +1 / 0');
      const split = ready(
        counted([rolling('plain'), rolling('own', { difficulty: { successes: 0 } })])
      );
      assert.equal(
        card(split, 'plain').effect.line,
        'Great: Heat +1 · Pass: Heat +1 · Short: No change'
      );
      assert.equal(card(split, 'own').effect.line, 'Heat +1');
    });
  });

  it('gives each rolling card the tiers its own plan can take', () => {
    const read = ready(
      counted([rolling('plain'), rolling('own', { difficulty: { successes: 0 } })])
    );
    assert.deepEqual(choicesOf(read, 'plain'), ['great', 'pass', 'short']);
    assert.deepEqual(choicesOf(read, 'own'), ['great', 'pass']);
    assert.deepEqual(card(read, 'own').choices[1], {
      id: 'pass',
      name: 'Pass',
      text: 'Heat +1',
    });
    assert.deepEqual(card(read, 'stoke').choices, [], 'a card that does not roll has none');
  });

  it('follows a difficulty-tier pick and a recipe override for that action', () => {
    const read = ready(
      counted(
        [rolling('picked', { difficulty: { tierId: 'zero' } }), rolling('set'), rolling('plain')],
        (json) => {
          json.iterative.actionDifficulty = [{ actionId: 'set', difficulty: { tierId: 'zero' } }];
        }
      )
    );
    assert.deepEqual(choicesOf(read, 'picked'), ['great', 'pass']);
    assert.deepEqual(choicesOf(read, 'set'), ['great', 'pass']);
    assert.deepEqual(choicesOf(read, 'plain'), ['great', 'pass', 'short']);
  });

  it('reads a card’s tiers with no choices while the terms check is off', () => {
    const lib = { ...library(), check: { enabled: false } };
    const { dryRun, startModel } = preview(oneStep(), { sys: system(lib) });
    assert.deepEqual(card(ready({ dryRun, startModel }), 'hammer').choices, []);
  });
});
