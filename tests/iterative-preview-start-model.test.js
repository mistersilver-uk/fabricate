/**
 * The Preview start model's slice: the Start control and its blocked or refused note, the
 * requirements row, the check controls, the action cards and key line, and the circumstance
 * picker, read over `previewReads` from dry runs over the forge library.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { iterativeIssueTarget } from '../src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipeReadiness.js';
import {
  dryRunRefusal,
  refuseDryRun,
  setDryRunCircumstance,
  startDryRunStep,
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
  preview as worldPreview,
  press,
  addEdge,
  card,
  materialPreview,
  circumstanceLibrary,
  circumstanceRun,
  STEADY_HAND,
  requiring,
  gmVoiceWords,
  ASK_MARK,
  FIX_MARK,
} from './helpers/iterativePreviewWorld.js';
import { createKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

installFoundryUtilsEnv();

const KEYED = createKeyedI18n();
const keyed = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const NO_SUCCESS_ISSUE = 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeNoSuccessRule';
const tab = (name) => localized(`FABRICATE.Admin.Manager.Recipe.Tabs.${name}`);
const SLOTTED = createKeyedI18n({ fillSlots: true });
const EFFECT = 'FABRICATE.Admin.Manager.Iterative';
const JOURNAL_CARD = 'FABRICATE.App.Journal.Iterative.Card';
const JOURNAL_REFUSAL = 'FABRICATE.App.Journal.Iterative.Refusal';
const line = (key, data, when, whenData = {}) =>
  `${rendered(`${EFFECT}.${key}`, data)} · ${rendered(`${EFFECT}.${when}`, whenData)}`;
const add = (amount) =>
  rendered('FABRICATE.App.Journal.Iterative.Chip.Add', { counter: 'Heat', amount });
const none = rendered(`${PREVIEW}.NoChange`);
const outcome = (name, changes) => rendered(`${PREVIEW}.EffectOutcome`, { outcome: name, changes });
const single = (values) => rendered(`${PREVIEW}.EffectSingle`, { counter: 'Heat', values });
const slotted = (key, data) => (data ? SLOTTED.format(key, data) : SLOTTED.localize(key));
const slottedPreview = (draft, options = {}) =>
  worldPreview(draft, { ...options, localize: slotted });
const keyedPreview = (draft, options = {}) => worldPreview(draft, { ...options, localize: keyed });

describe('Start', () => {
  it('reads the ready note, and the label by step', () => {
    const single = keyedPreview(oneStep());
    assert.deepEqual(single.startModel(single.dryRun).start, {
      label: localized(`${PREVIEW}.StartCrafting`),
      disabled: false,
      noteState: 'ready',
      note: localized(`${PREVIEW}.StartReady`),
      refusal: null,
    });
    const multi = keyedPreview(twoSteps());
    assert.equal(
      multi.startModel(multi.dryRun).start.label,
      localized(`${PREVIEW}.StartStep`, { index: 1 })
    );
  });

  it('is disabled by a blocker, naming the issue, its step and its tab', () => {
    const recipe = keyedPreview(oneStep((json) => (json.iterative.step.success = [])));
    assert.deepEqual(recipe.startModel(recipe.dryRun).start, {
      label: localized(`${PREVIEW}.StartCrafting`),
      disabled: true,
      noteState: 'blocked',
      note: localized(`${PREVIEW}.StartBlockedRecipe`, {
        issue: localized(NO_SUCCESS_ISSUE),
        tab: tab('Overview'),
      }),
      refusal: null,
    });
    const step = keyedPreview(twoSteps((json) => (json.steps[1].iterative.success = [])));
    assert.equal(
      step.startModel(step.dryRun).start.note,
      localized(`${PREVIEW}.StartBlockedStep`, {
        index: 2,
        issue: localized(NO_SUCCESS_ISSUE),
        tab: tab('Overview'),
      })
    );
    assert.equal(step.startModel(step.dryRun).start.disabled, true);
  });

  it('sends a recipe-scoped unknown prerequisite to the Requirements tab', () => {
    const recipe = keyedPreview(oneStep((json) => (json.iterative.prerequisiteIds = ['ghost'])));
    const { disabled, note } = recipe.startModel(recipe.dryRun).start;
    assert.equal(disabled, true);
    assert.equal(
      note,
      localized(`${PREVIEW}.StartBlockedRecipe`, {
        issue: localized(
          'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownPrerequisite'
        ),
        tab: tab('Requirements'),
      })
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

  it('carries a refused start, naming the counter whose start fails', () => {
    const draft = oneStep(addEdge('@abilities.str.mod'));
    const { dryRun, startModel } = keyedPreview(draft, { actor: null });
    const refused = startDryRunStep(dryRun);
    assert.deepEqual(startModel(refused).start.refusal, {
      title: localized(`${PREVIEW}.StartRefusedRecipe`),
      text: localized(`${PREVIEW}.StartRefusedAmountNoActor`, { counter: 'Edge' }),
    });
    assert.equal(startModel(dryRun).start.refusal, null);
    const valueless = { id: 'a-valueless', getRollData: () => ({}) };
    const character = keyedPreview(draft, { actor: valueless });
    assert.equal(
      character.startModel(startDryRunStep(character.dryRun)).start.refusal.text,
      localized(`${PREVIEW}.StartRefusedAmount`, { counter: 'Edge' })
    );
    const multi = keyedPreview(twoSteps(addEdge('@abilities.str.mod')), { actor: null });
    assert.equal(
      multi.startModel(startDryRunStep(multi.dryRun)).start.refusal.title,
      localized(`${PREVIEW}.StartRefused`)
    );
  });

  it('reads any other refusal of a start by its code alone', () => {
    const { dryRun, startModel } = keyedPreview(oneStep());
    const read = (refusal) => startModel(refuseDryRun(dryRun, refusal)).start.refusal;
    const code = localized('FABRICATE.App.Journal.Reason.IterativeExpressionInvalid');
    assert.equal(
      read(dryRunRefusal('expression-invalid', { entryId: 'ghost' })).text,
      code,
      'a counter the library does not know is not named'
    );
    assert.equal(read(dryRunRefusal('expression-invalid')).text, code);
    const notReady = read(dryRunRefusal('iterative-not-ready', { entryId: 'heat' })).text;
    const dice = read(dryRunRefusal('roll-unavailable', { entryId: 'heat' })).text;
    assert.deepEqual(
      [notReady, dice],
      [localized(`${PREVIEW}.StartRefusedNotReady`), localized(`${PREVIEW}.StartRefusedDice`)],
      'the Preview words its own start refusals, and only an unreadable amount names its counter'
    );
  });

  it('reads a refused start in the GM voice, fixing it rather than asking the GM', () => {
    const voiced = worldPreview(oneStep(), { localize: gmVoiceWords(keyed) });
    const refusal = dryRunRefusal('expression-invalid', { entryId: 'ghost' });
    const { text } = voiced.startModel(refuseDryRun(voiced.dryRun, refusal)).start.refusal;
    assert.ok(text.includes(FIX_MARK));
    assert.ok(!text.includes(ASK_MARK));
  });

  it('shows a refusal as the start notice only on the ready face', () => {
    const { dryRun, startModel } = keyedPreview(oneStep());
    const refusal = dryRunRefusal('expression-invalid', { entryId: 'heat' });
    assert.equal(typeof startModel(refuseDryRun(dryRun, refusal)).start.refusal.text, 'string');
    const running = refuseDryRun(startDryRunStep(dryRun), refusal);
    assert.equal(startModel(running).start.refusal, null, 'a running step has no Start notice');
  });
});

const REASON = 'FABRICATE.App.Journal.Reason';
/** Each refusal's note and tone as the Preview read them before it stopped judging cards itself. */
const EXPECTED_REFUSAL_NOTES = {
  ghost: [localized(`${REASON}.IterativeUnknownCounter`), 'muted'],
  bodge: [localized(`${JOURNAL_REFUSAL}.ExpressionInvalid`, { counter: 'Fuel' }), 'muted'],
  garble: [localized(`${REASON}.IterativeInvalidEntry`), 'muted'],
  gated: [localized(`${JOURNAL_CARD}.NeedsHidden`), 'muted'],
  temper: [
    localized(`${JOURNAL_CARD}.Needs`, {
      needs: localized('FABRICATE.App.Journal.Iterative.Rule.Counter', {
        counter: 'Heat',
        op: '≥',
        value: 2,
      }),
    }),
    'muted',
  ],
  heave: [localized(`${JOURNAL_CARD}.Short`, { amount: 5, counter: 'Fuel', value: 4 }), 'danger'],
};

describe('the cards', () => {
  it('reads each sub-line', () => {
    const world = slottedPreview(oneStep());
    const { startModel } = world;
    const dry = startDryRunStep(world.dryRun);
    const ready = startModel(dry);
    const notes = Object.fromEntries(
      ready.cards.map((entry) => [entry.actionId, [entry.note, entry.card.noteTone]])
    );
    const costs = (amount) =>
      rendered(`${PREVIEW}.CardCosts`, {
        costs: rendered(`${PREVIEW}.CardCost`, { counter: 'Fuel', amount: String(amount) }),
      });
    const sub = (cost, check) => `${cost} · ${check}`;
    const noCost = rendered(`${JOURNAL_CARD}.NoCost`);
    const noCheck = rendered(`${JOURNAL_CARD}.NoCheck`);
    const rolls = rendered(`${PREVIEW}.CardRollsDc`, { dc: '0' });
    const needsHeat = rendered(`${JOURNAL_CARD}.Needs`, {
      needs: rendered('FABRICATE.App.Journal.Iterative.Rule.Counter', {
        counter: 'Heat',
        op: '≥',
        value: '2',
      }),
    });
    const hazard = rendered(`${JOURNAL_CARD}.HazardAtLeast`, {
      counter: 'Heat',
      effects: rendered('FABRICATE.App.Journal.Iterative.Chip.Add', {
        counter: 'Heat',
        amount: '1',
      }),
      threshold: '0',
      value: '0',
    });
    assert.deepEqual(notes, {
      stoke: [sub(costs(1), noCheck), 'muted'],
      hammer: [sub(noCost, rolls), 'muted'],
      idle: [sub(noCost, noCheck), 'muted'],
      blast: [sub(noCost, noCheck), 'muted'],
      heave: [sub(costs(5), noCheck), 'muted'],
      grind: [sub(noCost, noCheck), 'muted'],
      warp: [sub(noCost, noCheck), 'muted'],
      temper: [needsHeat, 'muted'],
      quench: [sub(hazard, noCheck), 'danger'],
      chase: [sub(noCost, rolls), 'muted'],
      polish: [sub(noCost, rolls), 'muted'],
      flare: [sub(noCost, rolls), 'muted'],
    });
    const short = startModel(press(dry, 'stoke', 'stoke'));
    assert.deepEqual(
      [card(short, 'heave').note, card(short, 'heave').card.noteTone],
      [rendered(`${JOURNAL_CARD}.Short`, { amount: '5', counter: 'Fuel', value: '4' }), 'danger']
    );
    assert.equal(card(short, 'heave').card.enabled, false);
    assert.equal(
      card(ready, 'warp').card.enabled,
      true,
      'a refusal only the resolver sees is not disabled'
    );
  });

  it('reads each effect line from the dry resolutions', () => {
    const world = slottedPreview(oneStep());
    const ready = world.startModel(startDryRunStep(world.dryRun));
    const effects = Object.fromEntries(ready.cards.map((entry) => [entry.actionId, entry.effect]));
    const fuelDown = rendered('FABRICATE.App.Journal.Iterative.Chip.Subtract', {
      counter: 'Fuel',
      amount: '1',
    });
    const summary = (amount, when = 'WhenEvery') =>
      line('EffectSummaryAdd', { counter: 'Heat', amount }, when);
    assert.deepEqual(effects.stoke, { line: add('1'), detail: add('1') });
    assert.deepEqual(effects.idle, { line: none, detail: none });
    assert.deepEqual(effects.hammer, {
      line: single('0 / +1'),
      detail: `${outcome('Miss', none)}\n${outcome('Hit', add('1'))}`,
    });
    assert.deepEqual(effects.polish, {
      line: add('2'),
      detail: `${outcome('Miss', add('2'))}\n${outcome('Hit', add('2'))}`,
    });
    assert.deepEqual(effects.chase, {
      line: `${outcome('Miss', fuelDown)} · ${outcome('Hit', add('1'))}`,
      detail: `${outcome('Miss', fuelDown)}\n${outcome('Hit', add('1'))}`,
    });
    const flareHit = outcome('Hit', summary('1d4', 'WhenOne'));
    assert.deepEqual(effects.flare, {
      line: `${outcome('Miss', add('1'))} · ${flareHit}`,
      detail: `${outcome('Miss', add('1'))}\n${flareHit}`,
    });
    assert.equal(effects.grind.line, summary('1d4'));
    assert.equal(effects.warp.line, summary('1 / 0'));
    assert.equal(ready.fxKey, rendered(`${PREVIEW}.FxKey`, { outcomes: 'Miss / Hit' }));
    assert.deepEqual(card(ready, 'stoke').ariaLabel, {
      ready: rendered(`${PREVIEW}.Take`, { action: 'Stoke' }),
      busy: rendered(`${PREVIEW}.TakeBusy`, { action: 'Stoke' }),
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
    const { dryRun, startModel } = slottedPreview(oneStep(), { sys: system(lib) });
    const ready = startModel(startDryRunStep(dryRun));
    assert.equal(
      card(ready, 'light').effect.line,
      line('EffectSummaryApplyFor', { status: 'Roaring', amount: '1 / 0' }, 'WhenEvery')
    );
    assert.equal(
      card(ready, 'lost').effect.line,
      line('EffectSummaryApplyFor', { status: 'ghost', amount: '2' }, 'WhenEvery')
    );
  });

  it('reads each rolling card at the one Landing Outcome while the terms check is off', () => {
    const sys = system({ ...library(), check: { enabled: false } });
    const { dryRun, startModel } = slottedPreview(oneStep(), { sys });
    const ready = startModel(startDryRunStep(dryRun));
    assert.equal(ready.fxKey, '', 'no per-tier key without tiers');
    assert.equal(ready.checks, null, 'Choose mode is not offered');
    assert.deepEqual(card(ready, 'hammer').effect, {
      line: add('1'),
      detail: outcome('Hit', add('1')),
    });
  });

  it('falls back to the landing outcome’s id when its name is blank, never an empty tier label', () => {
    const routed = structuredClone(ROUTED_CHECK);
    routed.fixedOutcomes[1].name = '';
    const sys = system({ ...library(), check: { enabled: false } }, routed);
    const { dryRun, startModel } = slottedPreview(oneStep(), { sys });
    const { detail } = card(startModel(startDryRunStep(dryRun)), 'hammer').effect;
    assert.equal(detail, outcome('hit', add('1')));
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
    const { dryRun, startModel } = slottedPreview(oneStep(), { sys: system(lib) });
    const gated = card(startModel(startDryRunStep(dryRun)), 'gated');
    const hit = outcome(
      'Hit',
      rendered('FABRICATE.App.Journal.Iterative.List.Comma', {
        first: line('EffectSummaryAdd', { counter: 'Heat', amount: '1d4' }, 'WhenOne'),
        next: line('EffectSummaryAdd', { counter: 'Heat', amount: '2' }, 'WhenMany', {
          count: '2',
        }),
      })
    );
    assert.deepEqual(gated.effect, {
      line: `${outcome('Miss', none)} · ${hit}`,
      detail: `${outcome('Miss', none)}\n${hit}`,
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
    const { dryRun, startModel } = slottedPreview(oneStep(), { sys });
    const ready = startModel(startDryRunStep(dryRun));
    assert.equal(card(ready, 'plain').effect.line, single('0 / 0 / +3'));
    assert.equal(card(ready, 'hard').effect.line, add('3'));
  });

  it('reads a setup fault by its counter, with nothing said about what was spent', () => {
    const lib = library();
    lib.actions.push(
      action('bodge', {
        costs: [{ id: 'botch', counterId: 'fuel', amount: '1 / 0', needsEnough: true }],
      })
    );
    const { dryRun, startModel } = keyedPreview(oneStep(), { sys: system(lib) });
    const bodge = card(startModel(startDryRunStep(dryRun)), 'bodge');
    assert.equal(
      bodge.note,
      localized(`${JOURNAL_REFUSAL}.ExpressionInvalid`, { counter: 'Fuel' })
    );
    assert.equal(bodge.card.noteTone, 'muted', 'a setup fault is a quiet note, not a hazard');
  });

  it('reads a setup fault in the GM voice, fixing it rather than asking the GM', () => {
    const lib = library();
    lib.actions.push(
      action('bodge', {
        costs: [{ id: 'botch', counterId: 'fuel', amount: '1 / 0', needsEnough: true }],
      })
    );
    const voiced = worldPreview(oneStep(), { sys: system(lib), localize: gmVoiceWords(keyed) });
    const { note } = card(voiced.startModel(startDryRunStep(voiced.dryRun)), 'bodge');
    assert.ok(note.includes(FIX_MARK));
    assert.ok(!note.includes(ASK_MARK));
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
    const { dryRun, startModel } = keyedPreview(oneStep(), {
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
    const { dryRun, startModel } = keyedPreview(oneStep(), { sys: system(lib) });
    const short = startModel(press(startDryRunStep(dryRun), 'stoke', 'stoke'));
    assert.deepEqual(
      [card(short, 'heave').note, card(short, 'heave').card.noteTone],
      [localized('FABRICATE.App.Journal.Iterative.Card.ShortHidden'), 'danger']
    );
  });

  it('draws no key with no usable check, and names a step that allows no actions', () => {
    const sys = system(library(), null);
    const { dryRun, startModel } = slottedPreview(oneStep(), { sys });
    const ready = startModel(startDryRunStep(dryRun));
    assert.equal(ready.fxKey, '');
    assert.equal(
      card(ready, 'hammer').effect.line,
      line('EffectSummaryAdd', { counter: 'Heat', amount: '1' }, 'WhenOne'),
      'a refused tier reads its effects'
    );
    const empty = { sys: system({ ...library(), actions: [] }) };
    const none = slottedPreview(
      oneStep((json) => (json.iterative.step.actions = { mode: 'all', actionIds: [] })),
      empty
    );
    assert.equal(none.startModel(none.dryRun).start.disabled, false, 'nothing blocks the start');
    const blank = none.startModel(startDryRunStep(none.dryRun));
    assert.deepEqual([blank.cards, blank.noActions], [[], rendered(`${PREVIEW}.NoActionsRecipe`)]);
    const multi = slottedPreview(
      twoSteps((json) => (json.steps[0].iterative.actions = { mode: 'all', actionIds: [] })),
      { sys: { ...empty.sys, features: { multiStepRecipes: true } } }
    );
    assert.equal(multi.startModel(multi.dryRun).start.disabled, false, 'nothing blocks step 1');
    assert.equal(
      multi.startModel(startDryRunStep(multi.dryRun)).noActions,
      rendered(`${PREVIEW}.NoActionsStep`)
    );
    assert.equal(startModel(dryRun).cards.length, 0, 'no card before the step starts');
  });
});

describe('Used up, and what a card uses', () => {
  it('gives each card one Uses chip and no materials note, every material counted as held', () => {
    const { dryRun, startModel } = materialPreview(oneStep(), { localize: slotted });
    const running = startModel(startDryRunStep(dryRun));
    const LIST = 'FABRICATE.App.Journal.Iterative.List';
    const comma = (first, next) => rendered(`${LIST}.Comma`, { first, next });
    const or = (first, last) => rendered(`${LIST}.Or`, { first, last });
    const of = (component, quantity) =>
      rendered('FABRICATE.App.Journal.Iterative.Material.Option', { component, quantity });
    const uses = (materials) => rendered(`${PREVIEW}.Uses`, { materials });
    const coin = rendered('FABRICATE.App.Journal.Iterative.Material.Currency', {
      amount: '5',
      unit: 'gp',
    });
    const stoke = comma(or(of('Coal', '1'), of('Charcoal', '2')), of('Charcoal', '1'));
    assert.deepEqual(card(running, 'stoke').materials, [
      { id: 'uses', label: uses(stoke), options: null },
    ]);
    assert.deepEqual(card(running, 'idle').materials, [
      { id: 'uses', label: uses(comma(of('Charcoal', '1'), coin)), options: null },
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
    const { dryRun, startModel } = circumstanceRun(system(circumstanceLibrary()), {
      localize: keyed,
    });
    assert.deepEqual(startModel(dryRun).circumstance, {
      label: localized(`${PREVIEW}.Circumstance`),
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

describe('the requirements and Start', () => {
  const prerequisites = [STEADY_HAND];
  const multi = { ...system(), features: { multiStepRecipes: true } };

  it('warns of step 1’s unmet requirement, naming the character, and never blocks Start', () => {
    const {
      dryRun: bare,
      startModel,
      gate,
    } = keyedPreview(twoSteps(requiring), {
      prerequisites,
      sys: multi,
    });
    const dryRun = withDryRunGate(bare, gate);
    const ready = startModel(dryRun);
    assert.deepEqual(
      ready.prerequisites.rows.map(({ id, met }) => [id, met]),
      [['steady', false]]
    );
    assert.deepEqual([ready.start.disabled, ready.start.noteState], [false, 'ready']);
    assert.deepEqual(ready.prerequisites.warning, {
      title: localized(`${PREVIEW}.RequirementsWarning`),
      detail: localized(`${PREVIEW}.RequirementsWarningDetail`, {
        name: 'Idrin',
        requirements: 'Steady hand',
      }),
    });
    assert.equal(startDryRunStep(dryRun).phase, 'running', 'the start goes ahead');
  });

  it('states No actor’s unmet requirements without a name', () => {
    const { dryRun, startModel } = keyedPreview(twoSteps(requiring), {
      prerequisites,
      actor: null,
      sys: multi,
    });
    assert.equal(
      startModel(dryRun).prerequisites.warning.detail,
      localized(`${PREVIEW}.RequirementsWarningNoActor`, { name: '', requirements: 'Steady hand' })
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
    return slottedPreview(json, { sys: system(lib, COUNTED()), unusable });
  };
  const choicesOf = (ready, id) => card(ready, id).choices.map((choice) => choice.id);
  const ready = ({ dryRun, startModel }) => startModel(startDryRunStep(dryRun));

  describe('the key line', () => {
    const KEY = rendered(`${PREVIEW}.FxKey`, { outcomes: 'Great / Pass / Short' });

    it('shows only when every rolling action has the same non-empty tiers', () => {
      const same = ready(counted([rolling('one'), rolling('two')]));
      assert.equal(same.fxKey, KEY);
      assert.equal(card(same, 'one').effect.line, single('+1 / +1 / 0'));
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
      const shared = ready(counted([rolling('plain')]));
      assert.equal(card(shared, 'plain').effect.line, single('+1 / +1 / 0'));
      const split = ready(
        counted([rolling('plain'), rolling('own', { difficulty: { successes: 0 } })])
      );
      assert.equal(
        card(split, 'plain').effect.line,
        [outcome('Great', add('1')), outcome('Pass', add('1')), outcome('Short', none)].join(' · ')
      );
      assert.equal(card(split, 'own').effect.line, add('1'));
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
      text: add('1'),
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
