/**
 * The Preview goal model's slice: the title, status, step chips, goal facts, route strip, used-up
 * strip, counter rows and active statuses, read over `previewReads` from dry runs over the forge
 * library.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  nextDryRunStep,
  startDryRunStep,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { atLeast } from './helpers/iterativeAttemptFixtures.js';
import {
  FUEL_OUT,
  action,
  library,
  system,
  twoSteps,
  oneStep,
  preview,
  preview as worldPreview,
  press,
  pressUntil,
  addEdge,
  materialPreview,
  REWARDS,
} from './helpers/iterativePreviewWorld.js';
import { createKeyedI18n, localized, mentions } from './helpers/localizedCopy.js';

installFoundryUtilsEnv();

const KEYED = createKeyedI18n();
const keyed = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const UNRESOLVED = localized('FABRICATE.Admin.Manager.Recipe.Iterative.StartUnresolved');
const ROUTE_NOW = 'FABRICATE.App.Journal.Iterative.Route.Now';
const qty = (n) => localized('FABRICATE.App.Journal.Quantity', { n });
const keyedPreview = (draft, options = {}) => worldPreview(draft, { ...options, localize: keyed });

describe('title, status and step chips', () => {
  it('reads each phase of a multi-step recipe', () => {
    const { dryRun, goalModel } = keyedPreview(twoSteps());
    const ready = goalModel(dryRun);
    const title = (index, name) => localized(`${PREVIEW}.StepTitle`, { index, count: 2, name });
    const chip = (index, name) => localized(`${PREVIEW}.StepChip`, { index, name });
    const session = (number) => localized(`${PREVIEW}.StatusSession`, { session: number });
    assert.equal(ready.title, title(1, 'Forge 1'));
    assert.deepEqual(ready.status, { label: localized(`${PREVIEW}.StatusReady`), tone: 'accent' });
    assert.deepEqual(ready.steps, [
      { index: 0, label: chip(1, 'Forge 1'), tone: 'neutral', current: true },
      { index: 1, label: chip(2, 'Forge 2'), tone: 'neutral', current: false },
    ]);
    const running = startDryRunStep(dryRun);
    assert.deepEqual(goalModel(running).status, { label: session(1), tone: 'info' });
    assert.equal(goalModel(running).steps[0].tone, 'info');
    assert.deepEqual(goalModel(press(running, 'stoke')).status, {
      label: session(2),
      tone: 'info',
    });
    const ended = pressUntil(running, 'stoke');
    assert.deepEqual(goalModel(ended).status, {
      label: localized(`${PREVIEW}.StatusSucceeded`),
      tone: 'positive',
    });
    assert.deepEqual(
      goalModel(ended).steps.map(({ tone }) => tone),
      ['positive', 'neutral']
    );
    const second = goalModel(nextDryRunStep(ended));
    assert.equal(second.title, title(2, 'Forge 2'));
    assert.deepEqual(
      second.steps.map(({ tone, current }) => [tone, current]),
      [
        ['positive', false],
        ['neutral', true],
      ]
    );
  });

  it('reads a failure, and a single step by the recipe name with no chips', () => {
    const { dryRun, goalModel } = keyedPreview(
      oneStep((json) => (json.iterative.step.success = [atLeast('heat', 99)]))
    );
    const ready = goalModel(dryRun);
    assert.equal(ready.title, 'Forged Blade');
    assert.deepEqual(ready.steps, []);
    const failed = goalModel(pressUntil(startDryRunStep(dryRun), 'stoke'));
    assert.deepEqual(failed.status, {
      label: localized(`${PREVIEW}.StatusFailed`),
      tone: 'danger',
    });
  });

  it('reads a multi-step recipe’s step description, and none on a single step', () => {
    const multi = preview(twoSteps((json) => (json.steps[0].description = 'Heat the bar.')));
    assert.equal(multi.goalModel(multi.dryRun).description, 'Heat the bar.');
    const single = preview(oneStep());
    assert.equal(single.goalModel(single.dryRun).description, '');
  });
});

describe('the goal', () => {
  const NOT_YET = {
    holds: false,
    icon: 'fa-regular fa-circle',
    tone: '',
    state: localized(`${PREVIEW}.GoalNotYet`),
  };
  const holds = (icon, tone) => ({
    holds: true,
    icon,
    tone,
    state: localized(`${PREVIEW}.GoalHolds`),
  });
  const needs = (op, value) => localized(`${PREVIEW}.GoalNeeds`, { op, value });
  const endsAt = (op, value) => localized(`${PREVIEW}.GoalEndsAt`, { op, value });
  const ruleOf = (counter, now, rule, held = NOT_YET) => ({ counter, now, rule, ...held });

  it('states each rule as its counter, its value now and its threshold, and whether it holds', () => {
    const draft = twoSteps((json) => {
      json.steps[0].iterative.success = [atLeast('heat', 4), atLeast('fuel', 1)];
      json.steps[0].iterative.failure = [FUEL_OUT, atLeast('heat', 50)];
    });
    const { dryRun, goalModel } = keyedPreview(draft);
    const holding = holds('fas fa-circle-check', 'positive');
    assert.deepEqual(goalModel(dryRun).goal, {
      ariaLabel: localized(`${PREVIEW}.Goal`),
      nowWord: localized(`${PREVIEW}.GoalNow`),
      ends: [
        {
          kind: 'success',
          label: localized(`${PREVIEW}.SucceedsWhen`),
          join: localized(`${PREVIEW}.GoalAnd`),
          none: localized(`${PREVIEW}.NoSuccessRule`),
          rules: [ruleOf('Heat', '0', needs('≥', 4)), ruleOf('Fuel', '6', needs('≥', 1), holding)],
        },
        {
          kind: 'failure',
          label: localized(`${PREVIEW}.FailsWhen`),
          join: localized(`${PREVIEW}.GoalOr`),
          none: localized(`${PREVIEW}.NoFailureRule`),
          rules: [ruleOf('Fuel', '6', endsAt('≤', 0)), ruleOf('Heat', '0', endsAt('≥', 50))],
        },
      ],
    });
    const out = pressUntil(startDryRunStep(dryRun), 'heave');
    const heaved = goalModel(press(startDryRunStep(dryRun), 'heave')).goal.ends[1].rules[0];
    assert.deepEqual(heaved, ruleOf('Fuel', '1', endsAt('≤', 0)));
    assert.equal(out.phase, 'running', 'heave cannot drain the last fuel');
  });

  it('marks a holding failure rule, and reads a non-counter rule in its own words', () => {
    const holding = keyedPreview(
      oneStep((json) => (json.iterative.step.failure = [atLeast('heat', 0)]))
    );
    assert.deepEqual(holding.goalModel(holding.dryRun).goal.ends[1].rules, [
      ruleOf('Heat', '0', endsAt('≥', 0), holds('fas fa-circle-xmark', 'danger')),
    ]);
    const sessions = keyedPreview(
      oneStep(
        (json) => (json.iterative.step.failure = [{ source: 'sessionCount', op: '>=', value: 3 }])
      )
    );
    assert.deepEqual(sessions.goalModel(sessions.dryRun).goal.ends[1].rules, [
      {
        text: localized('FABRICATE.App.Journal.Iterative.Rule.Sessions', {
          threshold: localized('FABRICATE.App.Journal.Iterative.Threshold.AtLeast', { value: 3 }),
        }),
        ...NOT_YET,
      },
    ]);
  });

  it('reads a missing kind, and an unresolved start as a dash that does not hold', () => {
    const draft = oneStep((json) => {
      json.iterative.counters.push({ counterId: 'edge', startFormula: '5 + 1d6', visible: true });
      json.iterative.step.success = [atLeast('edge', 0)];
      json.iterative.step.failure = [];
    });
    const { dryRun, goalModel } = keyedPreview(draft);
    const [success, failure] = goalModel(dryRun).goal.ends;
    assert.deepEqual(success.rules, [ruleOf('Edge', '—', needs('≥', 0))]);
    assert.deepEqual(
      [failure.label, failure.rules, failure.none],
      [localized(`${PREVIEW}.FailsWhen`), [], localized(`${PREVIEW}.NoFailureRule`)]
    );
    const tongs = keyedPreview(oneStep((json) => (json.iterative.step.success = [])));
    const [none] = tongs.goalModel(tongs.dryRun).goal.ends;
    assert.deepEqual([none.rules, none.none], [[], localized(`${PREVIEW}.NoSuccessRule`)]);
  });
});

describe('the counters', () => {
  it('reads a plain start, its bounds, its target and who sees it', () => {
    const draft = oneStep((json) => {
      json.iterative.counters[0].target = 8;
      json.iterative.counters[1].visible = false;
    });
    const { dryRun, goalModel } = keyedPreview(draft);
    const bounds = (min, max) => localized(`${PREVIEW}.Bounds`, { min, max });
    assert.deepEqual(goalModel(dryRun).counters, {
      rows: [
        {
          counterId: 'heat',
          label: 'Heat',
          value: '0',
          resolved: true,
          bounds: bounds(localized(`${PREVIEW}.NoMin`), localized(`${PREVIEW}.NoMax`)),
          target: '8',
          players: localized(`${PREVIEW}.Shown`),
        },
        {
          counterId: 'fuel',
          label: 'Fuel',
          value: '6',
          resolved: true,
          bounds: bounds('0', '10'),
          target: '—',
          players: localized(`${PREVIEW}.Hidden`),
        },
      ],
      empty: localized(`${PREVIEW}.CountersEmptyRecipe`),
    });
  });

  it('reads the bounds of the first Counter Instance when an id repeats', () => {
    const { dryRun, goalModel } = keyedPreview(oneStep());
    const repeated = (terms) => ({
      ...terms,
      counters: terms.counters.map((counter) =>
        counter.id === 'heat' ? { ...counter, limit: 'perRecipe' } : counter
      ),
      instances: [
        ...terms.instances.map((entry) =>
          entry.counterId === 'heat' ? { ...entry, min: 5, max: 6 } : entry
        ),
        { counterId: 'heat', min: 3, max: 4, start: 3 },
      ],
    });
    const heat = goalModel(dryRun, repeated).counters.rows.filter(
      ({ counterId }) => counterId === 'heat'
    );
    const first = localized(`${PREVIEW}.Bounds`, { min: '5', max: '6' });
    assert.deepEqual(
      heat.map(({ bounds }) => bounds),
      [first, first]
    );
  });

  it('reads a formula start as unresolved, beside the plain starts it does not block', () => {
    const draft = twoSteps(addEdge('5 + 1d6'));
    const { dryRun, goalModel } = keyedPreview(draft);
    const ready = goalModel(dryRun);
    assert.deepEqual(
      ready.counters.rows.map(({ value }) => value),
      ['0', '6', UNRESOLVED]
    );
    assert.equal(ready.counters.empty, localized(`${PREVIEW}.CountersEmptyStep`));
  });

  it('reads a carried start by the counters the previous step ended with', () => {
    const { dryRun, goalModel } = preview(twoSteps());
    const ended = pressUntil(press(startDryRunStep(dryRun), 'blast'), 'stoke');
    const next = goalModel(nextDryRunStep(ended));
    assert.deepEqual(
      next.counters.rows.map(({ value }) => value),
      ended.state.counters.map(({ value }) => String(value))
    );
  });

  it('reads every start of a refused dry start as unresolved', () => {
    const lib = library();
    lib.version = 99;
    const { dryRun, goalModel } = keyedPreview(oneStep(), { sys: system(lib) });
    assert.deepEqual(
      goalModel(dryRun).counters.rows.map(({ value, resolved }) => [value, resolved]),
      [
        [UNRESOLVED, false],
        [UNRESOLVED, false],
      ]
    );
  });
});

describe('a simulation uses nothing', () => {
  it('answers no Used up strip, and no skipped contribution without a component rule', () => {
    const { dryRun, goalModel } = materialPreview();
    const dry = press(startDryRunStep(dryRun), 'stoke');
    for (const face of [dryRun, dry]) {
      assert.equal(goalModel(face).used, undefined);
      assert.equal(goalModel(face).contributionsSkipped, false);
    }
  });
});

describe('the route strip', () => {
  const marks = ({ rows }) =>
    rows.filter((row) => row.reached).map((row) => [row.id, row.fail, row.reachedName]);

  it('reads tiers labelled Produces, with Now on the tier the state selects', () => {
    const { dryRun, goalModel } = keyedPreview(twoSteps());
    const produces = goalModel(dryRun).produces;
    assert.equal(produces.label, localized(`${PREVIEW}.Produces`));
    assert.deepEqual(
      produces.rows.map(({ id, name, yields }) => [
        id,
        name,
        yields.map((item) => [item.name, item.quantity]),
      ]),
      [
        ['s0-fine', 'Fine', [['Blade', qty('2')]]],
        ['s0-plain', 'Plain', [['Blade', qty('1')]]],
        [
          'iterative-next-step',
          localized('FABRICATE.App.Journal.Iterative.Route.NextStep', { index: 2 }),
          [],
        ],
      ],
      'a set that produces nothing is no tier'
    );
    assert.deepEqual(marks(produces), [['s0-plain', false, localized(`${PREVIEW}.NowSuccess`)]]);
    const ended = goalModel(pressUntil(startDryRunStep(dryRun), 'stoke')).produces;
    assert.deepEqual(marks(ended), [], 'an ended step marks nothing');
  });

  it('marks the failure set too, and never a failure that produces nothing', () => {
    const { dryRun, goalModel } = keyedPreview(oneStep());
    assert.deepEqual(marks(goalModel(dryRun).produces), [
      ['s0-plain', false, localized(`${PREVIEW}.NowSuccess`)],
      ['s0-slag', true, localized(`${PREVIEW}.NowFailure`)],
    ]);
    const running = goalModel(startDryRunStep(dryRun)).produces;
    assert.equal(marks(running).length, 2, 'both marks while running');
    const ended = goalModel(pressUntil(startDryRunStep(dryRun), 'stoke'));
    assert.equal(ended.phase, 'ended');
    assert.deepEqual(marks(ended.produces), [], 'nor a failure mark once ended');
    const none = keyedPreview(oneStep((json) => json.resultGroups.splice(2, 1)));
    assert.deepEqual(marks(none.goalModel(none.dryRun).produces), [
      ['s0-plain', false, localized(`${PREVIEW}.NowSuccess`)],
    ]);
  });

  it('marks a set that is both the success and the failure set on each of its rows', () => {
    const { dryRun, goalModel } = keyedPreview(
      oneStep((json) => {
        json.resultGroups[1].producedWhen.push({ end: 'failure', rules: [] });
        json.resultGroups.splice(2, 1);
      })
    );
    const { rows } = goalModel(dryRun).produces;
    assert.deepEqual(marks({ rows }), [
      ['s0-plain', false, localized(`${PREVIEW}.NowSuccess`)],
      ['s0-plain', true, localized(`${PREVIEW}.NowFailure`)],
    ]);
    assert.ok(mentions(rows[1].props.title, ROUTE_NOW), 'the success row says it is Now');
    assert.ok(!mentions(rows[2].props.title, ROUTE_NOW), 'the failure row does not borrow it');
  });

  it('never marks the next step’s start as Now', () => {
    const { dryRun, goalModel } = keyedPreview(
      twoSteps((json) => (json.steps[0].resultGroups = []))
    );
    const produces = goalModel(dryRun).produces;
    assert.deepEqual(
      produces.rows.map(({ id }) => id),
      ['iterative-next-step']
    );
    assert.deepEqual(marks(produces), []);
    assert.ok(!mentions(produces.rows[0].props.title, ROUTE_NOW), 'nor its title');
  });

  it('reads a reward by its amount and a choice group by its members', () => {
    const { dryRun, goalModel } = keyedPreview(oneStep(() => {}, { rewards: REWARDS }));
    const ys = goalModel(dryRun).produces.rows.flatMap((row) => row.yields);
    const coin = 'Gold'; // the world's currency unit name for `gp`
    const [{ quantity: amount }] = REWARDS;
    assert.equal(ys.find((item) => item.name === coin).quantity, `${amount} ${coin}`);
    const group = ys.find((item) => mentions(item.name, `${PREVIEW}.GroupCrafterAnyOne`));
    const member = (name) => localized(`${PREVIEW}.ItemComponent`, { amount: '1', name });
    assert.deepEqual(
      [group.detail, group.quantity],
      [`${member('Blade')} · ${member('Axe')}`, null],
      'members once'
    );
  });

  it('draws no tier when nothing is set to be produced', () => {
    const { dryRun, goalModel } = keyedPreview(oneStep((json) => (json.resultGroups = [])));
    const produces = goalModel(dryRun).produces;
    assert.deepEqual([produces.rows, produces.empty], [[], localized(`${PREVIEW}.ProducesEmpty`)]);
  });
});

describe('the active statuses and a step’s pre-start rules', () => {
  /** The library with `glowing`, which `glow` applies until it is removed. */
  function glowLibrary() {
    const lib = library();
    lib.statuses = [{ id: 'glowing', label: 'Glowing', description: 'It glows.', maxStacks: 1 }];
    const glow = { id: 'glow', when: { combine: 'all' }, op: 'apply', amount: '' };
    lib.actions.push(
      action('glow', { effects: [{ ...glow, target: { kind: 'status', statusId: 'glowing' } }] })
    );
    return lib;
  }
  const isGlowing = Object.freeze({ source: 'status', op: 'in', statusIds: ['glowing'] });
  const listRuleFact = (goalModel) => goalModel.goal.ends[0].rules.find((rule) => rule.text);

  it('draws no statuses row when the library has no status', () => {
    const { dryRun, goalModel } = preview(oneStep());
    assert.equal(goalModel(dryRun).statuses, null);
    assert.equal(goalModel(startDryRunStep(dryRun)).statuses, null);
  });

  it('reads the statuses row on every face, none active before a status is applied', () => {
    const { dryRun, goalModel } = preview(oneStep(), { sys: system(glowLibrary()) });
    assert.deepEqual(goalModel(dryRun).statuses, []);
    const glowing = goalModel(press(startDryRunStep(dryRun), 'glow')).statuses;
    assert.deepEqual(
      glowing.map(({ statusId, text, title }) => [statusId, text, title]),
      [['glowing', 'Glowing', 'It glows.']]
    );
  });

  it('judges a later step’s pre-start rules against the statuses it carries', () => {
    const draft = twoSteps((json) => {
      json.steps[1].iterative.success = [...json.steps[1].iterative.success, isGlowing];
    });
    const { dryRun, goalModel } = preview(draft, { sys: system(glowLibrary()) });
    const ended = pressUntil(press(startDryRunStep(dryRun), 'glow', 'blast'), 'stoke');
    assert.deepEqual([ended.phase, ended.ended.kind], ['ended', 'success']);
    const ready = goalModel(nextDryRunStep(ended));
    assert.equal(ready.phase, 'ready');
    assert.equal(listRuleFact(ready).holds, true, 'the carried status holds before the start');
    assert.deepEqual(
      ready.statuses.map((chip) => chip.statusId),
      ['glowing']
    );
  });

  it('reads a status rule that holds while none of its statuses is active', () => {
    const lib = glowLibrary();
    lib.statuses.push({ id: 'chilled', label: 'Chilled', maxStacks: 1 });
    const neither = { source: 'status', op: 'notIn', statusIds: ['glowing', 'chilled'] };
    const draft = oneStep((json) => {
      json.iterative.step.success = [...json.iterative.step.success, neither];
    });
    const { dryRun, goalModel } = keyedPreview(draft, { sys: system(lib) });
    const fact = listRuleFact(goalModel(startDryRunStep(dryRun)));
    assert.equal(fact.holds, true);
    assert.equal(
      fact.text,
      localized('FABRICATE.App.Journal.Iterative.Rule.StatusNeither', {
        first: 'Glowing',
        second: 'Chilled',
      })
    );
  });

  it('judges a first step’s pre-start circumstance rule against the circumstance it starts in', () => {
    const lib = library();
    lib.circumstances = {
      enabled: true,
      startId: 'normal',
      roll: '1d100',
      list: [
        {
          id: 'normal',
          label: 'Normal',
          tint: null,
          range: { min: 1, max: 60 },
          next: null,
          checkBonus: 0,
        },
        {
          id: 'poor',
          label: 'Poor',
          tint: null,
          range: { min: 61, max: null },
          next: null,
          checkBonus: 0,
        },
      ],
    };
    const inNormal = { source: 'circumstance', op: 'in', circumstanceIds: ['normal'] };
    const draft = oneStep((json) => {
      json.iterative.step.success = [...json.iterative.step.success, inNormal];
    });
    const { dryRun, goalModel } = preview(draft, { sys: system(lib) });
    assert.equal(listRuleFact(goalModel(dryRun)).holds, true, 'the start circumstance holds');
  });
});
