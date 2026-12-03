/**
 * The Preview results model's slice (issue 3013, D-4): the latest press, the sessions, the end of a step and the Produced rows, read over `previewReads` from dry runs over the forge library.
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
  preview,
  press,
  pressUntil,
  addEdge,
  materialPreview,
  REWARDS,
  circumstanceLibrary,
  circumstanceRun,
} from './helpers/iterativePreviewWorld.js';

installFoundryUtilsEnv();

describe('Used up, and what a card uses (issue 3070)', () => {
  it('names what the latest press used up in its ledger, as the session rows do', () => {
    const { dryRun, resultsModel } = materialPreview();
    const read = resultsModel(press(startDryRunStep(dryRun), 'idle'));
    const chips = [
      { materialId: 'bed', label: 'Charcoal ×1' },
      { materialId: 'purse', label: '5 gp' },
    ];
    assert.deepEqual(read.last.ledger.used, chips);
    assert.deepEqual(read.sessions.rows[0].used, chips);
  });
});

describe('the end', () => {
  it('reads a session success on a non-final step, and Next', () => {
    const { dryRun, resultsModel } = preview(twoSteps());
    const end = resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    assert.deepEqual(end, {
      kind: 'success',
      title: 'Step 1 succeeded',
      detail: 'Success rule met: Heat ≥ 4. The session that ended it: No check.',
      produce: 'Produces Plain:',
      items: [
        {
          id: 's0-plain-0',
          kind: 'component',
          name: 'Blade',
          img: null,
          glyph: '',
          text: '1× Blade',
          amount: '1',
          quantity: null,
        },
      ],
      next: { label: 'Start step 2' },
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
    assert.match(line.counters, /^Heat \d+, Fuel \d+/);
    assert.deepEqual(ended({ propertyMacros: false }).macros, []);
  });

  it('reads an action that ended it with its check, and a final success', () => {
    const { dryRun, resultsModel } = preview(oneStep());
    const end = resultsModel(
      press(startDryRunStep(dryRun), 'stoke', 'stoke', 'stoke', 'hammer')
    ).end;
    assert.equal(end.title, 'Crafting succeeded');
    assert.equal(end.detail, 'Success rule met: Heat ≥ 4. The session that ended it: Hit.');
    assert.deepEqual([end.next, end.finish], [null, 'The recipe is complete.']);
    const free = resultsModel(press(startDryRunStep(dryRun), 'blast', 'blast')).end;
    assert.equal(free.detail, 'Success rule met: Heat ≥ 4. The action that ended it: No check.');
  });

  it('reads a non-final success with no group as the next step', () => {
    const { dryRun, resultsModel } = preview(twoSteps((json) => (json.steps[0].resultGroups = [])));
    const end = resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    assert.deepEqual([end.produce, end.items], ['Nothing is produced. Step 2 is next.', []]);
  });
});

describe('the end of a step that rests (issue 3081)', () => {
  const resting = (rest) => (json) => (json.steps[0].iterative.rest = rest);
  const endOf = (draft) => {
    const { dryRun, resultsModel } = preview(draft);
    return resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
  };

  it('states the rest after the success, its name as authored, and the dry run never waits', () => {
    const end = endOf(twoSteps(resting({ time: { days: 1, hours: 18 }, label: 'Tempering' })));
    const sentence = 'Then it rests 1 day 18 hours (Tempering) before the result is ready.';
    assert.equal(end.rest, sentence);
    assert.equal(
      end.detail,
      `Success rule met: Heat ≥ 4. The session that ended it: No check. ${sentence}`
    );
    assert.deepEqual([end.kind, end.next], ['success', { label: 'Start step 2' }]);
  });

  it('reads every unit, singular at one, and an unnamed rest as Resting', () => {
    const time = { years: 2, months: 1, days: 3, hours: 1, minutes: 30 };
    assert.equal(
      endOf(twoSteps(resting({ time, label: '' }))).rest,
      'Then it rests 2 years 1 month 3 days 1 hour 30 minutes (Resting) before the result is ready.'
    );
    assert.equal(
      endOf(twoSteps(resting({ time: { minutes: 1, years: 1 }, label: 'Cold Soak' }))).rest,
      'Then it rests 1 year 1 minute (Cold Soak) before the result is ready.'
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

describe('the rest on a later step, and the words of each unit (QE gap, issue 3081)', () => {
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
    assert.equal(end.rest, 'Then it rests 2 hours (Cooling) before the result is ready.');
    assert.equal(end.finish, 'The recipe is complete.');

    const first = twoSteps((json) => {
      stepTwoEasy(json);
      json.steps[0].iterative.rest = { time: { days: 1 }, label: 'Tempering' };
    });
    assert.equal(endAt(first, 0).rest.includes('Tempering'), true);
    const late = endAt(first, 1);
    assert.equal(late.kind, 'success');
    assert.equal(Object.hasOwn(late, 'rest'), false, 'step 2 does not inherit step 1’s rest');
    assert.equal(late.detail.includes('rests'), false);
  });

  it('reads a blank or whitespace-only name as Resting, and trims a padded one', () => {
    const rests = (label) =>
      endAt(
        twoSteps((json) => (json.steps[0].iterative.rest = { time: { hours: 1 }, label })),
        0
      ).rest;
    assert.equal(
      rests(' '.repeat(3)),
      'Then it rests 1 hour (Resting) before the result is ready.'
    );
    assert.equal(
      rests('  Tempering '),
      'Then it rests 1 hour (Tempering) before the result is ready.'
    );
    assert.equal(
      endAt(
        twoSteps((json) => (json.steps[0].iterative.rest = { time: { hours: 1 } })),
        0
      ).rest,
      'Then it rests 1 hour (Resting) before the result is ready.',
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
    assert.match(end.rest, /\(COLD soak\)/);
    assert.ok(end.detail.endsWith(end.rest));
  });

  it('words each unit singular at one and plural from two, with no zero unit', () => {
    const cases = [
      [{ years: 1 }, '1 year'],
      [{ years: 2 }, '2 years'],
      [{ months: 1 }, '1 month'],
      [{ months: 2 }, '2 months'],
      [{ days: 1 }, '1 day'],
      [{ days: 2 }, '2 days'],
      [{ hours: 1 }, '1 hour'],
      [{ hours: 2 }, '2 hours'],
      [{ minutes: 1 }, '1 minute'],
      [{ minutes: 2 }, '2 minutes'],
      [
        { minutes: 5, hours: 5, days: 5, months: 5, years: 5 },
        '5 years 5 months 5 days 5 hours 5 minutes',
      ],
      [{ minutes: 1, days: 0, hours: 1 }, '1 hour 1 minute'],
    ];
    for (const [time, words] of cases) {
      const end = endAt(
        twoSteps((json) => (json.steps[0].iterative.rest = { time, label: 'X' })),
        0
      );
      assert.equal(end.rest, `Then it rests ${words} (X) before the result is ready.`);
    }
  });

  it('draws the rest of a final success beside the finish line', () => {
    const { dryRun, resultsModel } = preview(
      oneStep((json) => (json.iterative.step.rest = { time: { days: 3 }, label: 'Curing' }))
    );
    const end = resultsModel(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    assert.equal(end.rest, 'Then it rests 3 days (Curing) before the result is ready.');
    assert.equal(end.finish, 'The recipe is complete.');
    assert.equal(end.next, null);
  });
});

describe('Produced', () => {
  it('lists each selected group as authored, once, by step', () => {
    const { dryRun, resultsModel } = preview(oneStep(() => {}, { rewards: REWARDS }));
    assert.deepEqual(resultsModel(dryRun).produced, {
      title: 'Produced',
      items: [],
      empty: 'Nothing yet.',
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
        ['component', '1× Blade', '1', undefined],
        ['currency', 'Gold', '10 Gold', undefined],
        ['knowledge', 'Forge Lore', 'Recipe knowledge', undefined],
        ['component', '1d4× Nail', '1d4', undefined],
        ['group', 'The crafter chooses one of…', 'Blade · Axe', ['1× Blade', '1× Axe']],
        ['group', 'Up to 2 of these, by roll', 'Nail', ['3× Nail']],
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
    assert.equal(failed.title, 'Produced so far');
    assert.deepEqual(
      failed.items.map(({ text, sub }) => [text, sub]),
      [
        ['1× Blade', 'Step 1'],
        ['1× Slag', 'Step 2'],
      ]
    );
  });
});

describe('the circumstance picker, the ledger’s bonus and the log (issue 3090)', () => {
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
    assert.equal(check.text, 'Hit · 14', 'the sessions table keeps the plain reading');
    assert.deepEqual(circumstance, { id: 'good', label: 'Good' });
  });

  it('names each session’s circumstance in the log, and its next one', () => {
    const { dryRun, resultsModel } = circumstanceRun(system(circumstanceLibrary()));
    const read = resultsModel(press(setDryRunCircumstance(dryRun, 'poor'), 'stoke', 'stoke'));
    assert.deepEqual(
      read.sessions.rows.map((row) => [row.circumstance.label, row.nextCircumstance.label]),
      [
        ['Normal', 'Normal'],
        ['Poor', 'Normal'],
      ]
    );
  });
});

describe('contributions and Modifiers in the Preview (issue 3088, D-9)', () => {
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

  it('names each counter a step start’s consumption moved, before the first press', () => {
    const draft = oneStep((json) => {
      addEdge('5')(json);
      json.ingredientSets[0].ingredientGroups[0].options[0].quantity = 3;
    });
    const { dryRun, resultsModel } = preview(draft, { sys: withOre() });
    const running = startDryRunStep(dryRun);
    assert.deepEqual(resultsModel(running).last.started, {
      before: 'Started with ',
      after: '.',
      rows: [{ counterId: 'edge', text: 'Edge 11 (Iron ore +6)', parts: true, lead: '' }],
    });
    assert.equal(
      resultsModel(press(running, 'stoke')).last.started,
      undefined,
      'gone after a press'
    );
    const plain = preview(oneStep(addEdge('5')));
    assert.equal(plain.resultsModel(startDryRunStep(plain.dryRun)).last.started, undefined);
  });

  it('applies a Modifier at attempt time, recording it on the entry', () => {
    const lib = library();
    lib.actionAdjustments = [
      {
        id: 'thrift',
        name: 'Thrift',
        op: 'subtract',
        target: 'cost',
        counterId: 'fuel',
        from: { kind: 'action', actionId: 'heave' },
        amount: '2',
        when: { combine: 'all', rules: [] },
      },
    ];
    const { dryRun, resultsModel } = preview(oneStep(), { sys: system(lib) });
    const heaved = press(startDryRunStep(dryRun), 'heave');
    assert.deepEqual(
      heaved.last.entry.paid.map(({ counterId, delta }) => [counterId, delta]),
      [['fuel', -3]]
    );
    assert.deepEqual(heaved.last.entry.adjustments, [
      { kind: 'cost', entryId: 'lift', adjustmentIds: ['thrift'] },
    ]);
    assert.equal(resultsModel(heaved).last.ledger.paid[0].label, 'Fuel −3');
  });
});

describe('a category Modifier in the Preview', () => {
  it('halves a cost for an action filed under the category in another case', () => {
    const lib = library();
    lib.actions.find((entry) => entry.id === 'heave').categories = ['smithing'];
    lib.actionAdjustments = [
      {
        id: 'half',
        name: 'Half',
        op: 'multiply',
        target: 'cost',
        counterId: 'fuel',
        from: { kind: 'category', category: 'Smithing' },
        amount: '0.5',
        when: { combine: 'all', rules: [] },
      },
    ];
    const { dryRun } = preview(oneStep(), { sys: system(lib) });
    const heaved = press(startDryRunStep(dryRun), 'heave');
    assert.deepEqual(
      heaved.last.entry.paid.map(({ counterId, delta }) => [counterId, delta]),
      [['fuel', -2.5]]
    );
    assert.deepEqual(heaved.last.entry.adjustments, [
      { kind: 'cost', entryId: 'lift', adjustmentIds: ['half'] },
    ]);
  });
});
