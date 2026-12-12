/**
 * The Journal's projection of an iterative run: the focus step, its counters,
 * cards, routes, sessions and verdicts over the `workpiece` lab runs, with the hidden counters
 * dropped for a viewer who is not a GM. Copy is read under the keyed `game.i18n`, by key and data.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';
import { checkReading } from '../../src/ui/presenters/iterative/iterativeAttempts.js';
import {
  resultNotice,
  resumeNotice,
  staleNotice,
  startedNotice,
  unansweredNotice,
} from '../../src/ui/presenters/iterative/iterativeNotice.js';
import { iterativeRunFields } from '../../src/ui/presenters/iterative/iterativeRunPresentation.js';
import {
  iterativeStepEndVerdict,
  iterativeVerdict,
} from '../../src/ui/presenters/iterative/iterativeVerdict.js';
import {
  WORKPIECE_ACTOR,
  WORKPIECE_GM,
  installWorkpieceEnv,
  pressedModel,
  workpieceListing,
  workpieceKeyedLocalize as localize,
  workpieceModel,
  workpieceRuns,
} from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized, localizedIn, rendered } from '../helpers/localizedCopy.js';
import { IT, workpieceNames } from '../helpers/workpieceCopyKeys.js';
import { ITERATIVE_SCENARIOS } from '../view-lab/world/labIterativeRuns.js';

let restore;
before(() => {
  installWorkpieceEnv();
  restore = installKeyedI18n();
});
after(() => restore());

const SENTINELS = /Qzx-Hidden-Fit|qzxHidden|7731/;
const IDENTITY = /Qzx-Secret-Recipe|Qzx-Secret-Step/;
const model = (state, options = {}) =>
  workpieceModel(state, {
    localize,
    ...(state === 'iterative-redacted' && { hidden: ['iw-r-veiled'] }),
    ...options,
  });
const editAction = (run, actionId, edit) => {
  edit(run.termsSnapshot.iterative.actions.find((entry) => entry.id === actionId));
};
const card = (entry, actionId) => entry.iterative.cards.find((item) => item.actionId === actionId);
const C = (id) => workpieceNames().counter[id];
const minus = (id, amount) => IT('Chip.Subtract', { amount, counter: C(id) });
const named = (id, value) => IT('Counter.Named', { counter: C(id), value });
const startRow = (id, value) => IT('Counter.Named', { counter: C(id), formula: null, value });
const and = (first, next, last) =>
  IT('List.And', { first: IT('List.Comma', { first, next }), last });
const ruleOf = (id, op, value) => IT('Rule.Counter', { counter: C(id), op, value });
const checked = (id, value) =>
  IT('Attempts.Check', { outcome: workpieceNames().outcome[id], value });
const paid = () => IT('List.Comma', { first: minus('integrity', 2), next: minus('heat', 10) });
/** "Started with A, B and C." over the cards run, Heat 60 last unless `last` is given. */
const started = (first, next, last = startRow('heat', 60)) =>
  IT('Meta.StartedWith', { counters: and(first, next, last) });

describe('the focus step, the boundary and the derived status, state by state', () => {
  const NEXT = 'iterative-next-step';
  const [WORKED, ROUTED] = ['rolls,cost,hazard,needs,setup', 'rolls,cost,hazard,none,setup'];
  const all = (note) => Array.from({ length: 5 }, () => note).join(',');
  const two = (key, index, sessions) => IT(`StepLabel.${key}`, { count: 2, index, sessions });
  const one = IT('StepLabel.SingleOne', { count: 1, index: 1, sessions: 1 });
  // [state, focusStepIndex, boundary, derivedStatus, stepLabel, reachedId, card notes]
  const TABLE = [
    ['list', 0, false, 'ready', two('Many', 1, 3), NEXT, WORKED],
    ['fresh', 0, false, 'ready', two('Many', 1, 0), NEXT, 'rolls,rolls,hazard,needs,setup'],
    ['cards', 0, false, 'ready', two('One', 1, 1), NEXT, WORKED],
    ['no-action', 0, false, 'inProgress', two('Many', 1, 3), NEXT, 'needs,setup'],
    ['starting', 0, true, 'inProgress', two('One', 1, 1), null, all('ended')],
    ['routes', 1, false, 'ready', two('One', 2, 1), 'iw-edge-fine', ROUTED],
    ['failed', 1, false, 'ready', two('One', 2, 1), 'iw-edge-plain', ROUTED],
    ['single', 0, false, 'ready', one, 'iw-spear-fine', 'rolls,rolls,hazard,needs,none'],
    ['waiting', 0, false, 'inProgress', two('Many', 1, 3), NEXT, all('waiting')],
    ['unsupported', 0, false, 'inProgress', two('Many', 1, 3), NEXT, WORKED],
    ['redacted', 0, false, 'ready', one, null, 'rolls,rolls,hazard,needs,setup'],
    ['sessions', 0, false, 'ready', two('Many', 1, 10), NEXT, WORKED],
    ['history', 0, false, 'failed', IT('Meta.SessionsMany', { count: 2 }), null, ''],
    ['record', 0, false, 'succeeded', IT('Meta.SessionsOne', { count: 1 }), null, ''],
  ];
  for (const [suffix, focus, boundary, derivedStatus, stepLabel, reachedId, notes] of TABLE) {
    test(suffix, () => {
      const entry = model(`iterative-${suffix}`);
      assert.equal(entry.iterative.focusStepIndex, focus);
      assert.equal(entry.iterative.boundary !== null, boundary);
      assert.equal(entry.derivedStatus, derivedStatus);
      assert.equal(entry.stepLabel, stepLabel);
      assert.equal(entry.iterative.routes?.reachedId ?? null, reachedId);
      assert.equal(entry.iterative.cards.map((item) => item.note).join(','), notes);
      const reached = entry.iterative.routes?.rows.filter((route) => route.id === reachedId) ?? [];
      assert.equal(reached.length, reachedId === null ? 0 : 1, 'one reached tier while worked');
    });
  }

  test('a run that is not iterative projects nothing of its own', () => {
    assert.deepEqual(iterativeRunFields({ run: { id: 'plain', steps: [{}] }, model: {} }), {});
  });

  test('every lab state projects the Iterative mode label, and a redacted one none', () => {
    const mode = localized('FABRICATE.App.Journal.Mode.Iterative');
    for (const state of Object.keys(ITERATIVE_SCENARIOS)) {
      const entry = model(state);
      if (entry.status === 'inProgress' || entry.status === 'waitingTime') {
        assert.equal(entry.resolutionModeLabel, entry.redacted ? '' : mode, state);
      }
    }
  });
});

describe('card notes, in order, for each rule source', () => {
  const hazard = () => ({ counter: C('heat'), effects: minus('integrity', '1'), threshold: 30 });
  const NOTES = [
    ['rolls', 'hammer', () => IT('Card.Rolls', { check: IT('Card.CheckName') }), 'muted'],
    ['cost', 'planish', () => IT('Card.Short', { amount: 50, counter: C('heat'), value: 40 })],
    ['hazard', 'stoke', () => IT('Card.HazardAtLeast', { ...hazard(), value: 40 }), 'danger'],
    ['needs', 'normalise', () => IT('Card.Needs', { needs: ruleOf('shape', '≥', 40) }), 'muted'],
    ['setup', 'fitHilt', () => IT('Card.Setup'), 'muted'],
  ];
  for (const [note, actionId, text, tone = 'danger'] of NOTES) {
    test(`a ${note} card reads its own note`, () => {
      const read = card(model('iterative-cards'), actionId);
      assert.deepEqual([read.note, read.noteText, read.noteTone], [note, text(), tone]);
      assert.equal(read.enabled, note === 'rolls' || note === 'hazard');
    });
  }

  test('a rolling card reads the live system’s Check Name, as given', () => {
    const name = '<b>Smithing</b> check';
    const named = card(
      model('iterative-cards', {
        edit: (system) => {
          system.craftingCheck.routed.name = name;
        },
      }),
      'hammer'
    );
    assert.equal(named.noteText, IT('Card.Rolls', { check: name }));
  });

  test('the step has ended at a boundary, and every card waits on an unmatured step', () => {
    assert.equal(card(model('iterative-starting'), 'hammer').noteText, IT('Card.Ended'));
    const waiting = card(model('iterative-waiting'), 'hammer');
    assert.deepEqual(
      [waiting.note, waiting.noteText, waiting.availableAt],
      ['waiting', null, 1_209_600 + 3 * 3600]
    );
  });

  test('the no-check note names an action that rolls nothing', () => {
    const read = card(model('iterative-routes'), 'normalise');
    assert.deepEqual([read.note, read.noteText], ['none', IT('Card.NoCheck')]);
  });

  test('a busy card reads the session it saves, and a free action reads none', () => {
    const entry = model('iterative-cards');
    assert.equal(card(entry, 'hammer').busyNote, IT('Card.Working', { session: 2 }));
    assert.equal(card(entry, 'fitHilt').busyNote, IT('Card.WorkingFree'));
  });

  const RULES = [
    { source: 'counter', counterId: 'integrity', op: '>=', value: 20 },
    { source: 'sessionCount', op: '>=', value: 5 },
    { source: 'previousAction', actionIds: ['planish', 'normalise'] },
  ];
  const unmet = (list) => {
    const { action: A } = workpieceNames();
    const first = IT('List.Comma', {
      first: ruleOf('integrity', '≥', 20),
      next: IT('Rule.Sessions', { threshold: IT('Threshold.AtLeast', { value: 5 }) }),
    });
    const after = IT('Rule.Previous', {
      actions: IT('List.Or', { first: A.planish, last: A.normalise }),
    });
    return IT('Card.Needs', { needs: IT(list, { first, last: after }) });
  };
  for (const [combine, text] of [
    ['all', () => unmet('List.And')],
    ['any', () => unmet('List.Or')],
  ]) {
    test(`unmet requirements under ${combine} name each unmet rule source`, () => {
      const entry = model('iterative-cards', {
        mutate: (run) =>
          editAction(run, 'hammer', (action) => {
            action.availability = { combine, rules: structuredClone(RULES) };
          }),
      });
      assert.deepEqual(
        [card(entry, 'hammer').note, card(entry, 'hammer').noteText],
        ['needs', text()]
      );
    });
  }

  test('under all, only the requirements still unmet are named', () => {
    const rules = [...RULES, { source: 'counter', counterId: 'heat', op: '>=', value: 1 }];
    const entry = model('iterative-cards', {
      mutate: (run) =>
        editAction(run, 'hammer', (action) => {
          action.availability = { combine: 'all', rules: [rules[0], rules[3]] };
        }),
    });
    assert.equal(
      card(entry, 'hammer').noteText,
      IT('Card.Needs', { needs: ruleOf('integrity', '≥', 20) })
    );
  });

  for (const [reason, edit] of [
    ['invalid-entry', (action) => Object.assign(action, { check: 'sometimes' })],
    ['expression-invalid', (action) => (action.costs[0].amount = '-5')],
    ['unknown-counter', (action) => (action.costs[0].counterId = 'finish')],
  ]) {
    test(`a preflight ${reason} asks the GM to review the action`, () => {
      const entry = model('iterative-cards', { mutate: (run) => editAction(run, 'hammer', edit) });
      const read = card(entry, 'hammer');
      assert.deepEqual([read.reason, read.note, read.enabled], [reason, 'setup', false]);
      assert.deepEqual(read.costs, []);
    });
  }

  test('a library newer than this release asks the GM to review every card', () => {
    const entry = model('iterative-cards', {
      mutate: (run) => (run.termsSnapshot.iterative.version = ITERATIVE_LIBRARY_VERSION + 1),
    });
    assert.equal(entry.iterative.supported, false);
    assert.equal(entry.actions.takeAction, false);
    assert.equal(entry.actions.disabledReason, 'version-unsupported');
    assert.ok(entry.iterative.cards.every((item) => item.reason === 'version-unsupported'));
    assert.ok(entry.iterative.cards.every((item) => item.note === 'setup'));
  });
});

describe('a run-level cause disables every card whatever preflight says', () => {
  const CAUSES = {
    'not owner': { actor: { ...WORKPIECE_ACTOR, isOwner: false } },
    authority: { authority: { available: false, reason: 'authorityUnavailable' } },
    recovery: {
      mutate: (run) => (run.executionJournal = { status: 'recoveryRequired', effects: [] }),
    },
    unsupported: { state: 'iterative-unsupported' },
    gate: { state: 'iterative-waiting' },
    boundary: { state: 'iterative-starting' },
    paused: { mutate: (run) => (run.pauseState = { pausedAt: 1, remainingSeconds: 60 }) },
  };
  for (const [cause, { state = 'iterative-list', ...options }] of Object.entries(CAUSES)) {
    test(cause, () => {
      const { iterative, actions, derivedStatus } = model(state, options);
      assert.equal(actions.takeAction, false);
      assert.ok(iterative.cards.length > 0);
      assert.ok(iterative.cards.every((item) => !item.enabled));
      assert.equal(derivedStatus, 'inProgress');
    });
  }

  test('without a cause, a card preflight passes is enabled', () => {
    const { iterative } = model('iterative-list');
    assert.ok(iterative.cards.some((item) => item.reason === null && item.enabled));
  });
});

describe('cost and hazard chips', () => {
  test('costs are priced by preflight, the short one marked, the drainable one never short', () => {
    const entry = model('iterative-cards');
    assert.deepEqual(
      card(entry, 'hammer').costs.map(({ label, short }) => [label, short]),
      [
        [minus('integrity', 2), false],
        [minus('heat', 10), false],
      ]
    );
    assert.deepEqual(
      card(entry, 'planish').costs.map(({ label, short }) => [label, short]),
      [[minus('heat', 50), true]]
    );
    assert.equal(card(entry, 'fitHilt').note, 'setup');
    assert.equal(card(entry, 'fitHilt').noCost, false, 'a setup fault prices nothing');
    assert.equal(card(model('iterative-single'), 'fitHilt').noCost, true);
  });

  test('an unconditional effect is never a hazard, and a held Counter Rule is', () => {
    const stoke = card(model('iterative-cards'), 'stoke');
    assert.deepEqual(
      stoke.hazards.map((chip) => [chip.effectId, chip.label]),
      [['scorch', minus('integrity', '1')]]
    );
  });

  test('an effect under a failing `any` is no hazard, and nor is one on a locked target', () => {
    const failing = model('iterative-cards', {
      mutate: (run) =>
        editAction(run, 'stoke', (action) => {
          action.effects[1].when = {
            combine: 'any',
            rules: [
              { source: 'counter', counterId: 'heat', op: '>=', value: 90 },
              { source: 'sessionCount', op: '>=', value: 9 },
            ],
          };
        }),
    });
    assert.deepEqual(card(failing, 'stoke').hazards, []);
    assert.equal(card(failing, 'stoke').note, 'none');
    const locked = model('iterative-cards', {
      mutate: (run) =>
        (run.termsSnapshot.recipe.steps[0].iterative.lockedCounterIds = ['integrity']),
    });
    assert.deepEqual(card(locked, 'stoke').hazards, []);
  });

  test('an effect with no target is no hazard, even on a card preflight never reads', () => {
    const entry = model('iterative-starting', {
      mutate: (run) =>
        editAction(run, 'stoke', (action) => {
          delete action.effects[1].target;
        }),
    });
    assert.deepEqual([card(entry, 'stoke').note, card(entry, 'stoke').hazards], ['ended', []]);
  });

  test('a check fact makes an effect no hazard, because the check decides it', () => {
    const entry = model('iterative-cards', {
      mutate: (run) =>
        editAction(run, 'stoke', (action) => {
          action.effects[1].when.success = true;
        }),
    });
    assert.deepEqual(card(entry, 'stoke').hazards, []);
  });
});

describe('counters, captions and route marks', () => {
  test('the routes state reads each caption, tone and reached mark', () => {
    const { counters } = model('iterative-routes').iterative;
    assert.deepEqual(
      counters.map(({ counterId, value, scale, tone, caption }) => [
        counterId,
        value,
        scale,
        tone,
        caption,
      ]),
      [
        ['shape', 80, 100, 'accent', IT('Counter.DoneAt', { value: 100 })],
        ['integrity', 9, 12, 'info', IT('Counter.BreaksAt', { value: 0 })],
        ['heat', 35, 100, 'info', IT('Counter.Max', { value: 100 })],
      ]
    );
    const integrity = counters.find((entry) => entry.counterId === 'integrity');
    const set = workpieceNames().set['iw-edge-fine'];
    const mark = IT('Counter.Mark', { rule: ruleOf('integrity', '≥', 8), set });
    const label = IT('Counter.MarkReached', { mark });
    assert.deepEqual(integrity.marks, [{ value: 8, label, reached: true }]);
    const reading = IT('Counter.Value', { scale: 12, value: 9 });
    const first = IT('List.Comma', { first: reading, next: IT('Counter.BreaksAt', { value: 0 }) });
    assert.equal(integrity.valueText, IT('List.Comma', { first, next: label }));
  });

  test('a failing counter turns danger at a quarter of its max, then reads broken', () => {
    const low = model('iterative-failed').iterative.counters.find(
      (entry) => entry.counterId === 'integrity'
    );
    assert.deepEqual([low.tone, low.caption], ['danger', IT('Counter.Low', { value: 0 })]);
    const broken = model('iterative-failed', {
      mutate: (run) => {
        run.steps[1].iterative.counters.find((row) => row.counterId === 'integrity').value = 0;
      },
    }).iterative.counters.find((entry) => entry.counterId === 'integrity');
    assert.equal(broken.caption, IT('Counter.Broken'));
  });

  test('a met goal reads its target reached, and a counter the next step routes on carries', () => {
    const boundary = model('iterative-starting').iterative.counters;
    const shape = boundary.find((entry) => entry.counterId === 'shape');
    assert.equal(shape.caption, IT('Counter.TargetReached'));
    const carried = model('iterative-cards', {
      mutate: (run) => {
        const step = run.termsSnapshot.recipe.steps[0].iterative;
        step.failure = [];
        step.success = [{ source: 'counter', counterId: 'shape', op: '>=', value: 60 }];
        run.termsSnapshot.iterative.counters.find((entry) => entry.id === 'integrity').limit =
          'none';
      },
    }).iterative.counters.find((entry) => entry.counterId === 'integrity');
    assert.equal(carried.caption, IT('Counter.Carries', { index: 2 }));
    assert.equal(carried.scale, null);
    assert.equal(carried.valueText, IT('List.Comma', { first: '12', next: carried.caption }));
  });

  test('with no max, the scale is 1.25 × the top route threshold', () => {
    const entry = model('iterative-routes', {
      mutate: (run) => {
        run.termsSnapshot.iterative.counters.find((item) => item.id === 'integrity').limit = 'none';
        run.termsSnapshot.recipe.steps[1].iterative.failure = [];
      },
    });
    const integrity = entry.iterative.counters.find((item) => item.counterId === 'integrity');
    assert.deepEqual(
      [integrity.scale, integrity.caption, integrity.tone],
      [10, IT('Counter.Decides'), null]
    );
  });
});

describe('routes, attempts, progress and the header', () => {
  test('routes run in authored order: banded, empty-rules, then failure', () => {
    const { rows } = model('iterative-routes').iterative.routes;
    const band = ruleOf('integrity', '≥', 8);
    const now = IT('Route.Now', { title: IT('Route.OnSuccessWhen', { rule: band }) });
    assert.deepEqual(
      rows.map(({ id, name, band, fail, title }) => [id, name, band, fail, title]),
      [
        ['iw-edge-fine', 'Fine edge', band, false, now],
        ['iw-edge-plain', 'Plain edge', '', false, IT('Route.OnSuccess')],
        ['iw-edge-slag', 'Slag', '', true, IT('Route.OnFailure')],
      ]
    );
    assert.deepEqual(
      rows[0].yields.map(({ name, quantity }) => [name, quantity]),
      [['Longsword', 1]]
    );
  });

  test('a step with no groups routes to the next step, then to nothing', () => {
    const { rows } = model('iterative-cards').iterative.routes;
    assert.deepEqual(
      rows.map(({ id, name }) => [id, name]),
      [
        ['iterative-next-step', IT('Route.NextStep', { index: 2 })],
        ['iterative-nothing', IT('Route.Nothing')],
      ]
    );
  });

  test('attempts run newest first, each worded check, paid and changed', () => {
    const { attempts, compactedCount } = model('iterative-list').iterative;
    const plus = (id, amount) => IT('Chip.Add', { amount, counter: C(id) });
    const stoked = () => IT('List.Comma', { first: plus('heat', 25), next: minus('integrity', 1) });
    assert.deepEqual(
      attempts.map((row) => [
        row.sessionNumber,
        row.action,
        row.check.text,
        row.check.tone,
        row.paidText,
        row.changedText,
      ]),
      [
        [3, 'Hammer', checked('failure', 7), 'warning', paid(), IT('Attempts.Nothing')],
        [2, 'Stoke the forge', IT('Card.NoCheck'), null, IT('Attempts.NoPaid'), stoked()],
        [1, 'Hammer', checked('success', 14), 'positive', paid(), plus('shape', 10)],
      ]
    );
    assert.equal(compactedCount, 0);
    assert.equal(model('iterative-sessions').iterative.compactedCount, 2);
  });

  test('progress reads the goal of the focus step, and its note drops once the step ends', () => {
    const working = model('iterative-routes').iterative;
    assert.deepEqual(
      [working.progress.current, working.progress.percent, working.progress.note],
      [1, 80, IT('Progress.Note', { counter: C('shape'), index: 2, n: 100, value: 80 })]
    );
    assert.deepEqual(
      working.progress.stages.map((stage) => [stage.name, stage.status]),
      [
        ['Rough out the blade', 'succeeded'],
        ['Draw out the edge', 'inProgress'],
      ]
    );
    const single = IT('Progress.NoteSingle', { counter: C('finish'), index: 1, n: 100, value: 0 });
    assert.equal(model('iterative-single').iterative.progress.note, single);
    assert.equal(model('iterative-starting').iterative.progress.note, '');
  });

  test('the header and caption read the step, the next session and what the step began with', () => {
    assert.deepEqual(model('iterative-cards').iterative.meta, {
      step: IT('Meta.StepOf', { count: 2, index: 1 }),
      session: IT('Meta.SessionNext', { session: 2 }),
      startedWith: started(startRow('shape', 0), startRow('integrity', 12)),
      hidden: IT('Meta.HiddenOne', { count: 1 }),
    });
    const { meta } = model('iterative-starting').iterative;
    assert.equal(meta.session, IT('Meta.SessionsOne', { count: 1 }));
    assert.equal(model('iterative-single').iterative.meta.step, '');
  });

  test('a start formula and a held start are stated beside the value', () => {
    const entry = model('iterative-cards', {
      mutate: (run) => {
        const [shape, integrity] = run.steps[0].iterative.startedWith;
        Object.assign(shape, { formulaValue: 3 });
        Object.assign(integrity, { formulaValue: 14, clamped: true });
      },
    });
    const formula = (id, value, key, data) => IT(key, { counter: C(id), value, ...data });
    assert.equal(
      entry.iterative.meta.startedWith,
      started(
        formula('shape', 0, 'Meta.StartFormula', { formula: 3 }),
        formula('integrity', 12, 'Meta.StartFormulaHeld', { formula: 14 })
      )
    );
  });
});

describe('the contributions a step start’s consumption made', () => {
  const contribution = (delta) => ({
    componentId: 'iw-iron-bar',
    ruleId: 'barHeat',
    source: 'component',
    units: 1,
    delta,
    rolls: [],
  });
  /** `{counter} {value} ({component} {delta})` for a counter the Iron bar moved. */
  const withPart = (id, value, delta) => {
    const parts = IT('Meta.StartPart', {
      component: workpieceNames().component['iw-iron-bar'],
      delta,
    });
    return IT('Meta.StartParts', { counter: C(id), parts, value });
  };
  /** The cards run with Iron bar adding 4 heat and 9 to the hidden counter. */
  const contributed = (options = {}) =>
    model('iterative-cards', {
      ...options,
      mutate: (run) => {
        for (const row of run.steps[0].iterative.startedWith) {
          if (row.counterId === 'heat') row.contributions = [contribution(4)];
          if (row.counterId === 'qzxHidden') row.contributions = [contribution(9)];
        }
      },
    });

  test('the started-with line names each contribution beside its counter, from the components', () => {
    const { iterative } = contributed();
    const [shape, integrity] = [startRow('shape', 0), startRow('integrity', 12)];
    assert.equal(iterative.meta.startedWith, started(shape, integrity, withPart('heat', 60, '+4')));
    assert.deepEqual(
      iterative.startedWith.map((row) => [row.counterId, row.parts]),
      [
        ['shape', false],
        ['integrity', false],
        ['heat', true],
      ]
    );
  });

  test('the split sentence holds the caption’s halves and each counter’s separator', () => {
    const [SLOT, NEXT] = ['\u{1}', '\u{2}'];
    const undo = installKeyedI18n({ fillSlots: true });
    try {
      const { before, after, rows } = contributed().iterative.startedLine;
      const between = (list, slots) => rendered(`FABRICATE.App.Journal.Iterative.${list}`, slots);
      const bar = workpieceNames().component['iw-iron-bar'];
      const part = between('Meta.StartPart', { component: bar, delta: '+4' });
      assert.deepEqual(
        rows.map((row) => row.text),
        [
          between('Counter.Named', { counter: C('shape'), value: 0 }),
          between('Counter.Named', { counter: C('integrity'), value: 12 }),
          between('Meta.StartParts', { counter: C('heat'), parts: part, value: 60 }),
        ]
      );
      assert.equal(`${before}${SLOT}${after}`, between('Meta.StartedWith', { counters: SLOT }));
      assert.equal(rows[0].lead, '');
      const pair = (row) => `${SLOT}${row.lead}${NEXT}`;
      assert.ok(between('List.Comma', { first: SLOT, next: NEXT }).includes(pair(rows[1])));
      assert.ok(between('List.And', { first: SLOT, last: NEXT }).includes(pair(rows[2])));
    } finally {
      undo();
    }
  });

  test('a contribution to a hidden counter is never named, nor its counter', () => {
    const { iterative } = contributed();
    const read = JSON.stringify([iterative.meta, iterative.startedWith, iterative.startedLine]);
    assert.doesNotMatch(read, SENTINELS);
    assert.doesNotMatch(read, /\+9/u, 'the hidden counter’s contribution is not shown');
    const gm = contributed({ viewer: WORKPIECE_GM }).iterative;
    const [shape, integrity] = [startRow('shape', 0), startRow('integrity', 12)];
    const front = IT('List.Comma', { first: shape, next: integrity });
    const shown = IT('List.Comma', { first: front, next: withPart('heat', 60, '+4') });
    const last = withPart('qzxHidden', 7731, '+9');
    const counters = IT('List.And', { first: shown, last });
    assert.equal(gm.meta.startedWith, IT('Meta.StartedWith', { counters }), 'a GM reads it');
  });

  test('a start with no contribution reads as before, with no split sentence', () => {
    const { iterative } = model('iterative-cards');
    assert.equal(iterative.startedLine, null);
    assert.ok(iterative.startedWith.every((row) => row.parts === false));
  });
});

describe('verdicts', () => {
  const STEP = () => workpieceNames().step;
  const SET = (id) => workpieceNames().set[id];
  test('a boundary states the step that succeeded and what carries into the next', () => {
    assert.deepEqual(model('iterative-starting').iterative.boundary, {
      stepIndex: 0,
      nextStepIndex: 1,
      verdict: {
        end: 'success',
        tone: 'success',
        icon: 'fas fa-flag-checkered',
        title: IT('Verdict.Succeeded', { step: STEP()[0] }),
        detail: IT('Verdict.NextCarries', {
          counters: and(named('shape', 60), named('integrity', 9), named('heat', 35)),
          index: 2,
          name: STEP()[1],
        }),
        yields: [],
      },
    });
  });

  test('a final step’s success names the counter rule that chose its set', () => {
    const iterative = model('iterative-routes').iterative;
    const counters = [
      { counterId: 'shape', label: C('shape'), value: 100 },
      { counterId: 'integrity', label: C('integrity'), value: 9 },
    ];
    const verdict = iterativeStepEndVerdict(
      iterative,
      { stepEnd: { kind: 'success', resultGroupId: 'iw-edge-fine' }, counters },
      localize
    );
    const set = SET('iw-edge-fine');
    assert.equal(verdict.title, IT('Verdict.SucceededSet', { set, step: STEP()[1] }));
    const threshold = IT('Threshold.AtLeast', { value: 8 });
    const reaches = IT('Verdict.Reaches', { counter: C('integrity'), set, threshold, value: 9 });
    assert.equal(verdict.detail, `${reaches} ${IT('Verdict.Finished')}`);
    assert.deepEqual(
      verdict.yields.map((item) => item.name),
      ['Longsword']
    );
  });

  test('a failure names the broken counter before the goal, and what it leaves', () => {
    const iterative = model('iterative-failed').iterative;
    const counters = [
      { counterId: 'shape', label: 'Shape', value: 40 },
      { counterId: 'integrity', label: 'Integrity', value: 0 },
    ];
    const slag = iterativeStepEndVerdict(
      iterative,
      { stepEnd: { kind: 'failure', resultGroupId: 'iw-edge-slag' }, counters },
      localize
    );
    const [goal, broke] = counters;
    const set = SET('iw-edge-slag');
    assert.deepEqual(
      [slag.title, slag.tone, slag.icon],
      [IT('Verdict.FailedSet', { set, step: STEP()[1] }), 'danger', 'fas fa-heart-crack']
    );
    const before = (n) =>
      IT('Verdict.FailedBefore', { counter: broke.label, goal: goal.label, n, value: broke.value });
    assert.equal(slag.detail, `${before(100)} ${IT('Verdict.Leaves', { set })}`);
    const nothing = iterativeStepEndVerdict(
      model('iterative-failed-nothing').iterative,
      { stepEnd: { kind: 'failure', resultGroupId: null }, counters },
      localize
    );
    assert.equal(nothing.title, IT('Verdict.Failed', { step: STEP()[0] }));
    assert.equal(nothing.detail, `${before(60)} ${IT('Verdict.LeavesNothing')}`);
  });

  test('a redacted verdict names only its step', () => {
    const base = {
      step: 'Step 1',
      redacted: true,
      set: { name: 'Qzx-Set', yields: [{ name: 'Qzx' }] },
      localize,
    };
    const success = iterativeVerdict({
      ...base,
      end: 'success',
      next: { index: 1, name: 'Qzx-Secret-Step' },
    });
    const titled = ({ title }) => localizedIn(title).map(({ key, data }) => [key, data.step]);
    const key = (name) => `FABRICATE.App.Journal.Iterative.Verdict.${name}`;
    assert.deepEqual(titled(success), [[key('Succeeded'), base.step]]);
    assert.deepEqual([success.detail, success.yields], [IT('Verdict.RedactedNext'), []]);
    assert.equal(iterativeVerdict({ ...base, end: 'success' }).detail, IT('Verdict.Finished'));
    const failure = iterativeVerdict({ ...base, end: 'failure' });
    assert.deepEqual([titled(failure), failure.detail], [[[key('Failed'), base.step]], '']);
  });
});

describe('statuses and every-session effects', () => {
  const S = (id) => workpieceNames().status[id];
  const neither = (key) => IT(key, { first: S('roaring'), second: S('sealed') });
  test('the live workpiece carries its active statuses, and a record none', () => {
    const statuses = model('iterative-statuses', { iterative: 'statuses' }).iterative.statuses;
    assert.deepEqual(
      statuses.map((chip) => chip.statusId),
      ['roaring', 'veneration', 'sealed']
    );
    assert.equal(model('iterative-record').iterative.statuses, null);
  });

  test('a card needing a status that is not active says so', () => {
    const run = model('iterative-statuses-none', { iterative: 'statuses' });
    const hammer = card(run, 'hammer');
    assert.equal(hammer.note, 'needs');
    const needs = IT('Rule.StatusInInline', { statuses: S('roaring') });
    assert.equal(hammer.noteText, IT('Card.Needs', { needs }));
  });

  test('a card needing none of two active statuses says neither may be active', () => {
    const run = model('iterative-statuses', {
      iterative: 'statuses',
      mutate: (target) =>
        editAction(target, 'hammer', (hammer) => {
          hammer.availability.rules = [
            { source: 'status', op: 'notIn', statusIds: ['roaring', 'sealed'] },
          ];
        }),
    });
    const hammer = card(run, 'hammer');
    assert.equal(hammer.note, 'needs');
    assert.equal(hammer.noteText, IT('Card.Needs', { needs: neither('Rule.StatusNeitherInline') }));
  });

  test('a stage states its status rules standalone, as the route band does', () => {
    const run = model('iterative-statuses', {
      iterative: 'statuses',
      mutate: (target) => {
        const step = target.termsSnapshot.recipe.steps[0].iterative;
        step.success = [{ source: 'status', op: 'notIn', statusIds: ['roaring', 'sealed'] }];
        step.failure = [{ source: 'status', op: 'in', statusIds: ['veneration'] }];
      },
    });
    const [stage] = run.iterative.progress.stages;
    assert.deepEqual(
      [stage.doneWhen, stage.failsWhen],
      [neither('Rule.StatusNeither'), IT('Rule.StatusIn', { statuses: S('veneration') })]
    );
  });

  test('a card needing either of two unmet rules words the status rule mid-sentence', () => {
    const run = model('iterative-statuses', {
      iterative: 'statuses',
      mutate: (target) =>
        editAction(target, 'hammer', (hammer) => {
          hammer.availability = {
            combine: 'any',
            rules: [
              { source: 'status', op: 'notIn', statusIds: ['roaring', 'sealed'] },
              { source: 'counter', counterId: 'heat', op: '>=', value: 99 },
            ],
          };
        }),
    });
    const needs = IT('List.Or', {
      first: neither('Rule.StatusNeitherInline'),
      last: ruleOf('heat', '≥', 99),
    });
    assert.equal(card(run, 'hammer').noteText, IT('Card.Needs', { needs }));
  });

  test('the sessions name every-session effects and status changes by the terms', () => {
    const [stoked] = model('iterative-statuses-then', { iterative: 'statuses' }).iterative.attempts;
    assert.deepEqual(
      stoked.everySessionChips.map((chip) => [chip.counterId, chip.delta]),
      [
        ['heat', -3],
        ['integrity', -2],
      ]
    );
    const sentence = IT('Statuses.AppliedFor', { n: 2, status: S('roaring') });
    assert.deepEqual(stoked.statusSentences, [sentence]);
  });
});

describe('hidden counters and redaction', () => {
  for (const state of Object.keys(ITERATIVE_SCENARIOS)) {
    test(`${state}: neither an owner nor an observer who is not a GM reads a hidden counter`, () => {
      for (const actor of [WORKPIECE_ACTOR, { ...WORKPIECE_ACTOR, isOwner: false }]) {
        const entry = model(state, { actor });
        assert.doesNotMatch(JSON.stringify(entry), SENTINELS);
        if (state === 'iterative-redacted') assert.doesNotMatch(JSON.stringify(entry), IDENTITY);
      }
    });
  }

  test('a GM reads every counter, the hidden one marked, and no hidden count', () => {
    const entry = model('iterative-gm', { viewer: WORKPIECE_GM });
    assert.match(JSON.stringify(entry), SENTINELS);
    assert.equal(entry.iterative.hiddenCount, 0);
    assert.equal(entry.iterative.viewer, 'gm');
    const hidden = entry.iterative.counters.find((item) => item.counterId === 'qzxHidden');
    assert.equal(hidden.hidden, true);
    assert.equal(model('iterative-gm').iterative.hiddenCount, 1);
  });

  test('a requirement or a short cost on a hidden counter is worded without it', () => {
    const entry = model('iterative-cards', {
      mutate: (run) => {
        editAction(run, 'normalise', (action) => {
          action.availability.rules = [
            { source: 'counter', counterId: 'qzxHidden', op: '>=', value: 9000 },
          ];
        });
        editAction(run, 'planish', (action) => (action.costs[0].counterId = 'qzxHidden'));
        editAction(run, 'planish', (action) => (action.costs[0].amount = '9000'));
      },
    });
    assert.equal(card(entry, 'normalise').noteText, IT('Card.NeedsHidden'));
    const planish = card(entry, 'planish');
    assert.deepEqual(
      [planish.noteText, planish.costs, planish.noCost],
      [IT('Card.ShortHidden'), [], false]
    );
    assert.doesNotMatch(JSON.stringify(entry), SENTINELS);
  });

  test('a hazard on a visible counter whose rule reads a hidden one is no hazard for a player', () => {
    const hiddenRule = (run) =>
      editAction(run, 'stoke', (action) => {
        action.effects[1].when.rules = [
          { source: 'counter', counterId: 'qzxHidden', op: '>=', value: 1 },
        ];
      });
    const player = card(model('iterative-cards', { mutate: hiddenRule }), 'stoke');
    assert.deepEqual(player.hazards, []);
    assert.notEqual(player.note, 'hazard');
    assert.doesNotMatch(JSON.stringify(player), SENTINELS);
    const gm = card(
      model('iterative-cards', { mutate: hiddenRule, viewer: WORKPIECE_GM }),
      'stoke'
    );
    assert.equal(gm.note, 'hazard');
    const effects = minus('integrity', '1');
    const data = { counter: C('qzxHidden'), effects, threshold: 1, value: 7731 };
    assert.equal(gm.noteText, IT('Card.HazardAtLeast', data));
  });

  test('a logged delta on a hidden counter is left out of the sessions', () => {
    const entry = model('iterative-list', {
      mutate: (run) => {
        const [first] = run.steps[0].iterative.log;
        first.changed.push({ counterId: 'qzxHidden', delta: 7731 });
        first.paid.push({ counterId: 'qzxHidden', delta: -7731 });
      },
    });
    const oldest = entry.iterative.attempts.at(-1);
    const shaped = IT('Chip.Add', { amount: 10, counter: C('shape') });
    assert.deepEqual([oldest.paidText, oldest.changedText], [paid(), shaped]);
    assert.doesNotMatch(JSON.stringify(entry), SENTINELS);
  });

  test('a step’s own hidden ids drop a counter from that step alone', () => {
    const entry = model('iterative-routes', {
      mutate: (run) => (run.termsSnapshot.recipe.steps[1].iterative.hiddenCounterIds = ['heat']),
    });
    assert.deepEqual(
      entry.iterative.counters.map((item) => item.counterId),
      ['shape', 'integrity']
    );
    assert.equal(entry.iterative.hiddenCount, 2);
    const [ended, begun] = entry.iterative.progress.stages;
    assert.equal(
      ended.endedWith,
      and(named('shape', 60), named('integrity', 9), named('heat', 35))
    );
    const startsWith = IT('List.And', { first: named('shape', 60), last: named('integrity', 9) });
    assert.equal(begun.startsWith, startsWith);
  });

  test('a future step’s carried counters and the boundary verdict drop that step’s hidden ids', () => {
    const hideHeat = (run) =>
      (run.termsSnapshot.recipe.steps[1].iterative.hiddenCounterIds = ['heat']);
    const ahead = model('iterative-cards').iterative.progress.stages[1];
    const [shape, integrity] = [named('shape', 0), named('integrity', 12)];
    assert.equal(ahead.carriedWith, and(shape, integrity, named('heat', 40)));
    const hidden = model('iterative-cards', { mutate: hideHeat }).iterative;
    const carried = IT('List.And', { first: shape, last: integrity });
    assert.equal(hidden.progress.stages[1].carriedWith, carried);
    assert.deepEqual(hidden.progress.stages[1].carriedIds, ['shape', 'integrity']);
    assert.equal(hidden.progress.stages[0].carriedWith, '');
    const boundary = model('iterative-starting', { mutate: hideHeat }).iterative;
    const name = workpieceNames().step[1];
    const next = (counters) => IT('Verdict.NextCarries', { counters, index: 2, name });
    const kept = IT('List.And', { first: named('shape', 60), last: named('integrity', 9) });
    assert.equal(boundary.boundary.verdict.detail, next(kept));
    const counters = [
      { counterId: 'shape', label: 'Shape', value: 70 },
      { counterId: 'heat', label: 'Heat', value: 20 },
    ];
    const pressed = { ...hidden, boundary: null };
    const ended = { kind: 'success', resultGroupId: null };
    const verdict = iterativeStepEndVerdict(pressed, { stepEnd: ended, counters }, localize);
    assert.equal(
      verdict.detail,
      next(IT('Counter.Named', { counter: counters[0].label, value: 70 }))
    );
  });

  test('a redacted run keeps its cards, counters and sessions but no routes, goal or names', () => {
    const { iterative } = model('iterative-redacted');
    assert.equal(iterative.redacted, true);
    assert.equal(iterative.routes, null);
    assert.equal(iterative.goal, null);
    assert.deepEqual(
      iterative.progress.stages.map((stage) => stage.name),
      [IT('Step.Name', { index: 1 })]
    );
    const note = IT('Progress.NoteSingle', { counter: C('shape'), index: 1, n: 60, value: 10 });
    assert.deepEqual(
      [iterative.progress.note, Math.round(iterative.progress.percent)],
      [note, 17],
      'the progress keeps the goal’s counter and threshold, which the counter card already shows'
    );
    assert.ok(iterative.cards.length > 0 && iterative.counters.length > 0);
    assert.equal(iterative.attempts[0].check.text, IT('Ledger.CheckPrivate'));
  });

  test('a closed record takes its hidden counters from the live recipe, and none when it is gone', () => {
    const { active, history } = workpieceRuns('iterative-history');
    const read = (options) =>
      workpieceListing({ active: Object.values(active), history, ...options }).history.find(
        (entry) => entry.id === 'iw-run-failed'
      ).iterative;
    assert.deepEqual(
      read({}).counters.map((item) => item.counterId),
      ['shape', 'integrity', 'heat']
    );
    assert.equal(read({ viewer: WORKPIECE_GM }).counters.length, 4);
    const orphaned = read({ missing: ['iw-r-longsword'] });
    assert.deepEqual([orphaned.counters, orphaned.hiddenCount], [[], 0]);
    assert.equal(read({ missing: ['iw-r-longsword'], viewer: WORKPIECE_GM }).counters.length, 4);
  });
});

describe('the material reading', () => {
  test('a live run carries the cards’ judge, and a closed record none', () => {
    const live = model('iterative-cards').iterative;
    assert.equal(typeof live.materialJudge?.cover, 'function');
    assert.equal(live.usedMaterials, false);
    const record = model('iterative-record').iterative;
    assert.equal(record.materialJudge, null);
    assert.deepEqual(record.cards, []);
  });

  test('a card whose action uses no material draws none and still reads "No cost"', () => {
    const { cards } = model('iterative-single').iterative;
    const fitHilt = cards.find((entry) => entry.actionId === 'fitHilt');
    assert.deepEqual(fitHilt.materials, []);
    assert.equal(fitHilt.noCost, true);
  });

  test('an action whose only cost is a material never reads "No cost"', () => {
    const { cards } = model('iterative-single', {
      mutate: (run) =>
        editAction(run, 'fitHilt', (action) => {
          action.materials = [
            {
              id: 'pin',
              options: [
                {
                  id: 'iron',
                  quantity: 1,
                  match: { type: 'component', componentId: 'iw-iron-bar' },
                },
              ],
            },
          ];
        }),
    }).iterative;
    const fitHilt = cards.find((entry) => entry.actionId === 'fitHilt');
    assert.equal(fitHilt.materials.length, 1);
    assert.equal(fitHilt.noCost, false);
  });
});

describe('a step resting after its goal', () => {
  const span = (key, data = {}) =>
    localized(`FABRICATE.Admin.Manager.Recipe.Iterative.Preview.${key}`, data);
  const resting = (state = 'iterative-resting', options = {}) =>
    model(state, { iterative: state === 'iterative-resting' ? 'resting' : 'restDue', ...options });

  test('reads the pending rest as the author wrote it, with its set and duration', () => {
    const { rest } = resting().iterative;
    assert.deepEqual(rest, {
      readyAt: 1_209_600 + 18 * 3600,
      label: 'Tempering',
      description: 'Quenched, then left to temper.',
      duration: span('RestDayOne'),
      set: 'Tempered blank',
    });
  });

  test('shows a rest name exactly as authored, never lowercased', () => {
    const named = model('iterative-resting', {
      iterative: 'resting',
      mutate: (run) => {
        run.termsSnapshot.recipe.steps[0].iterative.rest.label = 'Slow TEMPERING';
      },
    });
    assert.equal(named.iterative.rest.label, 'Slow TEMPERING');
    assert.equal(named.iterative.progress.stages[0].rest.label, 'Slow TEMPERING');
  });

  test('names a rest with no name by the shipped resting status', () => {
    const unnamed = model('iterative-resting', {
      iterative: 'resting',
      mutate: (run) => {
        run.termsSnapshot.recipe.steps[0].iterative.rest.label = '';
      },
    });
    assert.equal(unnamed.iterative.rest.label, localized('FABRICATE.App.Journal.Status.resting'));
  });

  test('a redacted run names no rest description and no set', () => {
    const redacted = model('iterative-resting', { iterative: 'resting', hidden: ['iw-r-temper'] });
    assert.equal(redacted.redacted, true);
    assert.deepEqual([redacted.iterative.rest.description, redacted.iterative.rest.set], ['', '']);
    assert.equal(redacted.iterative.restHint, '');
    assert.ok(redacted.iterative.progress.stages.every((stage) => stage.rest === null));
  });

  test('every card reads the resting note and leaves the rest’s name and moment to the rest', () => {
    const { cards } = resting().iterative;
    assert.ok(cards.length > 0);
    for (const card of cards) {
      assert.deepEqual(
        [card.note, card.enabled, card.reason, 'restLabel' in card, 'availableAt' in card],
        ['resting', false, 'step-ended', false, false],
        card.actionId
      );
    }
    assert.equal(typeof card(model('iterative-waiting'), 'hammer').availableAt, 'number');
  });

  test('a rest that is due is still pending, until the GM’s client settles it', () => {
    const due = resting('iterative-rest-due').iterative;
    assert.equal(due.rest.readyAt < 1_209_600, true);
    assert.ok(due.cards.every((card) => card.note === 'resting'));
  });

  test('a settled rest leaves no rest, a boundary and the shipped ended note', () => {
    const rested = model('iterative-rested', { iterative: 'rested' }).iterative;
    assert.equal(rested.rest, null);
    assert.ok(rested.boundary !== null);
    assert.ok(rested.cards.every((card) => card.note === 'ended'));
  });

  test('a worked step whose goal ends in a rest states it in the hint', () => {
    const ahead = model('iterative-rest-ahead', { iterative: 'restAhead' }).iterative;
    assert.equal(ahead.rest, null);
    const data = { counter: C('shape'), duration: span('RestDayOne'), label: 'Tempering', n: 60 };
    assert.equal(ahead.restHint, IT('Workpiece.RestHint', data));
    assert.equal(model('iterative-cards').iterative.restHint, '', 'no rest, no hint');
  });

  test('every step whose config rests carries its rest for the frozen card', () => {
    const { stages } = resting().iterative.progress;
    assert.deepEqual(
      stages.map((stage) => stage.rest),
      [
        { label: 'Tempering', duration: span('RestDayOne') },
        { label: 'Cooling', duration: span('RestHourMany', { count: 2 }) },
      ]
    );
    assert.deepEqual(
      model('iterative-cards').iterative.progress.stages.map((stage) => stage.rest),
      [null, null]
    );
  });

  test('a closed record carries no rest, no hint and no supply', () => {
    const { iterative } = model('iterative-record');
    assert.deepEqual([iterative.rest, iterative.restHint, iterative.supply], [null, '', null]);
  });
});

describe('the supply a run carries', () => {
  test('names the system, its live policy and the actor’s own entry', () => {
    const { supply } = model('iterative-cards', { iterative: 'supply' }).iterative;
    assert.equal(supply.systemId, 'lab-ironworks');
    assert.equal(supply.systemName, 'Ironworks');
    assert.deepEqual(
      [supply.policy.readable, supply.policy.mode, supply.policy.period],
      [true, 'both', 8 * 3600]
    );
    assert.equal(supply.entry, undefined, 'the helper actor holds no entry, so it holds the start');
  });

  test('an unlimited world still carries its supply, for the chip to read', () => {
    const { supply } = model('iterative-cards').iterative;
    assert.equal(supply.policy.mode, 'none');
  });
});

describe('the check off in the run’s accepted terms', () => {
  const hammer = (state, options = {}) => card(model(state, options), 'hammer');
  const liveOff = (system) => {
    system.iterative = { ...system.iterative, check: { enabled: false, landingOutcomeId: null } };
  };

  test('drops the Check tag and its note from a rolling card, and the step fact reads No check', () => {
    assert.deepEqual(
      [hammer('iterative-cards').check, hammer('iterative-cards').note],
      [true, 'rolls']
    );
    const off = model('iterative-check-off');
    assert.deepEqual([card(off, 'hammer').check, card(off, 'hammer').note], [false, 'none']);
    assert.equal(off.iterative.progress.stages[0].check, IT('Card.NoCheck'));
  });

  test('follows the snapshot, never the live switch', () => {
    assert.equal(hammer('iterative-cards', { edit: liveOff }).check, true, 'live off, run on');
    assert.equal(hammer('iterative-check-off').check, false, 'live on, run off');
  });

  test('reads a landed session as No check with no outcome or value, beside a rolled one', () => {
    const { attempts } = model('iterative-check-off-landed').iterative;
    assert.deepEqual(
      [attempts[0].check.text, attempts[0].check.outcome, attempts[0].check.value],
      [IT('Card.NoCheck'), null, null]
    );
    assert.equal(model('iterative-list').iterative.attempts[2].check.text, checked('success', 14));
  });

  test('reads a rolling action’s unchecked attempt as no check, not a private roll', () => {
    const { attempts } = model('iterative-check-off-landed').iterative;
    assert.equal(attempts[0].check.private, false);
  });

  test('reads a rolling action’s attempt logged with no check as No check in a check-off run', () => {
    const uncheck = (node) => {
      if (node === null || typeof node !== 'object') return;
      if (node.actionId === 'hammer' && Object.hasOwn(node, 'check')) node.check = null;
      for (const child of Object.values(node)) uncheck(child);
    };
    const { attempts } = model('iterative-check-off-landed', { mutate: uncheck }).iterative;
    assert.deepEqual(
      [attempts[0].check.private, attempts[0].check.text],
      [false, IT('Card.NoCheck')]
    );
    const live = model('iterative-list', { mutate: uncheck }).iterative.attempts;
    assert.equal(live[2].check.private, true, 'a check-on run still reads it as a private roll');
  });

  test('titles a landed result by its action and session, never by an outcome', () => {
    const row = { action: 'Hammer', sessionNumber: 2, check: { outcome: 'Success', value: null } };
    const landed = resultNotice({ reason: 'no-check', row, fallback: {}, localize });
    const plain = { action: row.action, session: row.sessionNumber };
    assert.equal(landed.title, IT('Notice.ResultTitlePlain', plain));
    const rolled = resultNotice({ reason: 'check-passed', row, fallback: {}, localize });
    assert.equal(rolled.title, IT('Notice.ResultTitle', { ...plain, ...row.check }));
  });

  test('names the check formula with no recipe-wide DC on an iterative step', () => {
    const relative = {
      type: 'relative',
      rollFormula: '1d20',
      dc: 12,
      thresholdMode: 'meet',
      tiers: [{ id: 'hard', name: 'Hard', dc: 18 }],
      relativeOutcomes: [{ id: 'success', name: 'Success', success: true, dc: 0 }],
    };
    const edit = (system) => {
      system.craftingCheck.routed = relative;
    };
    const { iterative } = model('iterative-cards', { edit });
    assert.equal(iterative.progress.stages[0].check, '1d20');
  });
});

describe('the circumstance in the ledger, the sessions and the notice', () => {
  const HIT = { success: true, outcomeId: 'success', value: 14 };
  const press = (state, extra = {}) =>
    pressedModel(`iterative-circumstance-${state}`, { actionId: 'hammer', localize, ...extra });
  const newest = (run) => run.iterative.attempts[0];
  const outcomes = new Map([['success', 'Success']]);
  const read = (circumstance, evaluation, check = HIT) =>
    checkReading(check, {
      rolls: true,
      privately: false,
      outcomes,
      localize,
      circumstance,
      evaluation,
    });
  const noticeOf = (row) =>
    resultNotice({ reason: 'check-passed', row, fallback: {}, replayed: false, localize });
  const outcome = outcomes.get('success');
  const sum = (key, raw, circumstance) =>
    IT(`Ledger.${key}`, { bonus: 2, circumstance, outcome, raw, value: HIT.value });
  const beside = (circumstance, bonus) =>
    IT('Ledger.CheckCircumstance', { bonus, circumstance, outcome, value: HIT.value });
  const next = (label) => `${IT('Notice.ResultSaved')} ${IT('Circumstance.Next', { label })}`;

  test('the ledger states a bonus as the sum under sum/over, and a penalty with a minus', () => {
    const good = newest(press('ledger', { check: { ...HIT, circumstanceBonus: 2 } }));
    assert.equal(good.check.ledgerText, sum('CheckBonus', 12, good.circumstance.label));
    assert.equal(good.check.ledgerBonus, 2);
    const poor = newest(press('penalty', { check: { ...HIT, circumstanceBonus: -2 } }));
    assert.equal(poor.check.ledgerText, sum('CheckPenalty', 16, poor.circumstance.label));
  });

  test('the sessions table keeps the plain check, and names the circumstance worked in', () => {
    const row = newest(press('ledger', { check: { ...HIT, circumstanceBonus: 2 } }));
    assert.equal(
      row.check.text,
      checked('success', HIT.value),
      'the arithmetic stays in the ledger'
    );
    assert.deepEqual(row.circumstance, { id: 'good', label: 'Good' });
    assert.deepEqual(row.nextCircumstance, { id: 'normal', label: 'Normal' });
  });

  test('any evaluation but sum/over names the circumstance and its signed bonus', () => {
    const good = { label: 'Good', checkBonus: 2 };
    const poor = { label: 'Poor', checkBonus: -2 };
    const under = { product: 'sum', direction: 'under' };
    const count = { product: 'count', direction: 'over' };
    assert.equal(read(good, under).ledgerText, beside(good.label, '+2'));
    assert.equal(read(poor, under).ledgerText, beside(poor.label, '−2'));
    assert.equal(read(good, count).ledgerText, beside(good.label, '+2'));
    assert.equal(read(good, null).ledgerText, beside(good.label, '+2'), 'an unknown one too');
  });

  test('no bonus, a private roll or a landed check states none', () => {
    const zero = read({ label: 'Normal', checkBonus: 0 }, null);
    assert.deepEqual([zero.ledgerText, zero.ledgerBonus], [checked('success', HIT.value), 0]);
    const secret = read({ label: 'Good', checkBonus: 2 }, null, null);
    assert.equal(secret.private, true);
    assert.equal(secret.ledgerBonus, 0, 'a secret check (check nulled) states no bonus');
    assert.equal(secret.ledgerText, secret.text);
    const landed = read({ label: 'Good', checkBonus: 2 }, null, { ...HIT, landed: true });
    assert.equal(landed.ledgerBonus, 0);
  });

  test('the notice names the next session after a Crafting Session, a kept one included', () => {
    const row = newest(press('ledger', { check: HIT }));
    assert.equal(noticeOf(row).detail, next(row.nextCircumstance.label));
    assert.equal(noticeOf(row).hooks['data-iterative-next-circumstance'], 'normal');
    // Normal has no follower and the lab's die rolls 1, so the roll keeps Normal.
    const kept = newest(press('rolled', { check: HIT }));
    assert.deepEqual(kept.nextCircumstance, row.nextCircumstance);
    assert.equal(noticeOf(kept).detail, next(kept.nextCircumstance.label));
  });

  test('a free action or a terminal session names no next session', () => {
    const freeStoke = (run) => {
      run.termsSnapshot.iterative.actions.find((entry) => entry.id === 'stoke').usesSession = false;
    };
    const free = newest(press('ledger', { actionId: 'stoke', mutate: freeStoke }));
    assert.equal(free.sessionNumber, null, 'a free action');
    assert.deepEqual(free.circumstance, { id: 'good', label: 'Good' });
    assert.equal(free.nextCircumstance, null);
    const quiet = noticeOf(free);
    assert.equal(quiet.detail, IT('Notice.ResultSaved'));
    assert.ok(!quiet.hooks, 'and carries no hook');
    const nearDone = (run) => {
      const state = run.steps[0].iterative;
      state.counters = state.counters.map((row) =>
        row.counterId === 'shape' ? { ...row, value: 55 } : row
      );
    };
    const terminal = press('ledger', { check: HIT, mutate: nearDone });
    const last = terminal.iterative.attempts[0];
    assert.equal(terminal.iterative.boundary?.stepIndex, 0, 'the Hammer ended the step');
    assert.equal(last.nextCircumstance, null);
    assert.equal(noticeOf(last).detail, IT('Notice.ResultSaved'));
  });

  test('a closed record keeps each session’s circumstance from its archived labels', () => {
    const record = press('ledger', { check: { ...HIT, circumstanceBonus: 2 }, archive: true });
    assert.equal(record.status, 'failed');
    assert.deepEqual(newest(record).circumstance, { id: 'good', label: 'Good' });
  });

  test('a record grades its ledger by its own accepted check, never the system’s current one', () => {
    const under = (system) => {
      system.craftingCheck.routed.evaluation = { product: 'sum', direction: 'under' };
    };
    const bonus = { check: { ...HIT, circumstanceBonus: 2 }, archive: true, edit: under };
    const archived = newest(press('ledger', bonus));
    const { label } = archived.circumstance;
    assert.equal(archived.check.ledgerText, beside(label, '+2'), 'archived terms: unknown');
    const kept = (run) => {
      run.termsSnapshot = { craftingCheck: { enabled: true, routed: { evaluation: {} } } };
    };
    const graded = newest(press('ledger', { ...bonus, afterArchive: kept }));
    assert.equal(graded.check.ledgerText, sum('CheckBonus', 12, label), 'its own sum/over check');
  });

  test('a circumstance deleted from the run’s terms is named by its id, its bonus still stated', () => {
    const drop = (run) => {
      run.termsSnapshot.iterative.circumstances.list = [];
    };
    const row = newest(
      press('ledger', { check: { ...HIT, circumstanceBonus: 2 }, afterPress: drop })
    );
    assert.deepEqual(row.circumstance, { id: 'good', label: 'good' });
    assert.equal(row.check.ledgerBonus, 2);
    assert.equal(row.check.ledgerText, sum('CheckBonus', 12, row.circumstance.id));
    assert.equal(noticeOf(row).detail, next(row.nextCircumstance.id));
  });
});

describe('the notice a press leaves', () => {
  const pair = ({ title, detail }) => [title, detail];

  test('a stale press names the action taken first, and a bought one states its spend', () => {
    const { hammer: action, stoke } = workpieceNames().action;
    const stale = (other, boughtDice) =>
      pair(staleNotice({ action, other, result: { boughtDice }, localize }));
    const spent = localized('FABRICATE.App.RollPrompt.AdditionalDice.SpentUnlabelled');
    const title = IT('Notice.StaleTitle');
    const read = (key, other) => IT(`Notice.${key}`, { action, other });
    assert.deepEqual(stale(stoke, 0), [title, read('StaleDetail', stoke)]);
    assert.deepEqual(stale(null, 0), [title, read('StaleDetailAlone', null)]);
    assert.deepEqual(stale(stoke, 2), [title, `${read('StaleDetailBought', stoke)} ${spent}`]);
    assert.deepEqual(stale(null, 2), [title, `${read('StaleDetailAloneBought', null)} ${spent}`]);
  });

  test('an unanswered press says nothing is known to be spent', () => {
    const { reason, ...notice } = unansweredNotice('timeout', localize);
    const timeout = localized('FABRICATE.App.Journal.Reason.CommandTimeout');
    assert.deepEqual([reason, ...pair(notice)], ['timeout', IT('Notice.UnansweredTitle'), timeout]);
  });

  test('a resumed piece names the next session, and a free one none', () => {
    const { iterative } = model('iterative-list');
    const title = IT('Notice.ResumeTitle');
    const resume = (nextSession) => pair(resumeNotice({ ...iterative, nextSession }, localize));
    assert.deepEqual(resume(4), [title, IT('Notice.ResumeDetail', { session: 4 })]);
    assert.deepEqual(resume(null), [title, IT('Notice.ResumeDetailFree')]);
  });

  test('a started step lists its counters, or keeps the bare detail beside a split sentence', () => {
    const { iterative } = model('iterative-step-started');
    const title = IT('Notice.StartedTitle', { index: 1 });
    const counters = and(...iterative.startedWith.map((row) => row.text));
    const listed = startedNotice(iterative, localize);
    assert.deepEqual(pair(listed), [title, IT('Notice.StartedDetail', { counters, index: 1 })]);
    const bare = [title, IT('Notice.StartedDetailBare')];
    const parts = startedNotice(model('iterative-step-started-rules').iterative, localize);
    assert.deepEqual([...pair(parts), Boolean(parts.started)], [...bare, true]);
    const none = startedNotice({ ...iterative, startedWith: [] }, localize);
    assert.deepEqual([...pair(none), 'started' in none], [...bare, false]);
  });

  test('a result states its status sentences after the saved line, and a failure its effect', () => {
    const [row] = model('iterative-statuses-then', { iterative: 'statuses' }).iterative.attempts;
    const notice = resultNotice({ reason: 'check-passed', row, fallback: {}, localize });
    assert.equal(notice.detail, [IT('Notice.ResultSaved'), ...row.statusSentences].join(' '));
    assert.deepEqual(notice.hooks, { 'data-iterative-status-sentences': '' });
    const quiet = { ...row, statusSentences: [] };
    const failed = (changed) =>
      resultNotice({ reason: 'check-failed', row: { ...quiet, changed }, fallback: {}, localize });
    assert.equal(failed([]).detail, IT('Notice.ResultFailed'));
    assert.equal(failed(row.changed).detail, IT('Notice.ResultFailedEffect'));
  });
});
