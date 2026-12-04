/**
 * The Workpiece step card's pure reads (issue 3011, D-5), pinned as literal results under a
 * `localize` that echoes each key with its data, so a changed key, datum or branch fails here.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  frozenFacts,
  frozenIo,
  frozenNote,
  journalYield,
  stepHeading,
  stepView,
} from '../../src/ui/presenters/iterative/workpieceStepCard.js';
import { presentStage } from '../../src/ui/svelte/apps/journal/historyPresentation.js';
import { quantityText } from '../../src/ui/svelte/apps/journal/runDetailPresentation.js';
import { formatAuthoredDuration } from '../../src/ui/svelte/util/formatDuration.js';

const J = 'FABRICATE.App.Journal.';
const S = `${J}Iterative.Step.`;
const localize = (key, data) => (data === undefined ? key : `${key}${JSON.stringify(data)}`);

const formats = Object.freeze({
  duration: formatAuthoredDuration,
  stageEvidence: presentStage,
  quantity: quantityText,
});
const facts = (args) => frozenFacts({ ...args, localize, formats });
const io = (args) => frozenIo({ ...args, localize, formats });
const yielded = (item) => journalYield(item, localize, formats);

const heading = (stage, view, rest = null) => stepHeading(stage, view, localize, rest);
const tag = (label, tone) => ({ label, tone });

describe('stepView', () => {
  it('is live at the focus step, past before it and future after it', () => {
    assert.deepEqual([stepView(2, 2), stepView(2, 1), stepView(2, 3)], ['live', 'past', 'future']);
  });
});

describe('stepHeading', () => {
  it('tags a future step not reached and says when it starts', () => {
    assert.deepEqual(heading({ index: 3 }, 'future'), {
      tag: tag(`${S}TagNotReached`, 'neutral'),
      sub: `${S}StartsAfter{"index":3}`,
    });
  });

  it('tags a past step done, naming its set or the step it carried into', () => {
    assert.deepEqual(heading({ index: 0, set: 'Tempering' }, 'past'), {
      tag: tag(`${S}TagDone`, 'positive'),
      sub: `${S}SucceededSet{"set":"Tempering"}`,
    });
    assert.deepEqual(heading({ index: 0 }, 'past'), {
      tag: tag(`${S}TagDone`, 'positive'),
      sub: `${S}Carried{"index":2}`,
    });
  });

  it('tags a resting live step by the rest label, due or counting its sessions', () => {
    const rest = { label: 'Cooling', due: false, when: 'in 1 day' };
    assert.deepEqual(heading({ sessions: 2 }, 'live', { ...rest, due: true }), {
      tag: tag('Cooling', 'info'),
      sub: `${J}Status.restOver{"label":"Cooling"}`,
    });
    assert.equal(
      heading({ sessions: 1 }, 'live', rest).sub,
      `${S}RestingOne{"n":1,"label":"Cooling","when":"in 1 day"}`
    );
    assert.equal(
      heading({ sessions: 3 }, 'live', rest).sub,
      `${S}RestingMany{"n":3,"label":"Cooling","when":"in 1 day"}`
    );
  });

  it('tags a succeeded or failed live step, singular for one session', () => {
    const cases = [
      [
        { sessions: 1, status: 'succeeded' },
        tag(`${S}TagSucceeded`, 'positive'),
        'SucceededOne',
        1,
      ],
      [
        { sessions: 2, status: 'succeeded' },
        tag(`${S}TagSucceeded`, 'positive'),
        'SucceededMany',
        2,
      ],
      [{ sessions: 1, status: 'failed' }, tag(`${S}TagFailed`, 'danger'), 'FailedOne', 1],
      [{ sessions: 4, status: 'failed' }, tag(`${S}TagFailed`, 'danger'), 'FailedMany', 4],
    ];
    for (const [stage, expectedTag, key, n] of cases) {
      assert.deepEqual(heading(stage, 'live'), { tag: expectedTag, sub: `${S}${key}{"n":${n}}` });
    }
  });

  it('tags any other live step working', () => {
    assert.deepEqual(heading({ sessions: 1, status: 'open' }, 'live'), {
      tag: tag(`${S}TagWorking`, 'accent'),
      sub: `${S}InProgressOne{"n":1}`,
    });
    assert.deepEqual(heading({ sessions: 5 }, 'live'), {
      tag: tag(`${S}TagWorking`, 'accent'),
      sub: `${S}InProgressMany{"n":5}`,
    });
  });
});

describe('frozenFacts', () => {
  const stage = {
    index: 1,
    set: 'Tempering',
    check: 'Smithing DC 12',
    doneWhen: 'Heat >= 3',
    failsWhen: 'Heat > 9',
    rest: { label: 'Cooling', description: 'd', duration: '1 day' },
    startsWith: 'Heat 1',
    carriedWith: 'Heat 2',
  };
  const fact = (id, label, value, icon = '') => ({ id, icon, label, value });
  const rule = [
    fact('check', `${J}StepDetails.Check`, 'Smithing DC 12'),
    fact('done', `${S}DoneWhen`, 'Heat >= 3'),
    fact('fails', `${S}FailsWhen`, 'Heat > 9'),
    fact(
      'rest',
      `${S}ThenRests`,
      `${S}RestValue{"label":"Cooling","description":"d","duration":"1 day"}`
    ),
  ];

  it('lists a past card time, check, rules and how it ended', () => {
    const past = heading(stage, 'past');
    const rows = facts({
      stage,
      runStep: { detail: { requiredSeconds: 7200 } },
      view: 'past',
      heading: past,
    });
    assert.deepEqual(rows, [
      fact(
        'time',
        `${J}StepDetails.RequiresTime`,
        `${J}Duration.HourMany{"count":2}`,
        'fas fa-clock'
      ),
      ...rule,
      fact('ended', `${S}Ended`, `${S}SucceededSet{"set":"Tempering"}`),
    ]);
  });

  it('ends a past card without a set on the step it carried into', () => {
    const rows = facts({ stage: { index: 1 }, runStep: {}, view: 'past', heading: { sub: 'x' } });
    assert.deepEqual(rows, [fact('ended', `${S}Ended`, `${S}EndedCarried{"index":3}`)]);
  });

  it('lists a future card without a time row unless seconds are positive, ending on what it starts with', () => {
    const rows = (seconds) =>
      facts({
        stage,
        runStep: { detail: { requiredSeconds: seconds } },
        view: 'future',
        heading: {},
      });
    assert.deepEqual(rows(0), [...rule, fact('starts', `${S}StartsWith`, 'Heat 1')]);
    assert.equal(rows(90)[0].id, 'time');
    const carried = facts({
      stage: { carriedWith: 'Heat 2' },
      runStep: {},
      view: 'future',
      heading: {},
    });
    assert.deepEqual(carried, [fact('starts', `${S}StartsWith`, 'Heat 2')]);
  });
});

describe('frozenIo', () => {
  const noted = `${J}History.NotRecorded`;
  const quantity = (n) => `${J}Quantity{"n":${n}}`;

  it('draws a past card from its recorded evidence', () => {
    const runStep = {
      stepName: 'Forge',
      consumedIngredients: [{ name: 'Iron', quantity: 2 }],
      createdResults: [{ name: 'Blade', quantity: 1 }],
      usedTools: [{ name: 'Hammer' }],
    };
    const groups = io({ stage: {}, runStep, view: 'past' });
    assert.deepEqual(
      groups.map(({ kind, label, items, emptyText }) => ({
        kind,
        label,
        names: items.map((item) => item.name),
        emptyText,
      })),
      [
        { kind: 'consumed', label: `${J}History.Consumed`, names: ['Iron'], emptyText: noted },
        { kind: 'produced', label: `${J}History.Produced`, names: ['Blade'], emptyText: noted },
        { kind: 'tools', label: `${J}History.ToolsUsed`, names: ['Hammer'], emptyText: noted },
      ]
    );
    assert.equal(groups[0].items[0].label, `Iron · ${quantity(2)}`);
    assert.equal(groups[2].items[0].icon, 'fas fa-hammer');
  });

  it('draws a future card from its routes, naming a one-of yield, and drops empty groups', () => {
    const runStep = {
      detail: { tools: [{ id: 't1', name: 'Hammer' }] },
      inputPreview: {
        routes: [
          {
            groups: [
              {
                options: [
                  { id: 'o1', name: 'Iron', need: 2 },
                  { id: 'o2', name: 'Steel', need: null },
                ],
              },
              { options: [] },
            ],
          },
        ],
      },
    };
    const produces = (groups) => ({ groups, items: [{ id: 'p1', name: 'Blade', quantity: 1 }] });
    assert.deepEqual(io({ stage: { produces: produces(2) }, runStep, view: 'future' }), [
      {
        kind: 'consumed',
        label: `${J}History.WillConsume`,
        items: [
          { id: 'o1', name: 'Iron', need: 2, quantityText: quantity(2) },
          { id: 'o2', name: 'Steel', need: null, quantityText: noted },
        ],
        emptyText: noted,
      },
      {
        kind: 'produced',
        label: `${S}WillProduceOne`,
        items: [{ id: 'p1', name: 'Blade', quantity: 1, quantityText: quantity(1) }],
        emptyText: noted,
      },
      {
        kind: 'tools',
        label: `${J}StepDetails.RequiredTools`,
        items: [{ icon: 'fas fa-hammer', id: 't1', name: 'Hammer' }],
        emptyText: noted,
      },
    ]);
    const single = io({ stage: { produces: produces(1) }, runStep: {}, view: 'future' });
    assert.deepEqual(
      single.map(({ kind, label }) => ({ kind, label })),
      [{ kind: 'produced', label: `${J}History.WillProduce` }]
    );
    assert.deepEqual(io({ stage: {}, runStep: {}, view: 'future' }), []);
  });
});

describe('journalYield and frozenNote', () => {
  it('shapes a route yield with its recorded quantity, or not recorded', () => {
    assert.deepEqual(yielded({ id: 'y', name: 'Blade', img: 'a.png', quantity: 3 }), {
      id: 'y',
      name: 'Blade',
      art: 'a.png',
      quantity: `${J}Quantity{"n":3}`,
    });
    assert.deepEqual(yielded({ id: 'y', quantity: 'x' }), {
      id: 'y',
      name: '',
      art: '',
      quantity: `${J}History.NotRecorded`,
    });
  });

  it('names the past and future notes', () => {
    assert.deepEqual(
      [frozenNote('past', localize), frozenNote('future', localize)],
      [`${J}History.PastNote`, `${J}History.FutureNote`]
    );
  });
});
