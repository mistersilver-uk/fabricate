/**
 * The Preview results model's slice: the latest press, the attempts, the end of a step and the
 * Produced rows, read over `previewReads` from dry runs over the forge library.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  nextDryRunStep,
  setDryRunCircumstance,
  startDryRunStep,
  takeDryRunAction,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { atLeast } from './helpers/iterativeAttemptFixtures.js';
import {
  HIT,
  library,
  COMPONENTS,
  system,
  twoSteps,
  oneStep,
  preview as worldPreview,
  press,
  pressUntil,
  addEdge,
  materialPreview,
  REWARDS,
  circumstanceLibrary,
  circumstanceRun,
} from './helpers/iterativePreviewWorld.js';
import { KINDLED, KINDLED_ROW, kindledOwned } from './helpers/kindledAdjustments.js';
import { createKeyedI18n, localized } from './helpers/localizedCopy.js';

installFoundryUtilsEnv();

const KEYED = createKeyedI18n();
const keyed = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const preview = (draft, options = {}) => worldPreview(draft, { ...options, localize: keyed });

const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const heatRule = (value) =>
  localized('FABRICATE.App.Journal.Iterative.Rule.Counter', { counter: 'Heat', op: '≥', value });
const item = (name, amount = '1') => localized(`${PREVIEW}.ItemComponent`, { amount, name });
const success = (ender, outcome, value = 4) =>
  localized(`${PREVIEW}.EndSuccess`, {
    rules: heatRule(value),
    ender: localized(`${PREVIEW}.${ender}`),
    outcome,
  });
const NO_CHECK = localized('FABRICATE.App.Journal.Iterative.Card.NoCheck');
const SESSION_NO_CHECK = success('EnderSession', NO_CHECK);
const UNITS = [
  ['years', 'Year'],
  ['months', 'Month'],
  ['days', 'Day'],
  ['hours', 'Hour'],
  ['minutes', 'Minute'],
];
/** The rest sentence for `[unit, count]` pairs, as the model words each unit once or many. */
const restSentence = (pairs, label) =>
  localized(`${PREVIEW}.RestThen`, {
    duration: pairs
      .map(([unit, count]) =>
        count === 1
          ? localized(`${PREVIEW}.Rest${unit}One`)
          : localized(`${PREVIEW}.Rest${unit}Many`, { count })
      )
      .join(' '),
    label,
  });
const RESTING = localized(`${PREVIEW}.RestResting`);

describe('Used up, and what a card uses', () => {
  it('names what the latest press used up in its ledger, as the session rows do', () => {
    const { dryRun, resultsModel } = materialPreview();
    const read = resultsModel(press(startDryRunStep(dryRun), 'idle'));
    const chips = [
      { materialId: 'bed', label: 'Charcoal ×1' },
      { materialId: 'purse', label: '5 gp' },
    ];
    assert.deepEqual(read.last.ledger.used, chips);
    assert.deepEqual(read.attempts.rows[0].used, chips);
  });
});

describe('the end', () => {
  it('reads a session success on a non-final step, and Next', () => {
    const { dryRun, resultsModel } = preview(twoSteps());
    const end = resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    assert.deepEqual(end, {
      kind: 'success',
      title: localized(`${PREVIEW}.StepSucceeded`, { index: 1 }),
      detail: SESSION_NO_CHECK,
      produce: localized(`${PREVIEW}.ProducesSet`, { set: 'Plain' }),
      items: [
        {
          id: 's0-plain-0',
          kind: 'component',
          name: 'Blade',
          img: null,
          glyph: '',
          text: item('Blade'),
          amount: '1',
          quantity: null,
        },
      ],
      next: { label: localized(`${PREVIEW}.StartStep`, { index: 2 }) },
      finish: '',
      macros: [],
    });
  });

  it('carries the ended group’s result-macro lines when Property macros is on, and none when off', () => {
    const link = (json) => {
      json.steps[0].resultGroups[1].results[0].propertyMacroUuid = 'Macro.quality';
    };
    const ended = (features) => {
      const sys = { ...system(), features };
      const { dryRun, resultsModel } = preview(twoSteps(link), { sys });
      return resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    };
    const [line, ...rest] = ended({ propertyMacros: true }).macros;
    assert.equal(rest.length, 0);
    assert.deepEqual([line.uuid, line.items], ['Macro.quality', ['Blade']]);
    assert.equal(
      line.counters,
      localized('FABRICATE.App.Journal.Iterative.List.Comma', {
        first: localized(`${PREVIEW}.MacroCounter`, { counter: 'Heat', value: 4 }),
        next: localized(`${PREVIEW}.MacroCounter`, { counter: 'Fuel', value: 2 }),
      })
    );
    assert.deepEqual(ended({ propertyMacros: false }).macros, []);
  });

  it('reads an action that ended it with its check, and a final success', () => {
    const { dryRun, resultsModel } = preview(oneStep());
    const end = resultsModel(
      press(startDryRunStep(dryRun), 'stoke', 'stoke', 'stoke', 'hammer')
    ).end;
    assert.equal(end.title, localized(`${PREVIEW}.CraftingSucceeded`));
    assert.equal(end.detail, success('EnderSession', 'Hit'));
    assert.deepEqual([end.next, end.finish], [null, localized(`${PREVIEW}.FinishComplete`)]);
    const free = resultsModel(press(startDryRunStep(dryRun), 'blast', 'blast')).end;
    assert.equal(free.detail, success('EnderAction', NO_CHECK));
  });

  it('reads a non-final success with no group as the next step', () => {
    const { dryRun, resultsModel } = preview(twoSteps((json) => (json.steps[0].resultGroups = [])));
    const end = resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    assert.deepEqual(
      [end.produce, end.items],
      [localized(`${PREVIEW}.ProducesNothingNext`, { index: 2 }), []]
    );
  });
});

describe('the end of a step that rests', () => {
  const resting = (rest) => (json) => (json.steps[0].iterative.rest = rest);
  const endOf = (draft) => {
    const { dryRun, resultsModel } = preview(draft);
    return resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
  };

  it('states the rest after the success, its name as authored, and the dry run never waits', () => {
    const end = endOf(twoSteps(resting({ time: { days: 1, hours: 18 }, label: 'Tempering' })));
    const sentence = restSentence(
      [
        ['Day', 1],
        ['Hour', 18],
      ],
      'Tempering'
    );
    assert.equal(end.rest, sentence);
    assert.equal(end.detail, `${SESSION_NO_CHECK} ${sentence}`);
    assert.deepEqual(
      [end.kind, end.next.label],
      ['success', localized(`${PREVIEW}.StartStep`, { index: 2 })]
    );
  });

  it('reads every unit, singular at one, and an unnamed rest as Resting', () => {
    const time = { years: 2, months: 1, days: 3, hours: 1, minutes: 30 };
    assert.equal(
      endOf(twoSteps(resting({ time, label: '' }))).rest,
      restSentence(
        [
          ['Year', 2],
          ['Month', 1],
          ['Day', 3],
          ['Hour', 1],
          ['Minute', 30],
        ],
        RESTING
      )
    );
    assert.equal(
      endOf(twoSteps(resting({ time: { minutes: 1, years: 1 }, label: 'Cold Soak' }))).rest,
      restSentence(
        [
          ['Year', 1],
          ['Minute', 1],
        ],
        'Cold Soak'
      )
    );
  });

  it('states no rest after a failure, a zero rest or none, leaving the end as it was', () => {
    const failing = twoSteps((json) => {
      json.steps[0].iterative.success = [atLeast('heat', 99)];
      json.steps[0].iterative.rest = { time: { days: 1 }, label: 'Tempering' };
    });
    const failed = endOf(failing);
    assert.equal(failed.kind, 'failure');
    assert.equal(Object.hasOwn(failed, 'rest'), false);
    const zero = endOf(twoSteps(resting({ time: { days: 0 }, label: 'Tempering' })));
    assert.deepEqual(zero, endOf(twoSteps()));
    assert.equal(Object.hasOwn(zero, 'rest'), false);
  });
});

describe('the rest on a later step, and the words of each unit', () => {
  /** The end of the step at `index`, walking step 1 to a success first; step 2 needs one stoke. */
  const endAt = (draft, index) => {
    const { dryRun, resultsModel } = preview(draft);
    let dry = pressUntil(startDryRunStep(dryRun), 'stoke');
    if (index === 1) dry = pressUntil(startDryRunStep(nextDryRunStep(dry)), 'stoke');
    return resultsModel(dry).end;
  };
  const stepTwoEasy = (json) => (json.steps[1].iterative.success = [atLeast('heat', 1)]);

  it('reads the rest of the step that ended, not step 1’s', () => {
    const second = twoSteps((json) => {
      stepTwoEasy(json);
      json.steps[1].iterative.rest = { time: { hours: 2 }, label: 'Cooling' };
    });
    assert.equal(Object.hasOwn(endAt(second, 0), 'rest'), false, 'step 1 has no rest');
    const end = endAt(second, 1);
    assert.equal(end.kind, 'success');
    assert.equal(end.rest, restSentence([['Hour', 2]], 'Cooling'));
    assert.equal(end.finish, localized(`${PREVIEW}.FinishComplete`));

    const first = twoSteps((json) => {
      stepTwoEasy(json);
      json.steps[0].iterative.rest = { time: { days: 1 }, label: 'Tempering' };
    });
    assert.equal(endAt(first, 0).rest.includes('Tempering'), true);
    const late = endAt(first, 1);
    assert.equal(late.kind, 'success');
    assert.equal(Object.hasOwn(late, 'rest'), false, 'step 2 does not inherit step 1’s rest');
    assert.equal(late.detail, success('EnderSession', NO_CHECK, 1));
  });

  it('reads a blank or whitespace-only name as Resting, and trims a padded one', () => {
    const rests = (label) =>
      endAt(
        twoSteps((json) => (json.steps[0].iterative.rest = { time: { hours: 1 }, label })),
        0
      ).rest;
    assert.equal(rests(' '.repeat(3)), restSentence([['Hour', 1]], RESTING));
    assert.equal(rests('  Tempering '), restSentence([['Hour', 1]], 'Tempering'));
    assert.equal(
      endAt(
        twoSteps((json) => (json.steps[0].iterative.rest = { time: { hours: 1 } })),
        0
      ).rest,
      restSentence([['Hour', 1]], RESTING),
      'a rest with no label key at all'
    );
  });

  it('keeps the case the GM typed in the sentence and the detail', () => {
    const end = endAt(
      twoSteps(
        (json) => (json.steps[0].iterative.rest = { time: { minutes: 5 }, label: 'COLD soak' })
      ),
      0
    );
    assert.equal(end.rest, restSentence([['Minute', 5]], 'COLD soak'));
    assert.ok(end.detail.endsWith(end.rest));
  });

  it('words each unit singular at one and plural from two, with no zero unit', () => {
    const cases = UNITS.flatMap(([field, unit]) =>
      [1, 2].map((count) => [{ [field]: count }, [[unit, count]]])
    );
    cases.push(
      [{ minutes: 5, hours: 5, days: 5, months: 5, years: 5 }, UNITS.map(([, unit]) => [unit, 5])],
      [
        { minutes: 1, days: 0, hours: 1 },
        [
          ['Hour', 1],
          ['Minute', 1],
        ],
      ]
    );
    for (const [time, pairs] of cases) {
      const end = endAt(
        twoSteps((json) => (json.steps[0].iterative.rest = { time, label: 'X' })),
        0
      );
      assert.equal(end.rest, restSentence(pairs, 'X'));
    }
  });

  it('draws the rest of a final success beside the finish line', () => {
    const { dryRun, resultsModel } = preview(
      oneStep((json) => (json.iterative.step.rest = { time: { days: 3 }, label: 'Curing' }))
    );
    const end = resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    assert.equal(end.rest, restSentence([['Day', 3]], 'Curing'));
    assert.equal(end.finish, localized(`${PREVIEW}.FinishComplete`));
    assert.equal(end.next, null);
  });
});

describe('Produced', () => {
  it('lists each selected group as authored, once, by step', () => {
    const { dryRun, resultsModel } = preview(oneStep(() => {}, { rewards: REWARDS }));
    assert.deepEqual(resultsModel(dryRun).produced, {
      title: localized(`${PREVIEW}.Produced`),
      items: [],
      empty: localized(`${PREVIEW}.ProducedEmpty`),
    });
    const produced = resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).produced;
    assert.deepEqual(
      produced.items.map(({ kind, text, amount, members }) => [
        kind,
        text,
        amount,
        members?.map((member) => member.text),
      ]),
      [
        ['component', item('Blade'), '1', undefined],
        ['currency', 'Gold', '10 Gold', undefined],
        [
          'knowledge',
          'Forge Lore',
          localized('FABRICATE.App.Crafting.Io.RecipeKnowledge'),
          undefined,
        ],
        ['component', item('Nail', '1d4'), '1d4', undefined],
        [
          'group',
          localized(`${PREVIEW}.GroupCrafterAnyOne`, { count: undefined }),
          'Blade · Axe',
          [item('Blade'), item('Axe')],
        ],
        [
          'group',
          localized('FABRICATE.App.Crafting.Io.GroupRolledUpTo', { count: 2 }),
          'Nail',
          [item('Nail', '3')],
        ],
      ]
    );
    assert.equal(produced.items[0].sub, '');
  });

  it('lists a failure group, and names each step on a multi-step recipe', () => {
    const { dryRun, resultsModel } = preview(
      twoSteps((json) => (json.steps[1].iterative.success = [atLeast('heat', 99)]))
    );
    const second = nextDryRunStep(pressUntil(press(startDryRunStep(dryRun), 'blast'), 'stoke'));
    const failed = resultsModel(pressUntil(startDryRunStep(second), 'stoke')).produced;
    assert.equal(failed.title, localized(`${PREVIEW}.ProducedSoFar`));
    assert.deepEqual(
      failed.items.map(({ text, sub }) => [text, sub]),
      [
        [item('Blade'), localized(`${PREVIEW}.ProducedStep`, { index: 1 })],
        [item('Slag'), localized(`${PREVIEW}.ProducedStep`, { index: 2 })],
      ]
    );
  });
});

describe('the circumstance picker, the ledger’s bonus and the log', () => {
  it('states a rolled check’s bonus in the ledger, summed under sum/over', () => {
    const { dryRun, resultsModel } = circumstanceRun(system(circumstanceLibrary()));
    const good = setDryRunCircumstance(dryRun, 'good');
    const rolled = { ...HIT, value: 14, circumstanceBonus: 2 };
    const read = resultsModel(
      takeDryRunAction(good, 'hammer', rolled, { checkResult: { mode: 'chosen' } })
    );
    const { check, circumstance } = read.last.ledger;
    assert.equal(check.ledgerBonus, 2);
    assert.equal(check.ledgerText, 'Hit · 12 + 2 Good = 14');
    assert.equal(check.text, 'Hit · 14', 'the attempt table keeps the plain reading');
    assert.deepEqual(circumstance, { id: 'good', label: 'Good' });
  });

  it('names each session’s circumstance in the log, and its next one', () => {
    const { dryRun, resultsModel } = circumstanceRun(system(circumstanceLibrary()));
    const read = resultsModel(press(setDryRunCircumstance(dryRun, 'poor'), 'stoke', 'stoke'));
    assert.deepEqual(
      read.attempts.rows.map((row) => [row.circumstance.label, row.nextCircumstance.label]),
      [
        ['Normal', 'Normal'],
        ['Poor', 'Normal'],
      ]
    );
  });
});

/** A running dry run whose workpiece is Kindled, the status that owns these Modifiers. */
const kindledNow = (dryRun) => ({
  ...dryRun,
  state: { ...dryRun.state, statuses: [KINDLED_ROW] },
});

describe('contributions and Modifiers in the Preview', () => {
  const ORE = [{ id: 'ore', name: 'Iron ore' }];
  const withOre = (lib = library()) => {
    lib.componentRules = [
      {
        componentId: 'ore',
        rules: [{ id: 'oreEdge', counterId: 'edge', op: 'add', amount: '2', per: 'unit' }],
      },
    ];
    return { ...system(lib), components: [...COMPONENTS, ...ORE] };
  };

  it('names no counter a component moved: a dry start applies no contribution', () => {
    const draft = oneStep((json) => {
      addEdge('5')(json);
      json.ingredientSets[0].ingredientGroups[0].options[0].quantity = 3;
    });
    const { dryRun, resultsModel } = preview(draft, { sys: withOre() });
    const running = startDryRunStep(dryRun);
    assert.equal(resultsModel(running).last.started, undefined);
    assert.equal(running.state.counters.find((row) => row.counterId === 'edge').value, 5);
  });

  it('applies a Modifier at attempt time, recording it on the entry', () => {
    const lib = library();
    lib.statuses = [KINDLED];
    lib.actionAdjustments = [
      kindledOwned({
        id: 'thrift',
        name: 'Thrift',
        op: 'subtract',
        target: 'cost',
        counterId: 'fuel',
        from: { kind: 'action', actionId: 'heave' },
        amount: '2',
      }),
    ];
    const { dryRun, resultsModel } = preview(oneStep(), { sys: system(lib) });
    const heaved = press(kindledNow(startDryRunStep(dryRun)), 'heave');
    assert.deepEqual(
      heaved.last.entry.paid.map(({ counterId, delta }) => [counterId, delta]),
      [['fuel', -3]]
    );
    assert.deepEqual(heaved.last.entry.adjustments, [
      { kind: 'cost', entryId: 'lift', adjustmentIds: ['thrift'] },
    ]);
    assert.equal(
      resultsModel(heaved).last.ledger.paid[0].label,
      localized('FABRICATE.App.Journal.Iterative.Chip.Subtract', { counter: 'Fuel', amount: 3 })
    );
  });
});

describe('a category Modifier in the Preview', () => {
  it('halves a cost for an action filed under the category in another case', () => {
    const lib = library();
    lib.actions.find((entry) => entry.id === 'heave').categories = ['smithing'];
    lib.statuses = [KINDLED];
    lib.actionAdjustments = [
      kindledOwned({
        id: 'half',
        name: 'Half',
        op: 'multiply',
        target: 'cost',
        counterId: 'fuel',
        from: { kind: 'category', category: 'Smithing' },
        amount: '0.5',
      }),
    ];
    const { dryRun } = preview(oneStep(), { sys: system(lib) });
    const heaved = press(kindledNow(startDryRunStep(dryRun)), 'heave');
    assert.deepEqual(
      heaved.last.entry.paid.map(({ counterId, delta }) => [counterId, delta]),
      [['fuel', -2.5]]
    );
    assert.deepEqual(heaved.last.entry.adjustments, [
      { kind: 'cost', entryId: 'lift', adjustmentIds: ['half'] },
    ]);
  });
});
