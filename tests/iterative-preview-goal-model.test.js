/**
 * The Preview goal model's slice (issue 3013, D-4): the title, status, step chips, goal facts, route strip, used-up strip, counter rows and active statuses, read over `previewReads` from dry runs over the forge library.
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
  press,
  pressUntil,
  addEdge,
  materialPreview,
  REWARDS,
} from './helpers/iterativePreviewWorld.js';

installFoundryUtilsEnv();

describe('title, status and step chips', () => {
  it('reads each phase of a multi-step recipe', () => {
    const { dryRun, goalModel } = preview(twoSteps());
    const ready = goalModel(dryRun);
    assert.equal(ready.title, 'Step 1 of 2: Forge 1');
    assert.deepEqual(ready.status, { label: 'Not started', tone: 'accent' });
    assert.deepEqual(ready.steps, [
      { index: 0, label: '1. Forge 1', tone: 'neutral', current: true },
      { index: 1, label: '2. Forge 2', tone: 'neutral', current: false },
    ]);
    const running = startDryRunStep(dryRun);
    assert.deepEqual(goalModel(running).status, { label: 'Session 1', tone: 'info' });
    assert.equal(goalModel(running).steps[0].tone, 'info');
    assert.deepEqual(goalModel(press(running, 'stoke')).status, {
      label: 'Session 2',
      tone: 'info',
    });
    const ended = pressUntil(running, 'stoke');
    assert.deepEqual(goalModel(ended).status, { label: 'Succeeded', tone: 'positive' });
    assert.deepEqual(
      goalModel(ended).steps.map(({ tone }) => tone),
      ['positive', 'neutral']
    );
    const second = goalModel(nextDryRunStep(ended));
    assert.equal(second.title, 'Step 2 of 2: Forge 2');
    assert.deepEqual(
      second.steps.map(({ tone, current }) => [tone, current]),
      [
        ['positive', false],
        ['neutral', true],
      ]
    );
  });

  it('reads a failure, and a single step by the recipe name with no chips', () => {
    const { dryRun, goalModel } = preview(
      oneStep((json) => (json.iterative.step.success = [atLeast('heat', 99)]))
    );
    const ready = goalModel(dryRun);
    assert.equal(ready.title, 'Forged Blade');
    assert.deepEqual(ready.steps, []);
    const failed = goalModel(pressUntil(startDryRunStep(dryRun), 'stoke'));
    assert.deepEqual(failed.status, { label: 'Failed', tone: 'danger' });
  });

  it('reads a multi-step recipe’s step description, and none on a single step', () => {
    const multi = preview(twoSteps((json) => (json.steps[0].description = 'Heat the bar.')));
    assert.equal(multi.goalModel(multi.dryRun).description, 'Heat the bar.');
    const single = preview(oneStep());
    assert.equal(single.goalModel(single.dryRun).description, '');
  });
});

describe('the goal', () => {
  const NOT_YET = { holds: false, icon: 'fa-regular fa-circle', tone: '', state: 'not yet' };
  const ruleOf = (counter, now, rule, held = NOT_YET) => ({ counter, now, rule, ...held });

  it('states each rule as its counter, its value now and its threshold, and whether it holds', () => {
    const draft = twoSteps((json) => {
      json.steps[0].iterative.success = [atLeast('heat', 4), atLeast('fuel', 1)];
      json.steps[0].iterative.failure = [FUEL_OUT, atLeast('heat', 50)];
    });
    const { dryRun, goalModel } = preview(draft);
    const holding = {
      holds: true,
      icon: 'fas fa-circle-check',
      tone: 'positive',
      state: 'holds now',
    };
    assert.deepEqual(goalModel(dryRun).goal, {
      ariaLabel: 'Goal',
      nowWord: 'now',
      ends: [
        {
          kind: 'success',
          label: 'Succeeds when',
          join: 'and',
          none: 'No success rule, so it can’t succeed.',
          rules: [ruleOf('Heat', '0', 'needs ≥ 4'), ruleOf('Fuel', '6', 'needs ≥ 1', holding)],
        },
        {
          kind: 'failure',
          label: 'Fails when',
          join: 'or',
          none: 'No failure rule.',
          rules: [ruleOf('Fuel', '6', 'ends at ≤ 0'), ruleOf('Heat', '0', 'ends at ≥ 50')],
        },
      ],
    });
    const out = pressUntil(startDryRunStep(dryRun), 'heave');
    const heaved = goalModel(press(startDryRunStep(dryRun), 'heave')).goal.ends[1].rules[0];
    assert.deepEqual(heaved, ruleOf('Fuel', '1', 'ends at ≤ 0'));
    assert.equal(out.phase, 'running', 'heave cannot drain the last fuel');
  });

  it('marks a holding failure rule, and reads a non-counter rule in its own words', () => {
    const holding = preview(
      oneStep((json) => (json.iterative.step.failure = [atLeast('heat', 0)]))
    );
    assert.deepEqual(holding.goalModel(holding.dryRun).goal.ends[1].rules, [
      ruleOf('Heat', '0', 'ends at ≥ 0', {
        holds: true,
        icon: 'fas fa-circle-xmark',
        tone: 'danger',
        state: 'holds now',
      }),
    ]);
    const sessions = preview(
      oneStep(
        (json) => (json.iterative.step.failure = [{ source: 'sessionCount', op: '>=', value: 3 }])
      )
    );
    assert.deepEqual(sessions.goalModel(sessions.dryRun).goal.ends[1].rules, [
      { text: '3 or more sessions', ...NOT_YET },
    ]);
  });

  it('reads a missing kind, and an unresolved start as a dash that does not hold', () => {
    const draft = oneStep((json) => {
      json.iterative.counters.push({ counterId: 'edge', startFormula: '5 + 1d6', visible: true });
      json.iterative.step.success = [atLeast('edge', 0)];
      json.iterative.step.failure = [];
    });
    const { dryRun, goalModel } = preview(draft);
    const [success, failure] = goalModel(dryRun).goal.ends;
    assert.deepEqual(success.rules, [ruleOf('Edge', '—', 'needs ≥ 0')]);
    assert.deepEqual(
      [failure.label, failure.rules, failure.none],
      ['Fails when', [], 'No failure rule.']
    );
    const tongs = preview(oneStep((json) => (json.iterative.step.success = [])));
    const [none] = tongs.goalModel(tongs.dryRun).goal.ends;
    assert.deepEqual([none.rules, none.none], [[], 'No success rule, so it can’t succeed.']);
  });
});

describe('the counters', () => {
  it('reads a plain start, its bounds, its target and who sees it', () => {
    const draft = oneStep((json) => {
      json.iterative.counters[0].target = 8;
      json.iterative.counters[1].visible = false;
    });
    const { dryRun, goalModel } = preview(draft);
    assert.deepEqual(goalModel(dryRun).counters, {
      rows: [
        {
          counterId: 'heat',
          label: 'Heat',
          value: '0',
          resolved: true,
          bounds: 'no min to no max',
          target: '8',
          players: 'Shown',
        },
        {
          counterId: 'fuel',
          label: 'Fuel',
          value: '6',
          resolved: true,
          bounds: '0 to 10',
          target: '—',
          players: 'Hidden',
        },
      ],
      empty: 'This recipe tracks no counters.',
    });
  });

  it('reads the bounds of the first Counter Instance when an id repeats', () => {
    const { dryRun, goalModel } = preview(oneStep());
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
    assert.deepEqual(
      heat.map(({ bounds }) => bounds),
      ['5 to 6', '5 to 6']
    );
  });

  it('reads a formula start as unresolved, beside the plain starts it does not block', () => {
    const draft = twoSteps(addEdge('5 + 1d6'));
    const { dryRun, goalModel } = preview(draft);
    const ready = goalModel(dryRun);
    assert.deepEqual(
      ready.counters.rows.map(({ value }) => value),
      ['0', '6', 'Rolls when the step starts']
    );
    assert.equal(ready.counters.empty, 'This step tracks no counters.');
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
    const { dryRun, goalModel } = preview(oneStep(), { sys: system(lib) });
    assert.deepEqual(
      goalModel(dryRun).counters.rows.map(({ value, resolved }) => [value, resolved]),
      [
        ['Rolls when the step starts', false],
        ['Rolls when the step starts', false],
      ]
    );
  });
});

describe('Used up, and what a card uses', () => {
  const NONE =
    'Nothing yet. Materials an action uses are counted here; nothing leaves anyone’s inventory.';
  const strip = (value) => ({
    ariaLabel: 'Used up',
    none: value === NONE,
    facts: [{ icon: 'fas fa-cubes', label: 'Used up', value }],
  });

  it('says nothing is used up on the ready face and before the first press', () => {
    const { dryRun, goalModel } = materialPreview();
    assert.deepEqual(goalModel(dryRun).used, strip(NONE));
    assert.deepEqual(goalModel(startDryRunStep(dryRun)).used, strip(NONE));
  });

  it('totals each component and currency unit in first-touch order, across materials', () => {
    const { dryRun, goalModel } = materialPreview();
    const dry = press(startDryRunStep(dryRun), 'stoke', 'idle', 'stoke', 'idle', 'hammer');
    assert.deepEqual(goalModel(dry).used, strip('Coal ×2, Charcoal ×4, 10 gp'));
  });

  it('counts what the log has folded away before what it holds', () => {
    const { dryRun, goalModel } = materialPreview();
    const running = press(startDryRunStep(dryRun), 'stoke');
    const charcoal = { type: 'component', componentId: 'charcoal' };
    const used = [{ materialId: 'bed', optionId: 'charcoal', match: charcoal, total: 4 }];
    const folded = { attempts: 4, sessions: 4, paid: [], changed: [], used };
    const dry = { ...running, state: { ...running.state, compacted: folded } };
    assert.deepEqual(goalModel(dry).used, strip('Charcoal ×5, Coal ×1'));
    const long = press(startDryRunStep(dryRun), ...Array.from({ length: 27 }, () => 'idle'));
    assert.ok(long.state.compacted?.used.length > 0, 'the log folded its oldest attempts');
    assert.deepEqual(goalModel(long).used, strip('Charcoal ×27, 135 gp'));
  });

  it('totals each currency unit apart, folded and logged together', () => {
    const { dryRun, goalModel } = materialPreview();
    const running = press(startDryRunStep(dryRun), 'idle');
    const used = [
      { materialId: 'purse', optionId: 'coin', match: { type: 'currency', unit: 'gp' }, total: 20 },
      {
        materialId: 'purse',
        optionId: 'silver',
        match: { type: 'currency', unit: 'sp' },
        total: 3,
      },
    ];
    const folded = { attempts: 4, sessions: 4, paid: [], changed: [], used };
    const dry = { ...running, state: { ...running.state, compacted: folded } };
    assert.deepEqual(goalModel(dry).used, strip('25 gp, 3 sp, Charcoal ×1'));
  });

  it('keeps the ended step’s totals, and the next step starts at nothing', () => {
    const { dryRun, goalModel } = materialPreview(twoSteps());
    const ended = pressUntil(startDryRunStep(dryRun), 'stoke');
    assert.equal(ended.phase, 'ended');
    const count = ended.state.log.length;
    assert.deepEqual(goalModel(ended).used, strip(`Coal ×${count}, Charcoal ×${count}`));
    const next = nextDryRunStep(ended);
    assert.deepEqual(goalModel(next).used, strip(NONE));
    assert.deepEqual(goalModel(press(startDryRunStep(next), 'hammer')).used, strip(NONE));
  });
});

describe('the route strip', () => {
  const marks = ({ rows }) =>
    rows.filter((row) => row.reached).map((row) => [row.id, row.fail, row.reachedName]);

  it('reads C7 tiers labelled Produces, with Now on the tier the state selects', () => {
    const { dryRun, goalModel } = preview(twoSteps());
    const produces = goalModel(dryRun).produces;
    assert.equal(produces.label, 'Produces');
    assert.deepEqual(
      produces.rows.map(({ id, name, yields }) => [
        id,
        name,
        yields.map((item) => [item.name, item.quantity]),
      ]),
      [
        ['s0-fine', 'Fine', [['Blade', '×2']]],
        ['s0-plain', 'Plain', [['Blade', '×1']]],
        ['iterative-next-step', 'Step 2 starts', []],
      ],
      'a set that produces nothing is no tier'
    );
    assert.deepEqual(marks(produces), [['s0-plain', false, 'Now (success)']]);
    const ended = goalModel(pressUntil(startDryRunStep(dryRun), 'stoke')).produces;
    assert.deepEqual(marks(ended), [], 'an ended step marks nothing');
  });

  it('marks the failure set too, and never a failure that produces nothing', () => {
    const { dryRun, goalModel } = preview(oneStep());
    assert.deepEqual(marks(goalModel(dryRun).produces), [
      ['s0-plain', false, 'Now (success)'],
      ['s0-slag', true, 'Now (failure)'],
    ]);
    const running = goalModel(startDryRunStep(dryRun)).produces;
    assert.equal(marks(running).length, 2, 'both marks while running');
    const ended = goalModel(pressUntil(startDryRunStep(dryRun), 'stoke'));
    assert.equal(ended.phase, 'ended');
    assert.deepEqual(marks(ended.produces), [], 'nor a failure mark once ended');
    const none = preview(oneStep((json) => json.resultGroups.splice(2, 1)));
    assert.deepEqual(marks(none.goalModel(none.dryRun).produces), [
      ['s0-plain', false, 'Now (success)'],
    ]);
  });

  it('marks a set that is both the success and the failure set on each of its rows', () => {
    const { dryRun, goalModel } = preview(
      oneStep((json) => {
        json.resultGroups[1].producedWhen.push({ end: 'failure', rules: [] });
        json.resultGroups.splice(2, 1);
      })
    );
    const { rows } = goalModel(dryRun).produces;
    assert.deepEqual(marks({ rows }), [
      ['s0-plain', false, 'Now (success)'],
      ['s0-plain', true, 'Now (failure)'],
    ]);
    assert.match(rows[1].props.title, /now\.$/, 'the success row says it is Now');
    assert.doesNotMatch(rows[2].props.title, /now/i, 'the failure row does not borrow it');
  });

  it('never marks the next step’s start as Now', () => {
    const { dryRun, goalModel } = preview(twoSteps((json) => (json.steps[0].resultGroups = [])));
    const produces = goalModel(dryRun).produces;
    assert.deepEqual(
      produces.rows.map(({ id }) => id),
      ['iterative-next-step']
    );
    assert.deepEqual(marks(produces), []);
    assert.doesNotMatch(produces.rows[0].props.title, /now/i, 'nor its title');
  });

  it('reads a reward by its amount and a choice group by its members', () => {
    const { dryRun, goalModel } = preview(oneStep(() => {}, { rewards: REWARDS }));
    const ys = goalModel(dryRun).produces.rows.flatMap((row) => row.yields);
    assert.equal(ys.find((item) => item.name === 'Gold').quantity, '10 Gold');
    const group = ys.find((item) => item.name === 'The crafter chooses one of…');
    assert.deepEqual([group.detail, group.quantity], ['1× Blade · 1× Axe', null], 'members once');
  });

  it('draws no tier when nothing is set to be produced', () => {
    const { dryRun, goalModel } = preview(oneStep((json) => (json.resultGroups = [])));
    const produces = goalModel(dryRun).produces;
    assert.deepEqual([produces.rows, produces.empty], [[], 'Nothing is set to be produced.']);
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
    const { dryRun, goalModel } = preview(draft, { sys: system(lib) });
    const fact = listRuleFact(goalModel(startDryRunStep(dryRun)));
    assert.equal(fact.holds, true);
    assert.match(fact.text, /Neither Glowing nor Chilled is active/);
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
