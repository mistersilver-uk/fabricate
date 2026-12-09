// ratchet-exempt(file-size): the starting-inputs cases drive the Workpiece view through this file's own run builders and `mount`/`click` fakes, which no sibling shares; moving them out first needs those fakes in a helper
// Mounted coverage for the Workpiece view: an active iterative run's
// detail, built from the lab's real `workpiece` runs by the real `RunJournalBuilder`, acted on
// through its own controls against a journal whose iterative store is a recording fake.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { VIEW_LAB_CASES } from '../../scripts/lib/viewLabCases.js';
import { materialJudge } from '../../src/ui/presenters/iterative/iterativeMaterialStock.js';
import {
  busyNotice,
  refusalNotice,
  resultNotice,
  resumeNotice,
  startedNotice,
  verdictNotice,
} from '../../src/ui/presenters/iterative/iterativeNotice.js';
import {
  WORKPIECE_GM,
  WORKPIECE_NOW,
  installWorkpieceEnv,
  workpieceActor,
  workpieceKeyedLocalize,
} from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { normalizedMarkup } from '../helpers/markupBaseline.js';
import { primaryButtons } from '../helpers/playerDetailHeaderAssertions.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import { workpieceCardRows } from '../helpers/workpieceCardFixtures.js';
import { journalFor, pressedModel, workpieceModel } from '../helpers/workpieceJournalFake.js';
import { makeGetFlag, seedFabricateFlag } from '../view-lab/world/labFlags.js';
import {
  ITERATIVE_SCENARIOS,
  iterativeFixtureCommand,
} from '../view-lab/world/labIterativeRuns.js';
import { seedSupplyEntries } from '../view-lab/world/labIterativeSupply.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-workpiece-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

const CALENDAR_DAY = { day: 4, hour: 9, minute: 30 };
const services = (extra = {}) => ({ getWorldTimeComponents: () => null, ...extra });
const mount = (run, journal = journalFor(run), extra = {}) =>
  harness.mount({ run, journal, services: services(extra) });
const query = (root, selector) => root.querySelector(selector);
const all = (root, selector) => [...root.querySelectorAll(selector)];
const card = (root, id) => query(root, `[data-iterative-action="${id}"]`);
const click = async (element) => {
  element.click();
  await harness.setProps({});
};
const before_ = (a, b) => Boolean(a.compareDocumentPosition(b) & 4);
const K = (key) => `FABRICATE.App.Journal.Iterative.${key}`;
const L = (key, data = null) => localized(K(key), data);
const J = (key, data = null) => localized(`FABRICATE.App.Journal.${key}`, data);
const REST_LABEL = 'Tempering';
const OVER = J('Status.restOver', { label: REST_LABEL });

let restoreI18n;
const installEnv = (options = {}) => {
  installWorkpieceEnv();
  restoreI18n = installKeyedI18n(options);
};
const teardown = (mounted = harness) => {
  restoreI18n?.();
  mounted.teardown();
};

describe('The Workpiece view', () => {
  before(async () => {
    await harness.setup();
    installEnv();
  });
  afterEach(() => harness.remount());
  after(() => teardown());

  describe('the inputs a step waiting to start takes', () => {
    /** The projected run, edited once projected: the projection is what the view reads. */
    const projected = (edit) => {
      const run = workpieceModel('iterative-starting');
      edit(run);
      return run;
    };
    const COPPER = 'Copper bar';
    /** A second source of the one requirement: copper, held, beside the iron the run already holds. */
    const withChoice = (run) => {
      const { selectionAvailability: availability } = run.currentStep;
      const iron = availability.choices[0].options[0];
      const copper = {
        ...iron,
        index: 1,
        id: 's1-g1:1',
        name: COPPER,
        held: 2,
        candidates: [
          {
            itemId: 'Item.copper',
            name: COPPER,
            img: null,
            held: 2,
            available: true,
            claimed: 0,
          },
        ],
      };
      availability.choices[0].options = [iron, copper];
      availability.requirements[0].option = iron;
    };

    it('are drawn above the progress, with the requirement and what is held', async () => {
      const run = workpieceModel('iterative-starting');
      const root = await mount(run);
      const inputs = query(root, '[data-iterative-start-inputs]');
      assert.ok(Boolean(inputs), 'the starting step’s requirements are drawn');
      assert.ok(
        before_(
          query(root, '[data-iterative-notice]') ?? query(root, '[data-player-detail-header]'),
          inputs
        ),
        'beneath the verdict and the controls'
      );
      assert.ok(before_(inputs, query(root, '[data-run-progress]')), 'and above the progress');
      assert.match(inputs.textContent, /Iron bar/);
      assert.ok(mentions(inputs.textContent, K('Begin.Inputs')));
    });

    it('are not drawn for a step that has started, or one that is only being worked', async () => {
      assert.ok(
        !query(await mount(workpieceModel('iterative-cards')), '[data-iterative-start-inputs]')
      );
    });

    it('are not drawn when the step takes nothing', async () => {
      const run = projected((target) => {
        target.currentStep.selectionAvailability.requirements = [];
      });
      assert.ok(!query(await mount(run), '[data-iterative-start-inputs]'));
    });

    it('name a requirement the character cannot meet', async () => {
      const run = projected((target) => {
        const { selectionAvailability: availability } = target.currentStep;
        const option = availability.requirements[0].option;
        option.held = 0;
        option.available = false;
        option.candidates = [];
        availability.choices[0].options[0] = option;
        availability.blocker = 'selectionRequired';
        availability.success = false;
      });
      const root = await mount(run);
      const slot = query(root, '[data-iterative-start-inputs] [data-slot-id]');
      assert.ok(Boolean(slot), 'the requirement is drawn');
      assert.equal(query(slot, '[data-slot-state]').getAttribute('data-slot-state'), 'short');
    });

    it('let the player pick which stock the step takes', async () => {
      const run = projected(withChoice);
      const journal = journalFor(run);
      const root = await mount(run, journal);
      await click(query(root, '[data-iterative-start-inputs] [data-slot-id="s1-g1"] button'));
      const copper = all(root, '[data-iterative-start-inputs] [data-choice-id]').find((node) =>
        node.textContent.includes(COPPER)
      );
      assert.ok(Boolean(copper), 'the other stock is offered');
      await click(copper);
      assert.equal(journal.calls.setSelection.length, 1);
      assert.equal(journal.calls.setSelection[0].ingredientOptionOverrides['s1-g1'].optionIndex, 1);
      assert.equal(
        journal.calls.setSelection[0].ingredientOptionOverrides['s1-g1'].heldItemId,
        'Item.copper'
      );
    });

    it('are read only while the run is not the player’s to select for', async () => {
      const run = projected((target) => {
        withChoice(target);
        target.actions.setSelection = false;
      });
      const root = await mount(run);
      assert.ok(Boolean(query(root, '[data-iterative-start-inputs]')), 'still drawn');
      const press = query(root, '[data-iterative-start-inputs] [data-slot-id="s1-g1"] button');
      assert.ok(press === null || press.disabled, 'but the choice cannot be opened');
    });

    describe('and the tools it needs', () => {
      const SD = 'FABRICATE.App.Journal.StepDetails.';
      const withTools = (tools) => (target) => {
        target.currentStep.detail = { ...target.currentStep.detail, tools };
      };
      const toolRows = (root) => [
        ...root.querySelectorAll(
          ':scope [data-iterative-start-inputs] [data-stage-io="tools"] [data-list-row]'
        ),
      ];

      it('say which the character holds and which they lack', async () => {
        const run = projected(
          withTools([
            { id: 't1', name: 'Hammer', available: true },
            { id: 't2', name: 'Tongs', available: false },
            { id: 't3', name: 'Anvil', available: false, needsRepair: true },
          ])
        );
        const root = await mount(run);
        const block = query(root, '[data-iterative-start-inputs] [data-stage-io="tools"]');
        assert.ok(mentions(block.textContent, `${SD}RequiredTools`), 'RequiredTools');
        const rows = toolRows(root);
        assert.equal(rows.length, 3);
        assert.ok(mentions(rows[0].textContent, `${SD}ToolAvailable`), 'ToolAvailable');
        assert.ok(mentions(rows[1].textContent, `${SD}ToolUnavailable`), 'ToolUnavailable');
        assert.ok(mentions(rows[2].textContent, `${SD}ToolRepair`), 'ToolRepair');
      });

      it('name each alternative of an any-one-of tool and whether it is held', async () => {
        const run = projected(
          withTools([
            {
              id: 't1',
              name: 'Striker',
              available: true,
              alternatives: [
                { name: 'Hammer', available: false },
                { name: 'Mallet', available: true },
              ],
            },
          ])
        );
        const root = await mount(run);
        const group = query(root, '[data-iterative-start-inputs] [data-stage-io-group]');
        const IO = 'FABRICATE.App.Crafting.Io.';
        assert.ok(mentions(group.textContent, `${IO}AnyOneOf`), 'AnyOneOf');
        const rows = [...group.querySelectorAll('[data-list-row]')];
        assert.deepEqual(
          rows.map((row) => /Hammer|Mallet/u.exec(row.textContent)[0]),
          ['Hammer', 'Mallet']
        );
        assert.ok(mentions(rows[0].textContent, `${IO}Missing`), 'Missing');
        assert.ok(mentions(rows[1].textContent, `${IO}Have`), 'Have');
      });

      it('draw the card for a step that needs only a tool', async () => {
        const run = projected((target) => {
          target.currentStep.selectionAvailability.requirements = [];
          withTools([{ id: 't1', name: 'Tongs', available: false }])(target);
        });
        const root = await mount(run);
        assert.ok(Boolean(query(root, '[data-iterative-start-inputs]')));
        assert.equal(toolRows(root).length, 1);
      });
    });
  });

  it('replaces the stages, time, yield and TIME/CHECK pair, in the specified order', async () => {
    const run = workpieceModel('iterative-resume');
    const notice = resumeNotice(run.iterative, workpieceKeyedLocalize);
    const root = await mount(run, journalFor(run, { notice }));
    const order = [
      '[data-player-detail-header]',
      '[data-iterative-notice="resume"]',
      '[data-run-progress]',
      '[data-stage-nav]',
      '[data-iterative-step-card]',
      '[data-iterative-sessions]',
      '[data-journal-this-run]',
      '[data-journal-guidance]',
    ].map((selector) => {
      const element = query(root, selector);
      assert.ok(Boolean(element), `${selector} is drawn`);
      return element;
    });
    for (const [index, element] of order.slice(1).entries()) {
      assert.ok(before_(order[index], element), `${index} precedes ${index + 1}`);
    }
    for (const gone of ['[data-journal-stages]', '[data-journal-summary]', '[data-time-remaining]'])
      assert.ok(!query(root, gone), `${gone} is not drawn for a workpiece`);
    assert.equal(
      query(root, '[data-journal-guidance]').textContent.trim(),
      localized('FABRICATE.App.Journal.WhatToExpect.Iterative')
    );
    const meta = query(root, '[data-player-detail-header]').textContent;
    assert.ok(meta.includes(localized(K('Meta.StepOf'), { count: 2, index: 1 })));
    assert.ok(meta.includes(localized(K('Meta.SessionNext'), { session: 4 })));
  });

  it('shows the idle state in the notice slot when no notice applies', async () => {
    const run = workpieceModel('iterative-resume');
    const root = await mount(run);
    const idle = query(root, '[data-workpiece] [data-iterative-idle]');
    assert.ok(Boolean(idle), 'the idle state is drawn');
    assert.ok(mentions(idle.textContent, K('Notice.Idle')));
    assert.ok(!query(root, '[data-iterative-notice]'), 'no notice beside it');
  });

  it('carries the workpiece hooks on the detail', async () => {
    const run = workpieceModel('iterative-cards');
    run.refundOnCancel = false;
    const root = await mount(run);
    const detail = query(root, '[data-workpiece]');
    assert.equal(detail.getAttribute('data-iterative-steps'), '2');
    assert.equal(detail.getAttribute('data-iterative-refund'), 'off');
    assert.equal(detail.getAttribute('data-iterative-viewer'), 'player');
    assert.equal(detail.getAttribute('data-iterative-redacted'), 'false');
    const enabled = run.iterative.cards.filter((entry) => entry.enabled).length;
    assert.equal(detail.getAttribute('data-iterative-enabled'), String(enabled));
  });

  it('offers neither a primary nor a pause while a step is worked', async () => {
    const run = workpieceModel('iterative-cards');
    const root = await mount(run);
    assert.equal(primaryButtons(root).length, 0, 'no primary');
    for (const action of ['primary', 'pause', 'resume', 'begin'])
      assert.ok(!query(root, `[data-run-action="${action}"]`), `no ${action} control`);
    assert.ok(Boolean(query(root, '[data-run-action="cancel-arm"]')), 'cancel stays');
  });

  it('states each card note and takes an attempt only from an enabled card', async () => {
    const run = workpieceModel('iterative-cards');
    const journal = journalFor(run);
    const root = await mount(run, journal);
    const notes = Object.fromEntries(
      all(root, '[data-iterative-action]').map((element) => [
        element.getAttribute('data-iterative-action'),
        element.getAttribute('data-iterative-card-note'),
      ])
    );
    assert.deepEqual(notes, {
      hammer: 'rolls',
      planish: 'cost',
      stoke: 'hazard',
      normalise: 'needs',
      fitHilt: 'setup',
    });
    assert.equal(card(root, 'hammer').getAttribute('data-iterative-card-state'), 'ready');
    assert.equal(card(root, 'planish').getAttribute('data-iterative-card-state'), 'disabled');
    // The Preview's `note`, `ariaLabel` and `effect` stay off the Workpiece's own card.
    const open = query(card(root, 'hammer'), '.fabricate-list-row-open');
    assert.equal(open.getAttribute('data-tooltip-text'), null);
    assert.equal(open.getAttribute('data-tooltip-class'), null);
    assert.ok(!query(card(root, 'hammer'), '.workpiece-action-effect, .workpiece-action-detail'));
    assert.equal(open.getAttribute('aria-label'), 'Hammer');
    assert.ok(query(card(root, 'hammer'), '[data-iterative-action] button, button').textContent);
    await click(query(card(root, 'planish'), 'button'));
    assert.deepEqual(journal.calls.takeAction, [], 'a disabled card takes nothing');
    await click(query(card(root, 'hammer'), 'button'));
    assert.deepEqual(journal.calls.takeAction, ['hammer']);
    assert.ok(
      card(root, 'planish').textContent.includes(
        L('Card.Short', { amount: 50, counter: 'Heat', value: 40 })
      )
    );
    assert.ok(
      Boolean(query(card(root, 'stoke'), '.manager-chip.is-danger.is-lit')),
      'a hazard is a lit danger chip'
    );
    assert.ok(!mentions(card(root, 'fitHilt').textContent, K('Card.NoCost')), 'a setup fault');
    assert.ok(Boolean(query(card(root, 'hammer'), '.fa-dice-d20')), 'the Check tag is drawn');
    const short = all(card(root, 'planish'), '.manager-chip.is-danger');
    assert.deepEqual(
      short.map((chip) => chip.textContent.trim()),
      [L('Chip.Subtract', { amount: 50, counter: 'Heat' })]
    );
    assert.equal(all(card(root, 'hammer'), '.manager-chip.is-danger').length, 0);
    const ink = (id) => query(card(root, id), '.workpiece-action-note').classList;
    assert.ok(ink('planish').contains('is-danger') && ink('stoke').contains('is-danger'));
    assert.ok(ink('hammer').contains('is-muted'));
    harness.remount();
    const single = await mount(workpieceModel('iterative-single'));
    assert.ok(mentions(card(single, 'fitHilt').textContent, K('Card.NoCost')));
  });

  it('marks the pressed card busy and disables every other card and the cancel control', async () => {
    const run = workpieceModel('iterative-cards');
    const pressed = { runKey: run.key, actionId: 'hammer', sessionNumber: 2 };
    const root = await mount(run, journalFor(run, { pressed, busy: true }));
    const hammer = card(root, 'hammer');
    assert.equal(hammer.getAttribute('data-iterative-card-state'), 'busy');
    assert.equal(hammer.getAttribute('data-iterative-card-note'), 'working');
    assert.ok(query(hammer, '.workpiece-action-note').classList.contains('is-info'));
    assert.equal(query(hammer, 'button').getAttribute('aria-busy'), 'true');
    assert.ok(mentions(query(hammer, 'button').getAttribute('aria-label'), K('Card.Busy')));
    for (const id of ['planish', 'stoke', 'normalise', 'fitHilt'])
      assert.equal(card(root, id).getAttribute('data-iterative-card-state'), 'disabled', id);
    assert.ok(query(root, '[data-run-action="cancel-arm"]').disabled, 'cancel is disabled');
    assert.ok(
      mentions(query(root, '[data-iterative-step-card]').textContent, K('Workpiece.Saving'))
    );
  });

  it('formats a waiting card through the world calendar', async () => {
    const run = workpieceModel('iterative-waiting');
    const asked = [];
    const root = await mount(run, journalFor(run), {
      getWorldTimeComponents: (time) => {
        asked.push(time);
        return { day: 3, hour: 4, minute: 5 };
      },
    });
    assert.equal(card(root, 'hammer').getAttribute('data-iterative-card-note'), 'waiting');
    const time = localized('FABRICATE.App.Journal.Time.DayWithClock', { day: 4, time: '04:05' });
    assert.ok(
      card(root, 'hammer').textContent.includes(L('Card.Waiting', { time })),
      card(root, 'hammer').textContent
    );
    assert.ok(asked.length > 0, 'the calendar was asked for the card time');
  });

  it('marks one reached result while the step is worked, and none once it ends', async () => {
    const worked = await mount(workpieceModel('iterative-routes'));
    assert.equal(all(worked, '[data-outcome-reached]').length, 1);
    harness.remount();
    const boundary = workpieceModel('iterative-starting');
    const ended = await mount(boundary);
    assert.equal(all(ended, '[data-outcome-reached]').length, 0);
    assert.equal(card(ended, 'hammer').getAttribute('data-iterative-card-note'), 'ended');
  });

  it('draws each route tier with its title, band and failure mark, and each yield with its art and quantity', async () => {
    const root = await mount(workpieceModel('iterative-routes'));
    const tiers = all(root, '[data-outcome-tier]');
    const rule = L('Rule.Counter', { counter: 'Integrity', op: '≥', value: 8 });
    const one = localized('FABRICATE.App.Journal.Quantity', { n: 1 });
    assert.deepEqual(
      tiers.map((tier) => [
        tier.getAttribute('data-outcome-tier'),
        tier.getAttribute('title'),
        tier.classList.contains('is-failure'),
        query(tier, '[data-outcome-band]')?.textContent ?? null,
      ]),
      [
        [
          'iw-edge-fine',
          L('Route.Now', { title: L('Route.OnSuccessWhen', { rule }) }),
          false,
          rule,
        ],
        ['iw-edge-plain', L('Route.OnSuccess'), false, null],
        ['iw-edge-slag', L('Route.OnFailure'), true, null],
      ]
    );
    assert.deepEqual(
      tiers.map((tier) =>
        all(tier, '[data-outcome-yield]').map((yielded) => [
          query(yielded, '.fab-outcome-yield-name').textContent,
          query(yielded, '.fab-outcome-yield-quantity').textContent,
          query(yielded, 'img')?.getAttribute('src'),
        ])
      ),
      [
        [['Longsword', one, '/@foundry-chrome/icons/weapons/swords/sword-guard-worn.webp']],
        [['Blade blank', one, '/@foundry-chrome/icons/commodities/metal/ingot-worn-iron.webp']],
        [['Slag', one, '/@foundry-chrome/icons/commodities/metal/ingot-worn-iron.webp']],
      ]
    );
  });

  it('offers "Start step N" as the one primary at a boundary, and begins through the store', async () => {
    const run = workpieceModel('iterative-starting');
    const verdict = verdictNotice(run.iterative.boundary.verdict);
    const journal = journalFor(run, { notice: verdict });
    const root = await mount(run, journal);
    const primaries = primaryButtons(root);
    assert.equal(primaries.length, 1, 'one primary');
    assert.equal(primaries[0].getAttribute('data-run-action'), 'begin');
    assert.ok(mentions(primaries[0].textContent, K('Begin.Label')));
    assert.ok(Boolean(query(root, '[data-iterative-notice="verdict"]')));
    await click(primaries[0]);
    assert.deepEqual(journal.calls.beginStep, [run.id]);
  });

  it('words the cancel prompt by the refund setting and the step count', async () => {
    const cases = [
      ['iterative-cancel', false, 'Cancel.StopStep', { index: 1 }],
      ['iterative-cancel', true, 'Cancel.StopStepRefund', { index: 1 }],
      ['iterative-single', false, 'Cancel.StopPiece'],
      ['iterative-single', true, 'Cancel.StopPieceRefund'],
    ];
    for (const [state, refund, key, data] of cases) {
      const run = workpieceModel(state);
      run.refundOnCancel = refund;
      const root = await mount(run);
      assert.equal(
        query(root, '[data-run-action="cancel-arm"]').getAttribute('aria-label'),
        L('Cancel.Aria')
      );
      await click(query(root, '[data-run-action="cancel-arm"]'));
      const prompt = query(root, '[data-run-cancel-prompt]').textContent;
      assert.ok(prompt.startsWith(L(key, data)), key);
      harness.remount();
    }
  });

  it('names the step about to start in the cancel prompt at a boundary', async () => {
    const run = workpieceModel('iterative-starting');
    run.refundOnCancel = false;
    const root = await mount(run);
    await click(query(root, '[data-run-action="cancel-arm"]'));
    const prompt = query(root, '[data-run-cancel-prompt]').textContent;
    assert.ok(prompt.startsWith(L('Cancel.StopStep', { index: 2 })), prompt);
  });

  it('browses a past and a future step without changing the worked one', async () => {
    const run = workpieceModel('iterative-past-step');
    const root = await mount(run);
    assert.ok(
      Boolean(query(root, '[data-iterative-step-card="1"][data-iterative-step-view="live"]'))
    );
    await click(query(root, '[data-stage-nav-index="0"]'));
    const past = query(root, '[data-iterative-step-card="0"][data-iterative-step-view="past"]');
    assert.ok(Boolean(past), 'the past step is frozen');
    assert.ok(
      query(past, '[data-stage-fact="ended"]').textContent.includes(
        L('Step.EndedCarried', { index: 2 })
      ),
      'it says how it ended'
    );
    assert.ok(!query(past, '[data-iterative-action]'), 'a frozen step has no cards');
    await click(query(root, '[data-stage-nav-return]'));
    assert.ok(
      Boolean(query(root, '[data-iterative-step-card="1"][data-iterative-step-view="live"]'))
    );

    harness.remount();
    const later = workpieceModel('iterative-future-step');
    const ahead = await mount(later);
    await click(query(ahead, '[data-stage-nav-index="1"]'));
    const future = query(
      ahead,
      '[data-iterative-step-card="1"][data-iterative-step-view="future"]'
    );
    assert.ok(Boolean(future));
    const carried = later.iterative.progress.stages[1].carriedWith;
    assert.ok(carried && query(future, '[data-stage-fact="starts"]').textContent.includes(carried));
    const taken = query(future, '[data-stage-io="consumed"]');
    assert.ok(Boolean(taken), 'it lists what it takes');
    const quantity = (text) => text.replaceAll(/\s+/gu, ' ');
    const one = localized('FABRICATE.App.Journal.Quantity', { n: 1 });
    assert.ok(
      quantity(taken.textContent).includes(`Iron bar ${one}`),
      'a future input reads its quantity, not a duration'
    );
    const produced = query(future, '[data-stage-io="produced"]');
    assert.ok(mentions(produced.textContent, K('Step.WillProduceOne')));
    assert.match(produced.textContent, /Longsword/);
    assert.ok(
      quantity(produced.textContent).includes(`Longsword ${one}`),
      'a future yield reads its quantity, not a duration'
    );
    assert.doesNotMatch(produced.textContent, /Slag/, 'what failure leaves is not produced');
  });

  it('formats a past step’s time as its duration and its evidence items as their quantity', async () => {
    const run = workpieceModel('iterative-past-step', {
      mutate: (entry) => {
        entry.steps[0].timeGate = { requiredSeconds: 7200 };
      },
    });
    const root = await mount(run);
    await click(query(root, '[data-stage-nav-index="0"]'));
    const past = query(root, '[data-iterative-step-card="0"][data-iterative-step-view="past"]');
    const time = query(past, '[data-stage-fact="time"]')
      .textContent.replaceAll(/\s+/gu, ' ')
      .trim();
    assert.equal(
      time,
      `${localized('FABRICATE.App.Journal.StepDetails.RequiresTime')} ${localized('FABRICATE.App.Journal.Duration.HourMany', { count: 2 })}`,
      'two hours is one formatted duration, not a quantity'
    );
    const consumed = query(past, '[data-stage-io="consumed"]').textContent;
    assert.ok(
      consumed.includes(localized('FABRICATE.App.Journal.Quantity', { n: 1 })),
      'a past evidence item reads its quantity (presentStage)'
    );
  });

  it('reads the check off as no Check tag, a plainly titled landed result and a No check session', async () => {
    const run = workpieceModel('iterative-check-off-landed');
    const row = run.iterative.attempts[0];
    const reason = 'no-check';
    const notice = resultNotice({
      reason,
      row,
      fallback: {},
      replayed: false,
      localize: workpieceKeyedLocalize,
    });
    const root = await mount(run, journalFor(run, { notice }));
    const hammer = card(root, 'hammer');
    assert.equal(hammer.getAttribute('data-iterative-card-note'), 'none');
    assert.ok(!mentions(hammer.textContent, K('Card.CheckTag')), 'no Check tag on the card');
    const result = query(
      root,
      '[data-iterative-notice="result"][data-iterative-result="no-check"]'
    );
    assert.ok(Boolean(result), 'the landed notice carries its own hook');
    assert.ok(
      mentions(result.textContent, K('Notice.ResultTitlePlain')),
      'its title is the plain one'
    );
    assert.ok(!mentions(result.textContent, K('Notice.ResultTitle')), 'its title names no outcome');
    const check = query(root, '[data-iterative-session-check="none"]');
    assert.equal(check.textContent.trim(), L('Card.NoCheck'));
    assert.ok(!query(root, '[data-iterative-session-check="checked"]'));
  });

  it('keeps the Check tag and a rolled session while the run’s terms have the check on', async () => {
    const root = await mount(workpieceModel('iterative-cards'));
    assert.ok(mentions(card(root, 'hammer').textContent, K('Card.CheckTag')), 'the Check tag');
    const sessions = await mount(workpieceModel('iterative-result'));
    assert.ok(Boolean(query(sessions, '[data-iterative-session-check="checked"]')));
  });

  it('reads a frozen step’s Check fact as No check while the terms’ check is off, else the formula', async () => {
    const fact = async (mutate) => {
      const later = workpieceModel('iterative-future-step', { mutate });
      const ahead = await mount(later);
      await click(query(ahead, '[data-stage-nav-index="1"]'));
      const text = query(ahead, '[data-stage-fact="check"]').textContent;
      harness.remount();
      return text;
    };
    const off = (run) => {
      run.termsSnapshot.iterative.check = { enabled: false };
    };
    assert.ok(mentions(await fact(off), K('Card.NoCheck')));
    assert.match(await fact(() => {}), /1d20/);
  });

  it('draws a single step with no browser and no number', async () => {
    const root = await mount(workpieceModel('iterative-single'));
    assert.ok(!query(root, '[data-stage-nav]'));
    assert.ok(!query(root, '.fab-stage-card-number'));
    assert.equal(query(root, '[data-workpiece]').getAttribute('data-iterative-steps'), '1');
  });

  it('draws a redacted run with no results, step heading or browser', async () => {
    const run = workpieceModel('iterative-redacted', { hidden: ['iw-r-veiled'] });
    const root = await mount(run);
    assert.equal(query(root, '[data-workpiece]').getAttribute('data-iterative-redacted'), 'true');
    for (const gone of ['[data-outcome-ladder]', '.fab-stage-card-heading', '[data-stage-nav]'])
      assert.ok(!query(root, gone), `${gone} is not drawn`);
    assert.ok(all(root, '[data-iterative-action]').length > 0, 'the cards stay');
    assert.ok(all(root, '[data-iterative-counter]').length > 0, 'the counters stay');
    assert.deepEqual(
      all(root, '[data-iterative-session-check]').map((chip) =>
        chip.getAttribute('data-iterative-session-check')
      ),
      ['private'],
      'a privately rolled session reads private'
    );
    harness.remount();
    // A redacted run of several steps keeps its progress but draws no browser either.
    const steps = await mount(workpieceModel('iterative-resume', { hidden: ['iw-r-longsword'] }));
    assert.equal(query(steps, '[data-workpiece]').getAttribute('data-iterative-steps'), '2');
    assert.ok(Boolean(query(steps, '[data-run-progress]')), 'progress stays');
    for (const gone of ['[data-outcome-ladder]', '.fab-stage-card-heading', '[data-stage-nav]'])
      assert.ok(!query(steps, gone), `${gone} is not drawn on a redacted run of several steps`);
  });

  it('marks a hidden counter for the GM and hides it from a player', async () => {
    const player = await mount(workpieceModel('iterative-gm'));
    assert.ok(!player.innerHTML.includes('Qzx-Hidden-Fit'), 'a player is never handed it');
    harness.remount();
    const gm = await mount(workpieceModel('iterative-gm', { viewer: WORKPIECE_GM }));
    const hidden = query(gm, '[data-iterative-counter="qzxHidden"]');
    assert.ok(Boolean(hidden), 'the GM sees it');
    assert.ok(mentions(hidden.textContent, K('Counter.Hidden')));
    assert.equal(query(gm, '[data-workpiece]').getAttribute('data-iterative-viewer'), 'gm');
  });

  it('renders a result notice with its ledger, and a verdict with its yields', async () => {
    const run = workpieceModel('iterative-result');
    const row = run.iterative.attempts[0];
    const notice = resultNotice({
      reason: 'check-passed',
      row,
      fallback: { action: row.action, session: row.sessionNumber },
      replayed: false,
      localize: workpieceKeyedLocalize,
    });
    const root = await mount(run, journalFor(run, { notice }));
    const ledger = query(root, '[data-iterative-notice="result"] [data-iterative-ledger]');
    assert.ok(Boolean(ledger), 'the ledger is the notice evidence');
    const rows = all(ledger, '[data-journal-fact]');
    assert.equal(rows.length, 3);
    assert.ok(
      rows[1].textContent.includes(L('Chip.Subtract', { amount: 2, counter: 'Integrity' }))
    );
    assert.ok(all(rows[1], '.manager-chip.is-danger').length > 0, 'paid chips are danger');
    assert.ok(all(rows[2], '.manager-chip.is-positive').length > 0, 'changed chips are positive');
    assert.equal(all(ledger, '.workpiece-ledger-chips').length, 2, 'each chip list is one wrapper');

    harness.remount();
    const quiet = { ...notice, ledger: { ...row, changed: [] } };
    const still = await mount(run, journalFor(run, { notice: quiet }));
    const changed = all(still, '[data-iterative-ledger] [data-journal-fact]')[2];
    const nothing = query(changed, '.manager-chip.is-info.is-mono');
    assert.equal(nothing?.textContent.trim(), L('Ledger.Nothing'), 'nothing is an info chip');

    harness.remount();
    const verdict = {
      ...verdictNotice(workpieceModel('iterative-starting').iterative.boundary.verdict),
      yields: [{ id: 'y1', name: 'Longsword', img: '', quantity: 1 }],
    };
    const shown = await mount(run, journalFor(run, { notice: verdict }));
    const yields = all(shown, '[data-iterative-notice="verdict"] [data-list-row]');
    assert.equal(yields.length, 1);
    assert.match(yields[0].textContent, /Longsword/);
  });

  it('moves focus to the pressed card once its press settles', async () => {
    const run = workpieceModel('iterative-cards');
    const journal = journalFor(run);
    const root = await mount(run, journal);
    const settled = { runKey: run.key, actionId: 'stoke', serial: 1 };
    await harness.setProps({
      journal: { ...journal, iterative: { ...journal.iterative, settled } },
    });
    await new Promise((done) => setTimeout(done, 0));
    const stoke = query(card(root, 'stoke'), 'button');
    assert.ok(document.activeElement === stoke, 'the pressed card holds focus');
  });

  it('leads each notice with its own glyph', async () => {
    const run = workpieceModel('iterative-result');
    const row = run.iterative.attempts[0];
    const result = (reason) =>
      resultNotice({
        reason,
        row,
        fallback: {},
        replayed: false,
        localize: workpieceKeyedLocalize,
      });
    const pressed = { runKey: run.key, actionId: 'hammer', name: 'Hammer', sessionNumber: 4 };
    const boundary = workpieceModel('iterative-starting').iterative.boundary.verdict;
    const cases = [
      [busyNotice(pressed, workpieceKeyedLocalize), 'fa-hourglass-half'],
      [result('check-passed'), 'fa-dice-d20'],
      [result('no-check'), 'fa-hand-back-fist'],
      [verdictNotice(boundary), 'fa-flag-checkered'],
    ];
    for (const [notice, glyph] of cases) {
      const root = await mount(run, journalFor(run, { notice }));
      assert.ok(query(root, '.fab-notice > i').classList.contains(glyph), notice.kind);
      harness.remount();
    }
  });

  it('hands a player no hidden counter in any markup, title, aria or data attribute', async () => {
    const SENTINELS = /Qzx-Hidden-Fit|qzxHidden|7731/;
    for (const state of Object.keys(ITERATIVE_SCENARIOS)) {
      const hidden = state === 'iterative-redacted' ? { hidden: ['iw-r-veiled'] } : {};
      const run = workpieceModel(state, hidden);
      if (['succeeded', 'failed', 'cancelled'].includes(run.status)) continue;
      const root = await mount(run);
      assert.doesNotMatch(root.outerHTML, SENTINELS, state);
      for (const element of all(root, '*')) {
        for (const { name, value } of element.attributes) {
          if (name === 'title' || name.startsWith('aria-') || name.startsWith('data-'))
            assert.doesNotMatch(value, SENTINELS, `${state} ${name}`);
        }
      }
      harness.remount();
    }
  });

  it('moves focus to the first enabled card once a begin settles, and back to begin on a refusal', async () => {
    const boundary = workpieceModel('iterative-starting');
    const settle = (journal, serial) => ({
      ...journal,
      iterative: {
        ...journal.iterative,
        settled: { runKey: boundary.key, actionId: null, serial },
      },
    });
    const refused = journalFor(boundary);
    const root = await mount(boundary, refused);
    await harness.setProps({ journal: settle(refused, 1) });
    await new Promise((done) => setTimeout(done, 0));
    assert.ok(document.activeElement === query(root, '[data-run-action="begin"]'), 'begin');

    harness.remount();
    const started = { ...workpieceModel('iterative-cards'), key: boundary.key };
    const journal = journalFor(started);
    const shown = await mount(boundary, journal);
    await harness.setProps({ run: started, journal: settle(journal, 1) });
    await new Promise((done) => setTimeout(done, 0));
    const hammer = query(card(shown, 'hammer'), 'button');
    assert.ok(document.activeElement === hammer, 'the first enabled card holds focus');
  });
});

describe('The Workpiece sessions', () => {
  before(async () => {
    await harness.setup();
    installEnv();
  });
  afterEach(() => harness.remount());
  after(() => teardown());

  const rowsOf = (root) => all(root, '[data-iterative-sessions] tbody tr');
  const summary = (root) => query(root, '[data-iterative-sessions] [data-pagination-summary]');

  it('lists five rows newest first, pages to the rest, and states the compacted ones', async () => {
    const run = workpieceModel('iterative-sessions');
    const root = await mount(run);
    const table = query(root, '[data-iterative-sessions]');
    assert.equal(table.getAttribute('data-iterative-rows'), '8');
    assert.ok(mentions(table.textContent, K('Attempts.Heading')), 'its own heading');
    assert.equal(rowsOf(root).length, 5);
    assert.equal(rowsOf(root)[0].querySelector('td').textContent.trim(), '10');
    assert.ok(Boolean(summary(root)), 'the pager shows past five rows');
    await click(query(table, '[data-pagination-next]'));
    assert.equal(rowsOf(root).length, 3);
    assert.ok(mentions(table.textContent, K('Attempts.EarlierMany')));
  });

  it('words the pager range by key from the rows it shows', async () => {
    const restore = installKeyedI18n({ fillSlots: true });
    try {
      const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
      const context = new Map([[APP_LOCALIZER, (key) => game.i18n.localize(key)]]);
      const run = workpieceModel('iterative-sessions', { localize: workpieceKeyedLocalize });
      const root = await harness.mount(
        { run, journal: journalFor(run), services: services() },
        { context }
      );
      const range = (first, last) =>
        rendered('FABRICATE.Admin.Manager.Pagination.Range', { first, last, total: 8 });
      assert.equal(summary(root).textContent.trim(), range(1, 5));
      await click(query(root, '[data-iterative-sessions] [data-pagination-next]'));
      assert.equal(summary(root).textContent.trim(), range(6, 8));
    } finally {
      restore();
    }
  });

  it('draws no pager at five rows, and the empty title with none', async () => {
    const run = workpieceModel('iterative-sessions');
    run.iterative.attempts = run.iterative.attempts.slice(0, 5);
    run.iterative.compactedCount = 1;
    const root = await mount(run);
    assert.ok(!summary(root), 'no pager at five');
    assert.ok(
      mentions(query(root, '[data-iterative-sessions]').textContent, K('Attempts.EarlierOne'))
    );
    harness.remount();
    const fresh = await mount(workpieceModel('iterative-fresh'));
    assert.ok(mentions(query(fresh, '[data-iterative-sessions]').textContent, K('Attempts.Empty')));
    // The Journal's empty-state treatment: a glyph and a small muted line, never a serif title.
    const panel = query(fresh, '[data-iterative-sessions] .manager-empty');
    assert.ok(panel.querySelector('i'), 'the panel carries a glyph');
    assert.ok(panel.querySelector('h3') === null, 'and no hero title');
    assert.ok(mentions(panel.querySelector('p').textContent, K('Attempts.Empty')));
    assert.ok(!query(fresh, '.fabricate-data-table-footer'), 'no footer without compaction');
  });

  it('returns to the first page on a new session', async () => {
    const run = workpieceModel('iterative-sessions');
    const root = await mount(run);
    await click(query(root, '[data-iterative-sessions] [data-pagination-next]'));
    assert.equal(rowsOf(root).length, 3);
    const newest = { ...run.iterative.attempts[0], attempt: 99, sessionNumber: 11 };
    const next = {
      ...run,
      iterative: { ...run.iterative, attempts: [newest, ...run.iterative.attempts] },
    };
    await harness.setProps({ run: next });
    assert.equal(rowsOf(root).length, 5, 'back on the first page');
    assert.equal(rowsOf(root)[0].querySelector('td').textContent.trim(), '11');
  });

  it('returns to the first page on a change of run or step', async () => {
    const run = workpieceModel('iterative-sessions');
    for (const next of [
      { ...run, key: 'another-run' },
      { ...run, iterative: { ...run.iterative, focusStepIndex: 1 } },
    ]) {
      const root = await mount(run);
      await click(query(root, '[data-iterative-sessions] [data-pagination-next]'));
      assert.equal(rowsOf(root).length, 3);
      await harness.setProps({ run: next });
      assert.equal(rowsOf(root).length, 5, 'back on the first page');
      assert.equal(rowsOf(root)[0].querySelector('td').textContent.trim(), '10');
      harness.remount();
    }
  });

  it('reads a free session as a dash, draws a compact pager and a mono check', async () => {
    const run = workpieceModel('iterative-sessions');
    run.iterative.attempts[0] = { ...run.iterative.attempts[0], sessionNumber: null };
    const root = await mount(run);
    assert.equal(rowsOf(root)[0].querySelector('td').textContent.trim(), L('Attempts.Free'));
    assert.ok(Boolean(query(root, '[data-iterative-sessions] [data-pagination-compact]')));
    assert.ok(Boolean(query(rowsOf(root)[0], '.manager-chip.is-mono')), 'the check is mono');
  });

  it('marks an entry from another window', async () => {
    const run = workpieceModel('iterative-sessions');
    run.iterative.attempts[0] = { ...run.iterative.attempts[0], requestId: 'foreign' };
    const root = await mount(run);
    assert.ok(mentions(rowsOf(root)[0].querySelector('th').textContent, K('Attempts.OtherWindow')));
    assert.ok(
      !mentions(rowsOf(root)[1].querySelector('th').textContent, K('Attempts.OtherWindow'))
    );
  });
});

describe('The Workpiece materials', () => {
  before(async () => {
    await harness.setup();
    installEnv();
  });
  afterEach(() => harness.remount());
  after(() => teardown());

  const STOCKED = { 'iw-coal': 2, 'iw-charcoal': 3 };
  const materialRun = (state, iterative, holdings = STOCKED, extra = {}) =>
    workpieceModel(state, { iterative, actor: workpieceActor(holdings), ...extra });
  // The choice is the app's select, so `fuel` is its trigger and the options are drawn in its panel.
  const fuel = (root) => query(card(root, 'stoke'), '[data-iterative-material-choice="fuel"]');
  const open = async (root) => {
    await click(fuel(root));
    await new Promise((done) => setTimeout(done, 0));
    return all(root, '[role="option"]');
  };
  const option = (rows, id) => rows.find((row) => row.getAttribute('data-popover-option') === id);

  it('draws a select named for its action, with no visible heading, and a one-option chip', async () => {
    const run = materialRun('iterative-cards', 'materials');
    const root = await mount(run);
    assert.equal(
      fuel(root).getAttribute('aria-label'),
      L('Material.Which', { action: 'Stoke the forge' })
    );
    assert.ok(!query(fuel(root).closest('.fabricate-list-row'), '.fab-kicker'), 'no heading');
    assert.equal(fuel(root).textContent.trim(), 'Coal', 'the selected option reads');
    assert.equal(fuel(root).getAttribute('aria-disabled'), null);
    assert.ok(card(root, 'stoke').classList.contains('is-aside-controls'));
    assert.ok(!card(root, 'hammer').classList.contains('is-aside-controls'), 'no choice, no lift');
    const bed = query(card(root, 'normalise'), '[data-iterative-material="bed"]');
    assert.ok(mentions(bed.textContent, K('Material.Chip')));
    assert.ok(!bed.classList.contains('is-danger'));
    assert.ok(!mentions(card(root, 'stoke').textContent, K('Card.NoCost')));
  });

  it('records a pick without pressing the card, and draws the pick it is given', async () => {
    const run = materialRun('iterative-cards', 'materials');
    const journal = journalFor(run);
    const root = await mount(run, journal);
    const rows = await open(root);
    assert.equal(option(rows, 'coal').getAttribute('aria-selected'), 'true');
    await click(option(rows, 'charcoal'));
    assert.deepEqual(journal.calls.chooseMaterial, [['stoke', 'fuel', 'charcoal']]);
    assert.deepEqual(journal.calls.takeAction, [], 'a pick takes no attempt');
    harness.remount();
    const picked = await mount(run, journalFor(run, { picks: { stoke: { fuel: 'charcoal' } } }));
    const pickedRows = await open(picked);
    assert.equal(option(pickedRows, 'charcoal').getAttribute('aria-selected'), 'true');
    assert.equal(option(pickedRows, 'coal').getAttribute('aria-selected'), 'false');
  });

  it('opens with one option short, listing it refused and leaving only the held one to pick', async () => {
    const run = materialRun('iterative-cards', 'materialsOneShort', { 'iw-charcoal': 4 });
    const journal = journalFor(run);
    const root = await mount(run, journal);
    assert.equal(fuel(root).disabled, false);
    assert.equal(fuel(root).textContent.trim(), 'Charcoal', 'the held option is shown by name');
    const rows = await open(root);
    assert.equal(rows.length, 2, 'the list opens with both');
    const coal = option(rows, 'coal');
    assert.equal(coal.getAttribute('aria-disabled'), 'true');
    assert.equal(
      query(coal, '[data-popover-option-badge]').textContent.trim(),
      L('Material.Ratio', { held: 0, needed: 1 }),
      'it says what is held over what is needed'
    );
    assert.equal(option(rows, 'charcoal').getAttribute('aria-selected'), 'true');
    await click(coal);
    assert.deepEqual(journal.calls.chooseMaterial, [], 'a refused option records no pick');
    harness.remount();
    const short = await mount(materialRun('iterative-cards', 'materialsShort', {}));
    assert.equal(card(short, 'stoke').getAttribute('data-iterative-card-note'), 'materials');
    assert.equal(card(short, 'stoke').getAttribute('data-iterative-card-state'), 'disabled');
    assert.equal(fuel(short).disabled, false, 'the options can still be browsed');
    assert.ok(mentions(fuel(short).textContent, K('Material.NotEnoughHeld')));
    const browsed = await open(short);
    assert.equal(browsed.length, 2);
    assert.ok(browsed.every((row) => row.getAttribute('aria-disabled') === 'true'));
    harness.remount();
    const shortAgain = await mount(materialRun('iterative-cards', 'materialsShort', {}));
    const bed = query(card(shortAgain, 'normalise'), '[data-iterative-material="bed"]');
    assert.ok(bed.classList.contains('is-danger'), 'a short chip is danger');
  });

  it('refuses every option while the card saves, though the list still opens', async () => {
    const run = materialRun('iterative-busy', 'materials');
    const pressed = { runKey: run.key, actionId: 'stoke', sessionNumber: 2 };
    const root = await mount(run, journalFor(run, { pressed, busy: true }));
    assert.equal(card(root, 'stoke').getAttribute('data-iterative-card-state'), 'busy');
    assert.equal(fuel(root).disabled, false);
    const rows = await open(root);
    assert.equal(rows.length, 2);
    assert.ok(rows.every((row) => row.getAttribute('aria-disabled') === 'true'));
  });

  it('draws a currency option held once while affordable, and refused short when not', async () => {
    const run = materialRun('iterative-cards', 'materials');
    const stoke = run.iterative.cards.find((entry) => entry.actionId === 'stoke');
    const gold = {
      id: 'gold',
      match: { type: 'currency', unit: 'gp', amount: 5 },
      quantity: 1,
      needed: 1,
      name: 'gp',
      label: '5 gp',
      art: '',
      icon: 'fas fa-coins',
    };
    stoke.materials = [{ id: 'fuel', options: [stoke.materials[0].options[0], gold] }];
    const judge = (purse) =>
      materialJudge(
        {
          held: (componentId) => (componentId === 'iw-coal' ? 2 : 0),
          affords: (spends) => spends.reduce((sum, spend) => sum + spend.amount, 0) <= purse,
        },
        { componentIds: null, unitIds: null, currencyEnabled: true }
      );
    run.iterative.materialJudge = judge(5);
    const root = await mount(run);
    const rows = await open(root);
    const affordable = option(rows, 'gold');
    assert.equal(affordable.getAttribute('aria-disabled'), null);
    assert.ok(!query(affordable, '[data-popover-option-reason]'));
    harness.remount();
    run.iterative.materialJudge = judge(4);
    const poor = await mount(run);
    const refused = option(await open(poor), 'gold');
    assert.equal(
      refused.getAttribute('aria-disabled'),
      'true',
      'an unaffordable option is refused'
    );
    assert.equal(
      query(refused, '[data-popover-option-reason]').textContent.trim(),
      L('Material.NotEnough')
    );
  });

  it('draws the Used up row last in a result ledger, keyed by material', async () => {
    const run = materialRun('iterative-result-nocheck', 'materials');
    const row = { ...run.iterative.attempts[0], used: [{ materialId: 'fuel', label: 'Coal ×1' }] };
    const notice = resultNotice({
      reason: 'no-check',
      row,
      fallback: { action: row.action, session: row.sessionNumber },
      replayed: false,
      localize: workpieceKeyedLocalize,
    });
    const root = await mount(run, journalFor(run, { notice }));
    const rows = all(root, '[data-iterative-ledger] [data-journal-fact]');
    assert.equal(rows.length, 4);
    assert.ok(mentions(rows[3].textContent, K('Ledger.Used')));
    const used = query(rows[3], '[data-iterative-ledger-used]');
    assert.equal(used.textContent.trim(), 'Coal ×1');
    assert.equal(
      all(root, '[data-iterative-ledger-used]').length,
      1,
      'only the used row is hooked'
    );
  });

  it('names no material or component on a redacted run', async () => {
    const run = materialRun(
      'iterative-redacted',
      'materialsShort',
      {},
      { hidden: ['iw-r-veiled'] }
    );
    assert.equal(run.iterative.redacted, true);
    const root = await mount(run);
    const stoke = card(root, 'stoke');
    assert.equal(stoke.getAttribute('data-iterative-card-note'), 'materials');
    assert.ok(!query(root, '[data-iterative-material]'), 'no chip');
    assert.ok(!query(root, '[data-iterative-material-choice]'), 'no choice');
    assert.doesNotMatch(root.textContent, /Coal|Charcoal|iw-coal|iw-charcoal/);
  });

  it('reads what is held over what is needed beside each option’s name', async () => {
    const root = await mount(materialRun('iterative-cards', 'materials'));
    const rows = await open(root);
    const name = (id) => query(option(rows, id), '.fabricate-select-label').textContent.trim();
    const badge = (id) => query(option(rows, id), '[data-popover-option-badge]').textContent.trim();
    assert.equal(name('coal'), 'Coal');
    assert.equal(badge('coal'), L('Material.Ratio', { held: 2, needed: 1 }));
    assert.equal(name('charcoal'), 'Charcoal');
    assert.equal(badge('charcoal'), L('Material.Ratio', { held: 3, needed: 2 }));
  });

  it('keeps a covered option pickable on a card that cannot be taken', async () => {
    const run = materialRun('iterative-cards', 'materials');
    run.iterative.cards.find((entry) => entry.actionId === 'stoke').enabled = false;
    const journal = journalFor(run);
    const root = await mount(run, journal);
    assert.equal(card(root, 'stoke').getAttribute('data-iterative-card-state'), 'disabled');
    const rows = await open(root);
    assert.ok(rows.every((row) => row.getAttribute('aria-disabled') !== 'true'));
    await click(option(rows, 'charcoal'));
    assert.deepEqual(journal.calls.chooseMaterial, [['stoke', 'fuel', 'charcoal']]);
  });

  it('draws one Used up chip for each material the attempt used', async () => {
    const run = materialRun('iterative-result-nocheck', 'materials');
    const used = [
      { materialId: 'fuel', label: 'Coal ×1' },
      { materialId: 'bed', label: 'Charcoal ×1' },
    ];
    const row = { ...run.iterative.attempts[0], used };
    const notice = resultNotice({
      reason: 'no-check',
      row,
      fallback: { action: row.action, session: row.sessionNumber },
      replayed: false,
      localize: workpieceKeyedLocalize,
    });
    const root = await mount(run, journalFor(run, { notice }));
    const chips = [...query(root, '[data-iterative-ledger-used]').children];
    assert.deepEqual(
      chips.map((chip) => chip.textContent.trim()),
      ['Coal ×1', 'Charcoal ×1']
    );
  });

  it('tells a single-step piece’s refunded cancel the same', async () => {
    const run = workpieceModel('iterative-cancel-single-refund');
    run.refundOnCancel = true;
    run.iterative.usedMaterials = true;
    assert.equal(run.steps.length, 1, 'a single-step piece');
    const root = await mount(run);
    await click(query(root, '[data-run-action="cancel-arm"]'));
    const prompt = query(root, '[data-run-cancel-prompt]').textContent;
    assert.ok(mentions(prompt, K('Cancel.MaterialsStaySpent')), prompt);
  });

  it('tells a refunded cancel that materials already used up stay spent', async () => {
    for (const [usedMaterials, refund, says] of [
      [true, true, true],
      [true, false, false],
      [false, true, false],
    ]) {
      const run = workpieceModel('iterative-cancel');
      run.refundOnCancel = refund;
      run.iterative.usedMaterials = usedMaterials;
      const root = await mount(run);
      await click(query(root, '[data-run-action="cancel-arm"]'));
      const prompt = query(root, '[data-run-cancel-prompt]').textContent;
      assert.equal(
        mentions(prompt, K('Cancel.MaterialsStaySpent')),
        says,
        `${usedMaterials}/${refund}`
      );
      harness.remount();
    }
  });
});

describe('The action card’s Preview materials', () => {
  const cardHarness = createMountedComponentHarness({
    repoRoot,
    tmpPrefix: 'fabricate-action-card-',
    rawModules: [...RUN_DETAIL_RAW_MODULES],
    compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
    componentPath: 'src/ui/svelte/apps/journal/iterative/ActionCard.svelte',
  });
  before(async () => {
    await cardHarness.setup();
    installEnv();
  });
  afterEach(() => cardHarness.remount());
  after(() => teardown(cardHarness));

  const USES = 'Uses Coal ×1';
  const lost = (amount, counter) => L('Chip.Subtract', { amount, counter });
  const CARDS = workpieceCardRows({ L, lost, USES });
  const SUPPLY_OR_REST = /^data-iterative-.*(supply|rest)/;
  /** A card as its open button reads it: described by its meta, its note and its costs. */
  function readCard(root) {
    const card = query(root, '[data-iterative-action]');
    const open = query(card, 'button');
    assert.equal(open.getAttribute('type'), 'button');
    const described = open
      .getAttribute('aria-describedby')
      .split(/\s+/)
      .map((id) => query(root, `[id="${id}"]`));
    assert.equal(described.length, 3);
    assert.ok(described.every(Boolean), 'every described id exists');
    const [meta, note, costs] = described;
    const icon = query(card, '[data-medallion] i');
    assert.equal(icon.getAttribute('aria-hidden'), 'true', 'the medallion icon is silent');
    const name = query(open, '[title]');
    assert.equal(name.getAttribute('title'), name.textContent.trim());
    for (const node of [card, ...all(card, '*')]) {
      for (const { name: hook } of node.attributes) assert.doesNotMatch(hook, SUPPLY_OR_REST);
    }
    return {
      nodes: { card, open, icon, note: note.firstElementChild, chips: all(costs, '.manager-chip') },
      found: {
        action: card.dataset.iterativeAction,
        state: card.dataset.iterativeCardState,
        note: card.dataset.iterativeCardNote,
        label: open.getAttribute('aria-label'),
        name: name.textContent.trim(),
        meta: meta.textContent.trim(),
        noteText: note.textContent.trim(),
        chips: all(costs, '.manager-chip').map((chip) => chip.textContent.trim()),
        badge: mentions(open.textContent, K('Card.CheckTag')),
        disabled: open.hasAttribute('disabled'),
      },
    };
  }
  const chip = (nodes, label) => nodes.chips.find((node) => node.textContent.trim() === label);
  const TONES = {
    ready: (nodes) => assert.ok(nodes.note.classList.contains('is-muted'), 'a muted note'),
    busy: (nodes, readyIcon) => {
      assert.ok(nodes.note.classList.contains('is-info'), 'an info note');
      assert.ok(nodes.card.classList.contains('is-busy'));
      assert.equal(nodes.open.getAttribute('aria-busy'), 'true');
      assert.equal(nodes.open.getAttribute('aria-disabled'), 'true');
      assert.notEqual(nodes.icon.className, readyIcon, 'the busy glyph replaces the action’s');
    },
    materials: (nodes) => assert.ok(chip(nodes, USES).hasAttribute('data-iterative-preview-uses')),
    'all-stoke': (nodes) => {
      assert.ok(nodes.note.classList.contains('is-danger'), 'a danger note');
      const hazard = chip(nodes, lost('1', 'Integrity')).classList;
      assert.ok(hazard.contains('is-danger') && hazard.contains('is-lit'), 'a lit danger chip');
    },
    'all-planish': (nodes) => {
      const short = chip(nodes, lost(50, 'Heat')).classList;
      assert.ok(short.contains('is-danger') && !short.contains('is-lit'), 'an unlit danger chip');
    },
  };

  it('draws every card of a piece with no supply or rest by its hooks, copy, costs and badge', async () => {
    const cards = workpieceModel('iterative-cards').iterative.cards;
    const hammer = cards.find((entry) => entry.actionId === 'hammer');
    const stoke = cards.find((entry) => entry.actionId === 'stoke');
    const states = {
      ready: { card: hammer, state: 'ready' },
      busy: { card: hammer, state: 'busy' },
      disabled: { card: stoke, state: 'disabled' },
      materials: {
        card: stoke,
        state: 'ready',
        materials: [{ id: 'fuel', label: USES, options: null }],
      },
      ...Object.fromEntries(
        cards.map((entry) => [`all-${entry.actionId}`, { card: entry, state: 'ready' }])
      ),
    };
    assert.deepEqual(Object.keys(states), Object.keys(CARDS), 'the piece has every card');
    let readyIcon = '';
    for (const [name, props] of Object.entries(states)) {
      const { nodes, found } = readCard(await cardHarness.mount(props));
      assert.deepEqual(found, CARDS[name], name);
      if (name === 'ready') readyIcon = nodes.icon.className;
      TONES[name]?.(nodes, readyIcon);
      cardHarness.remount();
    }
  });

  it('reads a resting card from the rest it is given, and empty with none', async () => {
    const run = workpieceModel('iterative-resting', { iterative: 'resting' });
    const hammer = run.iterative.cards.find((entry) => entry.actionId === 'hammer');
    const note = (root) => root.querySelector('.workpiece-action-note').textContent.trim();
    assert.equal(hammer.note, 'resting');
    assert.equal(note(await cardHarness.mount({ card: hammer, rest: null })), '');
    cardHarness.remount();
    const rest = { label: 'Tempering', due: false, note: 'Tempering until Day 5' };
    assert.equal(note(await cardHarness.mount({ card: hammer, rest })), rest.note);
  });

  it('draws an entry with no options as the Preview’s Uses chip, and no picker', async () => {
    const stoke = workpieceModel('iterative-cards').iterative.cards.find(
      (entry) => entry.actionId === 'stoke'
    );
    const root = await cardHarness.mount({
      card: stoke,
      state: 'ready',
      materials: [{ id: 'fuel', label: USES, options: null }],
    });
    const uses = query(root, '[data-iterative-preview-uses]');
    assert.equal(uses.textContent.trim(), USES);
    assert.ok(!query(root, '[data-iterative-material]'), 'it is no material chip');
    assert.ok(!query(root, '[data-iterative-material-choice]'), 'it is no choice');
    assert.ok(!query(root, '.is-aside-controls'), 'no picker, no lift');
  });
});

/** The mount of `run` read at world time `now`, which `RunDetail` hands the view. */
const mountAt = (run, now, journal = journalFor(run)) =>
  harness.mount({ run, journal, services: services(), now });
const setNow = (now) => harness.setProps({ now });

describe('The Workpiece view under a Session Supply', () => {
  before(async () => {
    await harness.setup();
    installEnv();
  });
  afterEach(() => harness.remount());
  after(() => teardown());

  const HOUR = 3600;
  /** The `scenario` run over a lab supply `iterative` state, its character holding `entry`. */
  function suppliedRun(scenario, iterative, entry = null) {
    const actor = workpieceActor();
    seedSupplyEntries([actor], iterative);
    if (entry) {
      seedFabricateFlag(actor, ['fabricate', 'sessionSupply'], { 'lab-ironworks': entry });
    }
    actor.getFlag = makeGetFlag(actor);
    return workpieceModel(scenario, { iterative, actor });
  }
  const noteOf = (root, id) => card(root, id).getAttribute('data-iterative-card-note');
  const stateOf = (root, id) => card(root, id).getAttribute('data-iterative-card-state');
  const EMPTY = { available: 0, accruedThrough: WORKPIECE_NOW };

  it('disables a card that spends a session at none left, and a tick that accrues one enables it with no actor write', async () => {
    const run = suppliedRun('iterative-cards', 'supplyUncapped', EMPTY);
    const journal = journalFor(run);
    const root = await mountAt(run, WORKPIECE_NOW, journal);
    assert.deepEqual([noteOf(root, 'hammer'), stateOf(root, 'hammer')], ['noSessions', 'disabled']);
    assert.ok(mentions(card(root, 'hammer').textContent, K('Card.NoSessions')));
    assert.ok(
      Boolean(query(card(root, 'hammer'), '.workpiece-action-note.is-warning')),
      'the warning ink'
    );
    await click(query(card(root, 'hammer'), 'button'));
    assert.deepEqual(journal.calls.takeAction, [], 'a disabled card takes nothing');
    const before = JSON.stringify(run);
    await setNow(WORKPIECE_NOW + 8 * HOUR);
    assert.deepEqual([noteOf(root, 'hammer'), stateOf(root, 'hammer')], ['rolls', 'ready']);
    assert.equal(JSON.stringify(run), before, 'the run was not written');
    await click(query(card(root, 'hammer'), 'button'));
    assert.deepEqual(journal.calls.takeAction, ['hammer']);
  });

  it('keeps a free action takeable with no session left', async () => {
    const run = suppliedRun('iterative-finished', 'supplyEmpty');
    const root = await mountAt(run, WORKPIECE_NOW);
    assert.equal(stateOf(root, 'fitHilt'), 'ready');
    assert.equal(stateOf(root, 'hammer'), 'disabled');
    const journal = journalFor(run);
    const again = await mountAt(run, WORKPIECE_NOW, journal);
    await click(query(card(again, 'fitHilt'), 'button'));
    assert.deepEqual(journal.calls.takeAction, ['fitHilt'], 'the free action is taken');
  });

  it('names no supply on a resting or an ended step, which has no next session to spend', async () => {
    const emptied = suppliedRun('iterative-cards', 'supplyEmpty').iterative.supply;
    const resting = workpieceModel('iterative-resting', { iterative: 'resting' });
    resting.iterative.supply = emptied;
    resting.iterative.nextSession = 3;
    const root = await mountAt(resting, WORKPIECE_NOW);
    assert.ok(!query(root, '[data-iterative-actions-caption]'), 'no supply caption or notice');
    assert.ok(
      mentions(root.textContent, K('Workpiece.ActionsCaption')),
      'the shipped caption reads'
    );
    harness.remount();
    const ended = suppliedRun('iterative-cards', 'supplyEmpty');
    ended.iterative.nextSession = null;
    const finished = await mountAt(ended, WORKPIECE_NOW);
    assert.ok(
      !query(finished, '[data-iterative-actions-caption]'),
      'an ended step names no supply'
    );
  });

  it('reads "Sessions can’t be counted" on every card of an unreadable policy', async () => {
    const run = suppliedRun('iterative-finished', 'supplyInvalid');
    const root = await mountAt(run, WORKPIECE_NOW);
    assert.deepEqual(
      [noteOf(root, 'hammer'), stateOf(root, 'hammer')],
      ['supplyUnavailable', 'disabled']
    );
    assert.ok(mentions(card(root, 'hammer').textContent, K('Card.SupplyUnavailable')));
    assert.equal(stateOf(root, 'fitHilt'), 'ready', 'a free action stays takeable');
  });

  it('counts the sessions left in the caption, and warns in a notice at none', async () => {
    const run = suppliedRun('iterative-cards', 'supply');
    const root = await mountAt(run, WORKPIECE_NOW);
    const caption = query(root, '[data-iterative-actions-caption="limited"]');
    assert.equal(caption.textContent.trim(), L('Workpiece.CaptionLimitedMany', { n: 3 }));
    assert.ok(!query(root, '[data-iterative-actions-caption="empty"]'));
    harness.remount();
    const emptied = await mountAt(suppliedRun('iterative-cards', 'supplyEmpty'), WORKPIECE_NOW);
    const hint = query(emptied, '[data-iterative-actions-caption="empty"] .fab-notice.is-warning');
    assert.ok(Boolean(hint), 'a non-blocking warning notice');
    assert.ok(mentions(hint.textContent, K('Workpiece.CaptionEmpty')));
    assert.notEqual(hint.getAttribute('role'), 'alert', 'non-blocking');
    assert.ok(!query(emptied, '[data-iterative-actions-caption="limited"]'));
  });

  it('keeps the shipped caption for an unlimited supply', async () => {
    const root = await mountAt(suppliedRun('iterative-cards', 'supplyUnlimited'), WORKPIECE_NOW);
    assert.ok(!query(root, '[data-iterative-actions-caption]'));
    assert.ok(mentions(root.textContent, K('Workpiece.ActionsCaption')));
  });

  it('states a take refused for want of a session in the shipped refusal notice', async () => {
    const REFUSALS = {
      'session-supply-empty': 'Refusal.SessionSupplyEmpty',
      'session-supply-unavailable': 'Refusal.SessionSupplyUnavailable',
    };
    for (const [reason, key] of Object.entries(REFUSALS)) {
      const run = suppliedRun('iterative-cards', 'supply');
      const hammer = run.iterative.cards.find((entry) => entry.actionId === 'hammer');
      const notice = refusalNotice(
        { success: false, reason },
        {
          card: hammer,
          counters: run.iterative.counterLabels,
          localize: workpieceKeyedLocalize,
          generic: 'x',
        }
      );
      const root = await mountAt(run, WORKPIECE_NOW, journalFor(run, { notice }));
      const shown = query(
        root,
        `[data-iterative-notice="refusal"][data-iterative-reason="${reason}"]`
      );
      assert.ok(Boolean(shown), reason);
      assert.ok(mentions(shown.textContent, K(key)), reason);
      const other = Object.values(REFUSALS).find((entry) => entry !== key);
      assert.ok(!mentions(shown.textContent, K(other)), `${reason} is not the other reason`);
      assert.ok(mentions(shown.textContent, K('Refusal.Unspent')));
      harness.remount();
    }
  });
});

describe('The Workpiece view of a step resting after its goal', () => {
  before(async () => {
    await harness.setup();
    installEnv();
  });
  afterEach(() => harness.remount());
  after(() => teardown());

  const HOUR = 3600;
  const HOURS_LEFT = L('Supply.HourMany', { n: 18 });
  const DAY_FIVE = localized('FABRICATE.App.Journal.Time.DayWithClock', { day: 5, time: '09:30' });
  const restRun = (scenario, iterative) => workpieceModel(scenario, { iterative });
  const verdict = (root) => query(root, '[data-iterative-notice="verdict"]');
  const cancelControl = (root) => query(root, '[data-run-action="cancel-arm"]');

  it('states what the step reached, the rest as authored, when it is ready and what it will give', async () => {
    const run = restRun('iterative-resting', 'resting');
    const root = await harness.mount({
      run,
      journal: journalFor(run),
      services: services({ getWorldTimeComponents: () => CALENDAR_DAY }),
      now: WORKPIECE_NOW,
    });
    const shown = verdict(root);
    assert.equal(shown.getAttribute('data-iterative-verdict'), 'resting');
    const reads = (text) => assert.ok(shown.textContent.includes(text), text);
    reads(L('Verdict.Resting', { counter: 'Shape', label: REST_LABEL, n: 60 }));
    assert.match(shown.textContent, /Quenched, then left to temper\./);
    reads(L('Verdict.RestReady', { left: HOURS_LEFT, when: DAY_FIVE }));
    reads(L('Verdict.RestNoSpeedGives', { set: 'Tempered blank' }));
    assert.ok(!query(root, '[data-time-remaining]'), 'no TimeRemainingBox');
    assert.ok(!query(shown, '[data-list-row]'), 'no yield chips while resting');
  });

  it('words the verdict by the time left alone when no calendar can name the ready moment', async () => {
    const shown = verdict(await mountAt(restRun('iterative-resting', 'resting'), WORKPIECE_NOW));
    assert.ok(shown.textContent.includes(L('Verdict.RestReadyIn', { left: HOURS_LEFT, when: '' })));
    assert.ok(!mentions(shown.textContent, K('Verdict.RestReady')));
  });

  it('shows a rest name exactly as authored in the verdict, tag and cards', async () => {
    const run = restRun('iterative-resting', 'resting');
    run.iterative.rest = { ...run.iterative.rest, label: 'Slow TEMPERING' };
    const root = await mountAt(run, WORKPIECE_NOW);
    const label = run.iterative.rest.label;
    assert.ok(
      verdict(root).textContent.includes(L('Verdict.Resting', { counter: 'Shape', label, n: 60 }))
    );
    assert.ok(query(root, '[data-iterative-step-tag="resting"]').textContent.includes(label));
    assert.ok(card(root, 'hammer').textContent.includes(L('Card.Resting', { label, when: '' })));
    assert.doesNotMatch(root.textContent, /slow tempering/);
  });

  it('tags the live step by the rest and reads when it is ready, then "is over" once due', async () => {
    const run = restRun('iterative-resting', 'resting');
    const root = await mountAt(run, WORKPIECE_NOW);
    const tagged = query(root, '[data-iterative-step-tag="resting"]');
    assert.match(tagged.textContent, new RegExp(REST_LABEL));
    assert.ok(
      tagged.textContent.includes(L('Step.RestingOne', { label: REST_LABEL, n: 1, when: '' }))
    );
    await setNow(WORKPIECE_NOW + 18 * HOUR);
    assert.ok(query(root, '[data-iterative-step-tag="resting"]').textContent.includes(OVER));
  });

  it('reads each card as "{rest} until {when}", and "is over" once due', async () => {
    const root = await mountAt(restRun('iterative-resting', 'resting'), WORKPIECE_NOW);
    for (const element of all(root, '[data-iterative-action]')) {
      assert.equal(element.getAttribute('data-iterative-card-note'), 'resting');
      assert.equal(element.getAttribute('data-iterative-card-state'), 'disabled');
      assert.ok(element.textContent.includes(L('Card.Resting', { label: REST_LABEL, when: '' })));
    }
    await setNow(WORKPIECE_NOW + 19 * HOUR);
    assert.ok(card(root, 'hammer').textContent.includes(OVER));
  });

  it('offers no cancel while the rest is pending, and the cancel returns once it is due', async () => {
    const root = await mountAt(restRun('iterative-resting', 'resting'), WORKPIECE_NOW);
    assert.ok(Boolean(query(root, '[data-run-action-bar]')), 'the bar is drawn');
    assert.ok(!cancelControl(root), 'no cancel while resting');
    assert.ok(!query(root, '[data-run-cancel-decision]'));
    await setNow(WORKPIECE_NOW + 18 * HOUR);
    assert.ok(Boolean(cancelControl(root)), 'cancel returns at the ready moment');
  });

  it('says the rest is over and will be handed over, and keeps cancel, once due and unsettled', async () => {
    const root = await mountAt(restRun('iterative-rest-due', 'restDue'), WORKPIECE_NOW);
    const shown = verdict(root);
    assert.equal(shown.getAttribute('data-iterative-verdict'), 'restDue');
    assert.ok(
      query(root, '.fab-stage-card-heading').textContent.includes(OVER),
      'the step heading says the rest is over'
    );
    assert.ok(shown.textContent.includes(OVER));
    assert.ok(mentions(shown.textContent, K('Verdict.RestDue')));
    assert.ok(Boolean(cancelControl(root)));
  });

  it('badges the detail header with the rest, and "is over" once the journal’s world time reaches it', async () => {
    const run = restRun('iterative-resting', 'resting');
    const root = await mountAt(run, WORKPIECE_NOW);
    const badge = () => query(root, '[data-player-detail-header] [data-run-attention="resting"]');
    assert.ok(badge().textContent.includes(J('Status.restLabel', { label: REST_LABEL })));
    await setNow(WORKPIECE_NOW + 18 * HOUR);
    assert.ok(badge().textContent.includes(OVER));
  });

  it('draws the hint naming the rest ahead, only while the step is worked', async () => {
    const root = await mountAt(restRun('iterative-rest-ahead', 'restAhead'), WORKPIECE_NOW);
    const hint = query(root, '[data-iterative-hint-rest]');
    assert.ok(
      hint.textContent.includes(
        L('Workpiece.RestHint', {
          counter: 'Shape',
          duration: localized('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestDayOne'),
          label: REST_LABEL,
          n: 60,
        })
      )
    );
    harness.remount();
    const resting = await mountAt(restRun('iterative-resting', 'resting'), WORKPIECE_NOW);
    assert.ok(!query(resting, '[data-iterative-hint-rest]'), 'a resting step needs no hint');
  });

  it('adds "Then rests" to a frozen step whose config rests', async () => {
    const root = await mountAt(restRun('iterative-resting', 'resting'), WORKPIECE_NOW);
    await click(query(root, '[data-stage-nav-index="1"]'));
    const fact = query(root, '[data-iterative-step-view="future"] [data-stage-fact="rest"]');
    assert.ok(mentions(fact.textContent, K('Step.ThenRests')));
    const duration = localized('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestHourMany', {
      count: 2,
    });
    assert.ok(fact.textContent.includes(L('Step.RestValue', { duration, label: 'Cooling' })));
  });

  it('shows the shipped success verdict with its yield once the rest has settled', async () => {
    const run = restRun('iterative-rested', 'rested');
    const notice = verdictNotice(run.iterative.boundary.verdict);
    const root = await mountAt(run, WORKPIECE_NOW, journalFor(run, { notice }));
    const shown = query(root, '[data-iterative-verdict="succeeded"]');
    assert.ok(Boolean(shown), 'a succeeded verdict');
    assert.ok(Boolean(query(shown, '[data-list-row]')), 'with its yield');
    assert.ok(!query(root, '[data-iterative-verdict="resting"]'));
  });

  it('ranks a refusal above the resting verdict', async () => {
    const run = restRun('iterative-resting', 'resting');
    const notice = refusalNotice(
      { success: false, reason: 'step-ended' },
      { card: null, counters: {}, localize: workpieceKeyedLocalize, generic: 'x' }
    );
    const root = await mountAt(run, WORKPIECE_NOW, journalFor(run, { notice }));
    assert.ok(Boolean(query(root, '[data-iterative-notice="refusal"]')));
    assert.ok(!query(root, '[data-iterative-verdict="resting"]'));
  });
});

describe('The Workpiece statuses and every-session effects', () => {
  before(async () => {
    await harness.setup();
    installEnv();
  });
  afterEach(() => harness.remount());
  after(() => teardown());

  const statusRun = (state) => workpieceModel(state, { iterative: 'statuses' });
  const thenNotice = (run) => {
    const row = run.iterative.attempts[0];
    return resultNotice({
      reason: 'no-check',
      row,
      fallback: { action: row.action, session: row.sessionNumber },
      replayed: false,
      localize: workpieceKeyedLocalize,
    });
  };

  it('draws the statuses row between the counters and the actions, one info chip per status', async () => {
    const root = await mount(statusRun('iterative-statuses'));
    const row = query(root, '[data-iterative-step-card] [data-iterative-statuses]');
    assert.ok(Boolean(row), 'the row is drawn');
    assert.equal(row.getAttribute('role'), 'group');
    assert.equal(row.getAttribute('aria-label'), L('Statuses.Label'));
    assert.equal(row.getAttribute('data-iterative-statuses-empty'), null);
    const kicker = row.querySelector(':scope > [aria-hidden="true"]');
    assert.ok(mentions(kicker.textContent, K('Statuses.Kicker')), 'the kicker is not re-announced');
    assert.ok(before_(query(root, '[data-iterative-counter]'), row), 'after the counters');
    assert.ok(before_(row, card(root, 'hammer')), 'before the actions');
    const chips = all(row, '[data-iterative-status-chip]');
    assert.deepEqual(
      chips.map((chip) => chip.getAttribute('data-iterative-status-chip')),
      ['roaring', 'veneration', 'sealed']
    );
    const stacked = L('Statuses.Stacked', { stacks: 2, status: 'Veneration' });
    assert.ok(chips[1].textContent.includes(L('Statuses.Left', { n: 3, status: stacked })));
    assert.equal(chips[0].getAttribute('title'), 'The forge roars, and the iron takes heat fast.');
    assert.equal(chips[2].getAttribute('title'), null, 'no description, no title');
    for (const chip of chips) {
      assert.ok(chip.classList.contains('is-info'), 'an info chip');
      assert.ok(Boolean(query(chip, '.fa-hourglass-half')), 'with the hourglass');
      assert.doesNotMatch(chip.getAttribute('style') ?? '', /--fab-chip-color/, 'and no tint');
    }
  });

  it('reads "None active" with no status active, and draws no row without statuses', async () => {
    const root = await mount(statusRun('iterative-statuses-none'));
    const row = query(root, '[data-iterative-statuses][data-iterative-statuses-empty]');
    assert.ok(Boolean(row), 'the empty row is drawn');
    assert.equal(all(row, '[data-iterative-status-chip]').length, 0);
    assert.ok(Boolean(query(row, '.manager-chip.is-subtle.is-bare')), 'a subtle bare chip');
    assert.ok(mentions(row.textContent, K('Statuses.None')));
    harness.remount();
    const plain = await mount(workpieceModel('iterative-cards'));
    assert.ok(Boolean(query(plain, '[data-iterative-step-card]')), 'the step card is drawn');
    assert.ok(!query(plain, '[data-iterative-statuses]'), 'with no statuses row');
  });

  it('adds THEN after CHANGED in the result ledger, and the status sentences to the notice', async () => {
    const run = statusRun('iterative-statuses-then');
    const root = await mount(run, journalFor(run, { notice: thenNotice(run) }));
    const shown = query(root, '[data-iterative-notice="result"][data-iterative-status-sentences]');
    assert.ok(Boolean(shown), 'the notice carries the sentences hook');
    assert.ok(shown.textContent.includes(L('Statuses.AppliedFor', { n: 2, status: 'Roaring' })));
    const facts = all(shown, '[data-iterative-ledger] [data-journal-fact]');
    assert.equal(facts.length, 4, 'check, paid, changed and then');
    assert.ok(mentions(facts[3].textContent, K('Ledger.Then')));
    const chips = all(facts[3], '[data-iterative-ledger-then] .manager-chip');
    // A named chip hides its visible label from assistive technology and reads its name instead.
    const visible = (chip) => (query(chip, '[aria-hidden="true"]') ?? chip).textContent.trim();
    const cools = L('Chip.Subtract', { amount: 3, counter: 'Heat' });
    assert.deepEqual(chips.map(visible), [
      cools,
      L('Chip.Subtract', { amount: 2, counter: 'Integrity' }),
    ]);
    assert.ok(chips.every((chip) => chip.classList.contains('is-info')));
    assert.equal(
      chips[0].getAttribute('title'),
      'The piece cools between sessions. The roaring fire draws heat out of the piece.'
    );
    assert.ok(
      chips[0].textContent.includes(
        L('Statuses.Named', {
          description:
            'The piece cools between sessions. The roaring fire draws heat out of the piece.',
          text: cools,
        })
      ),
      'the chip is named by its label and its title'
    );
    harness.remount();
    const plain = workpieceModel('iterative-result');
    const quiet = await mount(plain, journalFor(plain, { notice: thenNotice(plain) }));
    assert.ok(Boolean(query(quiet, '[data-iterative-ledger]')), 'a plain ledger');
    assert.ok(!query(quiet, '[data-iterative-ledger-then]'), 'draws no THEN row');
    assert.ok(!query(quiet, '[data-iterative-status-sentences]'), 'and no sentences hook');
  });

  it('reaches each status View Lab case’s selector in the state the case renders', async () => {
    const selectorOf = (id) =>
      VIEW_LAB_CASES.find((entry) => entry.id === `player-journal-iterative-${id}`).expectSelector;
    const then = statusRun('iterative-statuses-then');
    const frames = [
      ['statuses', statusRun('iterative-statuses')],
      ['statuses-none', statusRun('iterative-statuses-none')],
      ['statuses-absent', workpieceModel('iterative-cards')],
      ['then-sessions', then],
      ['then-ledger', then, thenNotice(then)],
      ['status-notice', then, thenNotice(then)],
      ['status-rule-card', statusRun('iterative-statuses-none')],
    ];
    for (const [id, run, notice = null] of frames) {
      const root = await mount(run, journalFor(run, { notice }));
      assert.ok(Boolean(query(root, selectorOf(id))), `${id} reaches its selector`);
      harness.remount();
    }
  });

  it('marks the session that every session then changed', async () => {
    const root = await mount(statusRun('iterative-statuses-then'));
    const marked = all(root, '[data-iterative-sessions] tr[data-iterative-session-then]');
    assert.equal(marked.length, 1);
    const chip = (counter, amount, key = 'Subtract') => L(`Chip.${key}`, { amount, counter });
    const comma = (first, next) => L('List.Comma', { first, next });
    assert.ok(
      marked[0].textContent.includes(
        L('Attempts.Then', {
          changed: comma(chip('Heat', 25, 'Add'), chip('Integrity', 1)),
          list: comma(chip('Heat', 3), chip('Integrity', 2)),
        })
      )
    );
    harness.remount();
    const plain = await mount(workpieceModel('iterative-resume'));
    assert.equal(all(plain, '[data-iterative-session-then]').length, 0);
  });
});

describe('The Workpiece circumstance', () => {
  before(async () => {
    await harness.setup();
    installEnv();
  });
  afterEach(() => harness.remount());
  after(() => teardown());

  const WORLDS = { resting: 'resting', due: 'restDue' };
  const circumstanceRun = (state) =>
    workpieceModel(`iterative-circumstance-${state}`, { iterative: WORLDS[state] });
  const banner = (root) =>
    query(root, '[data-iterative-step-card] [data-iterative-circumstance-state]');
  const HIT = { success: true, outcomeId: 'success', value: 14 };
  const pressed = (state, circumstanceBonus) =>
    pressedModel(`iterative-circumstance-${state}`, {
      actionId: 'hammer',
      check: { ...HIT, circumstanceBonus },
    });
  const noticeOf = (run) => {
    const row = run.iterative.attempts[0];
    return resultNotice({
      reason: 'check-passed',
      row,
      fallback: { action: row.action, session: row.sessionNumber },
      replayed: false,
      localize: workpieceKeyedLocalize,
    });
  };

  const classesOf = (el) => [...el.classList].filter((name) => !name.startsWith('svelte-'));
  const bannerParas = (strip) => all(strip, '.fab-well > :not(.fab-well-label) p');

  it('draws the banner as one untoned Well between the statuses and the actions', async () => {
    const run = circumstanceRun('working');
    run.iterative.statuses = [];
    const root = await mountAt(run, WORKPIECE_NOW);
    const strip = banner(root);
    assert.ok(strip.matches('.fab-well'), 'one Well');
    assert.deepEqual(classesOf(strip), ['fab-well'], 'no tone class');
    assert.equal(strip.getAttribute('data-iterative-circumstance'), 'good');
    assert.equal(strip.getAttribute('data-iterative-circumstance-state'), 'working');
    assert.equal(strip.getAttribute('data-iterative-circumstance-next'), 'always');
    assert.equal(strip.getAttribute('role'), 'group');
    assert.equal(strip.getAttribute('aria-label'), L('Circumstance.Kicker'));
    assert.equal(all(strip, '.fab-well-label').length, 1);
    assert.equal(query(strip, '.fab-well-label .fab-kicker').textContent, L('Circumstance.Kicker'));
    assert.ok(!query(strip, '.fabricate-info-strip'), 'no InfoStrip');
    const statuses = query(root, '[data-iterative-statuses]');
    assert.ok(statuses, 'the status row is drawn');
    assert.ok(before_(statuses, strip), 'after the statuses');
    assert.ok(before_(query(root, '[data-iterative-counter]'), strip), 'after the counters');
    assert.ok(before_(strip, card(root, 'hammer')), 'before the actions');
    const chip = query(strip, '.fab-well .manager-chip');
    assert.ok(!chip.closest('.fab-well-label'), 'the chip is not in the kicker');
    assert.equal(chip.textContent, 'Good', 'the name as authored');
    assert.ok(chip.classList.contains('has-tint'));
    assert.match(chip.getAttribute('style'), /--fab-tag-sage/);
    const [note, follow] = bannerParas(strip);
    assert.equal(bannerParas(strip).length, 2);
    assert.equal(note.textContent, 'A hot spot glows.');
    assert.equal(follow.textContent, L('Circumstance.Then', { label: 'Normal' }));
    assert.ok(!query(strip, '.fa-forward'), 'no glyph');
    assert.ok(before_(chip, note), 'chip before the note');
    assert.ok(before_(note, follow), 'note before the follow line');
  });

  it('carries the ended, resting and due state as the well’s title, with no kicker or chip', async () => {
    for (const [state, hook, title, paras] of [
      ['ended', 'ended', L('Card.Ended'), 1],
      ['resting', 'resting', L('Card.Resting', { label: REST_LABEL, when: '' }), 1],
      ['due', 'due', OVER, 0],
    ]) {
      const root = await mountAt(circumstanceRun(state), WORKPIECE_NOW);
      const strip = banner(root);
      assert.equal(strip.getAttribute('data-iterative-circumstance-state'), hook, state);
      assert.deepEqual(classesOf(strip), ['fab-well'], `${state} draws no tone`);
      assert.ok(!query(strip, '.fab-kicker, .fab-well-label'), `${state} draws no kicker`);
      assert.equal(strip.getAttribute('role'), 'group', state);
      assert.equal(strip.getAttribute('aria-label'), L('Circumstance.Kicker'), 'named still');
      assert.equal(query(strip, '.fab-well-title').textContent, title, `${state} is titled`);
      assert.ok(!query(strip, '.manager-chip'), `${state} draws no chip`);
      assert.equal(strip.getAttribute('data-iterative-circumstance-next'), null);
      assert.equal(bannerParas(strip).length, paras, `${state} draws only its note`);
      assert.ok(
        bannerParas(strip).every((p) => p.textContent.trim()),
        'no empty paragraph'
      );
      harness.remount();
    }
  });

  // The ready moment as the calendar words it, interpolated into each rest sentence.
  const MOMENT = J('Time.DayWithClock', { day: 5, time: '09:30' });
  const restsAt = (when) => L('Card.Resting', { label: REST_LABEL, when });
  const restingTag = (root) => query(root, '[data-iterative-step-tag="resting"]');

  it('words the ready moment through the calendar in the tag, every card and the badge', async () => {
    const run = circumstanceRun('resting');
    const root = await harness.mount({
      run,
      journal: journalFor(run),
      services: services({ getWorldTimeComponents: () => CALENDAR_DAY }),
      now: WORKPIECE_NOW,
    });
    assert.ok(
      restingTag(root).textContent.includes(
        L('Step.RestingOne', { label: REST_LABEL, n: 1, when: MOMENT })
      ),
      restingTag(root).textContent
    );
    const cards = all(root, '[data-iterative-action]');
    assert.ok(cards.length > 0);
    for (const element of cards) {
      assert.ok(element.textContent.includes(restsAt(MOMENT)));
    }
    assert.equal(banner(root).getAttribute('data-iterative-circumstance-state'), 'resting');
    assert.ok(banner(root).textContent.includes(restsAt(MOMENT)));
  });

  it('reads the rest as over in the tag, every card and the badge at exactly its ready moment', async () => {
    const run = circumstanceRun('resting');
    const root = await mountAt(run, run.iterative.rest.readyAt - 1);
    assert.equal(banner(root).getAttribute('data-iterative-circumstance-state'), 'resting');
    await setNow(run.iterative.rest.readyAt);
    assert.ok(restingTag(root).textContent.includes(OVER));
    for (const element of all(root, '[data-iterative-action]')) {
      assert.ok(element.textContent.includes(OVER));
    }
    assert.equal(banner(root).getAttribute('data-iterative-circumstance-state'), 'due');
    assert.ok(banner(root).textContent.includes(OVER));
  });

  it('words an empty moment in the tag, every card and the badge with no calendar', async () => {
    const root = await mountAt(circumstanceRun('resting'), WORKPIECE_NOW);
    assert.ok(
      restingTag(root).textContent.includes(
        L('Step.RestingOne', { label: REST_LABEL, n: 1, when: '' })
      )
    );
    for (const element of all(root, '[data-iterative-action]')) {
      assert.ok(element.textContent.includes(restsAt('')));
    }
    assert.ok(banner(root).textContent.includes(restsAt('')));
  });

  it('turns the resting badge to "is over" once the journal’s world time reaches the rest', async () => {
    const root = await mountAt(circumstanceRun('resting'), WORKPIECE_NOW);
    assert.ok(banner(root).textContent.includes(restsAt('')));
    await setNow(WORKPIECE_NOW + 18 * 3600);
    assert.equal(banner(root).getAttribute('data-iterative-circumstance-state'), 'due');
    assert.ok(banner(root).textContent.includes(OVER));
  });

  /** The notice, ledger, counters and sessions a Workpiece with no circumstances draws. */
  function assertOffWorkpiece(root, workpiece) {
    const notice = query(workpiece, '[data-iterative-notice]');
    assert.equal(notice.getAttribute('role'), 'status');
    assert.equal(notice.getAttribute('aria-live'), 'polite');
    assert.deepEqual(
      [query(notice, '.fab-notice-title'), query(notice, '.fab-notice-detail')].map((node) =>
        node.textContent.trim()
      ),
      [
        L('Notice.ResultTitle', { action: 'Hammer', outcome: 'Success', session: 1, value: 14 }),
        L('Notice.ResultSaved'),
      ]
    );
    assert.ok(Boolean(query(notice, '[data-iterative-ledger]')), 'the ledger is drawn');
    const named = (node, name) =>
      node
        .getAttribute(name)
        .split(/\s+/)
        .map((id) => query(root, `[id="${id}"]`)?.textContent.trim());
    const reading = (value, scale, bound, limit) =>
      L('List.Comma', {
        first: L('Counter.Value', { scale, value }),
        next: L(`Counter.${bound}`, { value: limit }),
      });
    assert.deepEqual(
      all(workpiece, '[role="meter"]').map((meter) => [
        ...named(meter, 'aria-labelledby'),
        ...['aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map((name) =>
          meter.getAttribute(name)
        ),
      ]),
      [
        ['Shape', '0', '100', '20', reading(20, 100, 'DoneAt', 60)],
        ['Integrity', '0', '12', '12', reading(12, 12, 'BreaksAt', 0)],
        ['Heat', '0', '100', '60', reading(60, 100, 'Max', 100)],
      ]
    );
    const sessions = query(workpiece, '[data-iterative-sessions] table');
    assert.deepEqual(named(sessions, 'aria-labelledby'), [L('Attempts.Heading'), '1']);
  }

  it('draws an off system’s Workpiece, its ledger and its sessions as before circumstances', async () => {
    const off = (run) => {
      run.termsSnapshot.iterative.circumstances = {
        enabled: false,
        startId: 'normal',
        roll: '1d100',
        list: [
          { id: 'normal', label: 'Normal', tint: 'mist', range: null, next: null, checkBonus: 2 },
        ],
      };
    };
    const found = {};
    for (const [name, mutate] of [
      ['absent', () => {}],
      ['off', off],
    ]) {
      const run = workpieceModel('iterative-result', { mutate });
      const row = run.iterative.attempts[0];
      const notice = resultNotice({
        reason: 'check-passed',
        row,
        fallback: { action: row.action, session: row.sessionNumber },
        replayed: false,
        localize: workpieceKeyedLocalize,
      });
      const root = await mountAt(run, WORKPIECE_NOW, journalFor(run, { notice }));
      const workpiece = query(root, '[data-workpiece]');
      found[name] = normalizedMarkup(workpiece);
      for (const node of all(workpiece, '*')) {
        for (const { name: hook } of node.attributes) assert.doesNotMatch(hook, /circumstance/);
      }
      assert.ok(!mentions(workpiece.textContent, K('Circumstance.Kicker')), name);
      if (name === 'absent') assertOffWorkpiece(root, workpiece);
      harness.remount();
    }
    assert.equal(found.off, found.absent, 'an off system draws as one with no circumstances');
  });

  it('draws no banner while circumstances are off, and the step card as before', async () => {
    const off = workpieceModel('iterative-circumstance-working', {
      mutate: (run) => {
        run.termsSnapshot.iterative.circumstances.enabled = false;
      },
    });
    const root = await mountAt(off, WORKPIECE_NOW);
    assert.ok(Boolean(query(root, '[data-iterative-step-card]')));
    assert.ok(!query(root, '[data-iterative-circumstance-state]'), 'no banner while off');
  });

  it('states the bonus on the ledger’s check and the next session in the notice', async () => {
    const run = pressed('ledger', 2);
    const root = await mount(run, journalFor(run, { notice: noticeOf(run) }));
    const shown = query(root, '[data-iterative-notice="result"]');
    assert.equal(shown.getAttribute('data-iterative-next-circumstance'), 'normal');
    assert.ok(shown.textContent.includes(L('Circumstance.Next', { label: 'Normal' })));
    const chip = query(shown, '[data-iterative-ledger] [data-iterative-ledger-bonus]');
    assert.equal(chip.getAttribute('data-iterative-ledger-bonus'), '2');
    const { outcome } = run.iterative.attempts[0].check;
    const checked = { outcome, circumstance: 'Good', value: 14 };
    assert.equal(chip.textContent, L('Ledger.CheckBonus', { ...checked, raw: 12, bonus: 2 }));
    harness.remount();
    const penalised = pressed('penalty', -2);
    const lowered = await mount(penalised, journalFor(penalised, { notice: noticeOf(penalised) }));
    const cut = query(lowered, '[data-iterative-ledger] [data-iterative-ledger-bonus]');
    assert.equal(cut.getAttribute('data-iterative-ledger-bonus'), '-2');
    assert.equal(
      cut.textContent,
      L('Ledger.CheckPenalty', { ...checked, circumstance: 'Poor', raw: 16, bonus: 2 })
    );
  });

  it('names each session’s circumstance in the action cell, the check cell left plain', async () => {
    const root = await mount(pressed('ledger', 2));
    const rows = all(root, '[data-iterative-sessions] tbody tr');
    const named = query(rows[0], '[data-iterative-session-circumstance]');
    assert.equal(named.getAttribute('data-iterative-session-circumstance'), 'good');
    assert.equal(
      named.textContent,
      L('Attempts.Circumstance', { action: 'Hammer', circumstance: 'Good' }),
      'the action and its circumstance, in the hooked span'
    );
    const { outcome } = pressed('ledger', 2).iterative.attempts[0].check;
    assert.ok(rows[0].textContent.includes(L('Attempts.Check', { outcome, value: 14 })));
    assert.ok(
      !mentions(rows[0].textContent, K('Ledger.CheckBonus')),
      'the ledger’s sum stays out of the table'
    );
    assert.equal(
      query(rows[1], '[data-iterative-session-circumstance]').getAttribute(
        'data-iterative-session-circumstance'
      ),
      'normal'
    );
    harness.remount();
    const plain = await mount(workpieceModel('iterative-result'));
    assert.ok(!query(plain, '[data-iterative-session-circumstance]'), 'none without circumstances');
  });

  it('reaches each circumstance View Lab case’s selector in the state the case renders', async () => {
    const selectorOf = (id) =>
      VIEW_LAB_CASES.find((entry) => entry.id === `player-journal-iterative-${id}`).expectSelector;
    const ledger = pressed('ledger', 2);
    const penalty = pressed('penalty', -2);
    const frames = [
      ['circumstance', circumstanceRun('working')],
      ['circumstance-follow', circumstanceRun('follow')],
      ['circumstance-rolled', circumstanceRun('rolled')],
      ['circumstance-ended', circumstanceRun('ended')],
      ['circumstance-resting', circumstanceRun('resting')],
      ['circumstance-due', circumstanceRun('due')],
      ['circumstance-ledger', ledger, noticeOf(ledger)],
      ['circumstance-penalty', penalty, noticeOf(penalty)],
      ['circumstance-next-notice', ledger, noticeOf(ledger)],
      ['circumstance-table', ledger],
      ['circumstance-needs', circumstanceRun('needs')],
    ];
    for (const [id, run, notice = null] of frames) {
      const root = await mountAt(run, WORKPIECE_NOW, journalFor(run, { notice }));
      assert.ok(Boolean(query(root, selectorOf(id))), `${id} reaches its selector`);
      harness.remount();
    }
  });
});

describe('The Workpiece prerequisites, contributions and Modifiers', () => {
  before(async () => {
    await harness.setup();
    installEnv({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => teardown());

  const selectorOf = (id) =>
    VIEW_LAB_CASES.find((entry) => entry.id === `player-journal-iterative-${id}`).expectSelector;
  /** The text a key draws once the product fills its slots from `data`. */
  const R = (key, data = {}) => rendered(K(key), data);
  const named = (counter, value) => R('Counter.Named', { counter, value });
  /** Whether each piece is drawn, in order, in `text`; the list joiners fold into the slots around them. */
  const drawnInOrder = (text, pieces) =>
    pieces.every((piece, index) => {
      const at = text.indexOf(piece);
      return at !== -1 && (index === 0 || at > text.indexOf(pieces[index - 1]));
    });
  const heatPart = (value, parts = R('Meta.StartPart', { component: 'Iron bar', delta: '+4' })) =>
    R('Meta.StartParts', { counter: 'Heat', parts, value });
  /** The boundary run once its next step began through the lab's own command, Iron bar adding 4. */
  const begun = () =>
    workpieceModel('iterative-step-started-rules', {
      mutate: (run) => {
        const reply = iterativeFixtureCommand({
          state: 'iterative-step-started-rules',
          command: { action: 'beginStep' },
          container: null,
          run,
          now: WORKPIECE_NOW,
          actor: null,
          persist: () => {},
        });
        assert.equal(reply.success, true, JSON.stringify(reply));
      },
    });
  const adjustedRun = () => pressedModel('iterative-adjusted', { actionId: 'stoke' });
  const resultOf = (run) => {
    const row = run.iterative.attempts[0];
    return resultNotice({
      reason: 'no-check',
      row,
      fallback: { action: row.action, session: row.sessionNumber },
      replayed: false,
      localize: workpieceKeyedLocalize,
    });
  };

  it('draws a gated card disabled, saying which prerequisite it needs, and never presses it', async () => {
    const run = workpieceModel('iterative-prerequisite-card');
    const journal = journalFor(run);
    const root = await mount(run, journal);
    const planish = card(root, 'planish');
    assert.equal(planish.getAttribute('data-iterative-card-note'), 'prerequisite');
    assert.equal(planish.getAttribute('data-iterative-card-state'), 'disabled');
    assert.ok(planish.textContent.includes(R('Card.Needs', { needs: 'Guild crafter' })));
    query(planish, 'button').click();
    assert.deepEqual(journal.calls.takeAction, [], 'a gated card takes nothing');
    assert.equal(card(root, 'hammer').getAttribute('data-iterative-card-state'), 'ready');
  });

  it('states a prerequisite refusal in the notice', async () => {
    const run = workpieceModel('iterative-refusal-prerequisite-unmet');
    const hammer = run.iterative.cards.find((entry) => entry.actionId === 'hammer');
    const reply = {
      success: false,
      reason: 'prerequisite-unmet',
      detail: { actionId: 'hammer', prerequisiteIds: ['lab-guild-crafter'] },
    };
    const notice = refusalNotice(reply, {
      card: hammer,
      counters: run.iterative.counterLabels,
      localize: workpieceKeyedLocalize,
      generic: 'Crafting failed.',
    });
    const root = await mount(run, journalFor(run, { notice }));
    const shown = query(root, '[data-iterative-notice="refusal"]');
    assert.equal(shown.getAttribute('data-iterative-reason'), 'prerequisite-unmet');
    assert.ok(
      mentions(shown.textContent, 'FABRICATE.App.Journal.Reason.IterativePrerequisiteUnmet')
    );
    assert.doesNotMatch(shown.textContent, /lab-guild-crafter/, 'never the raw id');
  });

  it('names a contribution in "Started with", the contributed counter its own node', async () => {
    const root = await mount(workpieceModel('iterative-start-rules'));
    const line = query(root, '[data-iterative-started-with]');
    assert.ok(mentions(line.textContent, K('Meta.StartedWith')));
    assert.ok(
      drawnInOrder(line.textContent, [named('Shape', 0), named('Integrity', 12), heatPart(64)]),
      'the caption names the counters in order'
    );
    const parts = [...line.querySelectorAll('[data-start-part]')];
    assert.deepEqual(
      parts.map((part) => [part.getAttribute('data-start-part'), part.textContent]),
      [['heat', heatPart(64)]]
    );
    assert.ok(line.parentElement.textContent.includes(R('Meta.HiddenOne', { count: 1 })));
    assert.doesNotMatch(line.parentElement.textContent, /Qzx|7731/);
  });

  it('names a contribution in the step-started notice', async () => {
    const run = begun();
    const notice = startedNotice(run.iterative, workpieceKeyedLocalize);
    const root = await mount(run, journalFor(run, { notice }));
    const shown = query(root, '[data-iterative-notice="started"]');
    const part = query(shown, '[data-start-part="heat"]');
    assert.equal(part.textContent, heatPart(39));
    // The prose stays the detail; only the counter clause is evidence.
    const detail = query(shown, '.fab-notice-detail');
    assert.equal(detail.textContent.trim(), R('Notice.StartedDetailBare'));
    const started = query(shown, '[data-iterative-started-with]').textContent;
    assert.ok(mentions(started, K('Notice.StartedCounters')));
    assert.ok(drawnInOrder(started, [named('Shape', 60), named('Integrity', 9), heatPart(39)]));
    assert.ok(started.includes('"index":"2"'), 'the step it starts');
    assert.ok(!detail.querySelector('[data-iterative-started-with]'), 'not inside the detail');
  });

  it('names the Modifier an attempt applied beside the delta it moved, in the ledger', async () => {
    const run = adjustedRun();
    const root = await mount(run, journalFor(run, { notice: resultOf(run) }));
    const ledger = query(root, '[data-iterative-notice="result"] [data-iterative-ledger]');
    const adjusted = all(ledger, '[data-iterative-ledger-adjusted]');
    assert.deepEqual(
      adjusted.map((chip) => [
        chip.getAttribute('data-iterative-ledger-adjusted'),
        chip.textContent,
      ]),
      [
        [
          'heat',
          R('Ledger.Adjusted', {
            adjustments: 'Bellows',
            delta: R('Chip.Add', { amount: 26, counter: 'Heat' }),
          }),
        ],
      ]
    );
    assert.equal((ledger.textContent.match(/Bellows/g) ?? []).length, 1, 'only that delta');
  });

  it('reaches each View Lab case’s selector in the state the case renders', async () => {
    const pressed = adjustedRun();
    const started = begun();
    const refused = workpieceModel('iterative-refusal-prerequisite-unmet');
    const frames = [
      ['prerequisite-card', workpieceModel('iterative-prerequisite-card')],
      [
        'prerequisite-refused',
        refused,
        refusalNotice(
          { success: false, reason: 'prerequisite-unmet', detail: {} },
          { localize: workpieceKeyedLocalize, generic: '' }
        ),
      ],
      ['start-rules', workpieceModel('iterative-start-rules')],
      ['step-started-rules', started, startedNotice(started.iterative, workpieceKeyedLocalize)],
      ['modifier-ledger', pressed, resultOf(pressed)],
    ];
    for (const [id, run, notice = null] of frames) {
      const root = await mount(run, journalFor(run, { notice }));
      assert.ok(Boolean(query(root, selectorOf(id))), `${id} reaches its selector`);
      harness.remount();
    }
  });
});
