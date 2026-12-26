/**
 * Checks › Gathering's five tabs in each gathering mode, mounted: every tab has a body and states
 * its mode, a d100 tab's callout button opens The roll, d100's Outcomes reads the tasks it is
 * given, and no rail says an attempt that rolls has no roll.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import {
  sandboxChoices,
  sandboxReadout,
} from '../../src/ui/svelte/apps/manager/checks/gathering/gatheringSandboxModel.js';
import { gatheringActivation } from '../../src/ui/svelte/apps/manager/checks/gatheringCheckActivation.js';
import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { chooseSelectOption, selectTriggerText } from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-checks-gathering-tabs-',
  rawModules: [
    ...CHECK_EDITOR_RAW_MODULES,
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/model/macroReference.js',
  ],
  compiledModules: [
    ...CHECK_EDITOR_COMPILED_MODULES,
    'src/ui/svelte/apps/manager/checks/CheckModeCallout.svelte',
    'src/ui/svelte/apps/manager/checks/ChecksView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/ChecksView.svelte',
});

const CHECKS = 'FABRICATE.Admin.Manager.Checks';
const SECTIONS = ['roll', 'outcomes', 'triggers', 'modifiers', 'on-failure'];
const MODES = ['simple', 'd100', 'routed', 'progressive'];
const routed = {
  rollFormula: '1d20',
  type: 'relative',
  dc: 15,
  relativeOutcomes: [{ id: 'pass', name: 'Pass', offset: 0, success: true }],
  checkBreakage: { triggers: [] },
};
const progressive = { rollFormula: '1d20', awardMode: 'equal', checkBreakage: { triggers: [] } };
const simple = {
  rollFormula: '1d20',
  dc: 15,
  thresholdMode: 'meet',
  checkBreakage: { triggers: [] },
};
// What a rail would say of an activity that rolls nothing.
const NO_ROLL_KEYS = [
  `${CHECKS}.Simulator.NoCheck`,
  `${CHECKS}.Odds.NoCheck`,
  `${CHECKS}.Digest.Off`,
];

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  globalThis.game.actors = { contents: [], get: () => undefined };
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

async function settle() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    flushSync();
    await tick();
  }
}

/** Mount Checks › Gathering in a stored `mode`, recording which target each opener was asked for. */
/** d100's rail is the sandbox alone: one with nothing to roll and nothing held. */
const idleSandbox = (mode) => ({
  choices: sandboxChoices({ tasks: [], environments: [] }),
  rolling: false,
  chooseTask() {},
  chooseEnvironment() {},
  resultFor: () => null,
  readout: (preview) => sandboxReadout(null, { preview, mode }),
  roll() {},
});

async function mountMode(mode, { active = true, ...props } = {}) {
  const opened = [];
  const root = await harness.mount({
    activity: 'gathering',
    features: { salvage: true, gathering: true },
    gatheringResolutionMode: mode,
    gatheringCheckRouted: routed,
    gatheringCheckProgressive: progressive,
    gatheringCheck: {
      drafts: { simple },
      update: {},
      ...(mode === 'd100' && { sandbox: idleSandbox(mode) }),
    },
    activation: { gathering: gatheringActivation({ mode, active, fromSystem: true }) },
    ...props,
    onOpenGatheringSettings: () => {
      opened.push('settings');
    },
    onOpenGatheringTasks: () => {
      opened.push('tasks');
    },
  });
  const open = async (section) => {
    root.querySelector(`[data-checks-section-button="${section}"]`).click();
    await settle();
  };
  return { root, opened, open };
}

/** The tab panel's own content: everything after the heading block. */
function bodyOf(root) {
  const panel = root.querySelector('[role="tabpanel"]');
  return [...panel.children].filter((child) => !child.matches('[data-tab-heading]'));
}

describe('Checks › Gathering tabs', () => {
  for (const mode of MODES) {
    it(`gives every ${mode} tab a body under the mode callout`, async () => {
      const { root, open } = await mountMode(mode);
      for (const section of SECTIONS) {
        await open(section);
        const heading = root.querySelector('[data-tab-heading]');
        assert.ok(
          Boolean(heading?.querySelector(`[data-checks-mode-callout="gathering:${mode}"]`)),
          `${mode} ${section}: the mode callout`
        );
        const body = bodyOf(root);
        assert.ok(body.length > 0, `${mode} ${section}: a body`);
        assert.ok(
          body.some((node) => node.textContent.trim().length > 0),
          `${mode} ${section}: the body says something`
        );
      }
    });
  }

  it('opens The roll from each d100 callout button', async () => {
    const { root, opened, open } = await mountMode('d100');
    for (const section of ['modifiers', 'on-failure']) {
      await open(section);
      const callout = root.querySelector(`[data-gathering-percentile-callout="${section}"]`);
      assert.ok(Boolean(callout), `${section}: the d100 callout`);
      const button = callout.querySelector('[data-gathering-percentile-open]');
      const name = localized(`${CHECKS}.Gathering.D100.OpenRollLabel`);
      assert.equal(button.getAttribute('aria-label'), name, section);
      button.click();
      await settle();
      // The roll is this page's own tab: the button selects it, and its failure rule shows.
      const tab = root.querySelector('[data-checks-section-button="roll"]');
      assert.equal(tab.getAttribute('aria-selected'), 'true', section);
      assert.ok(root.querySelector('[data-gathering-percentile-rule]'), section);
      assert.deepEqual(opened, [], section);
    }
  });

  it("reads d100's Outcomes from the tasks it is given, and opens the tasks when there are none", async () => {
    const tasks = [{ id: 'forage', name: 'Forage', dropRows: [{ id: 'r', dropRate: 40 }] }];
    const odds = { tasks, components: [], rules: {} };
    const { root, open } = await mountMode('d100', {
      gatheringCheck: { drafts: { simple }, update: {}, odds },
    });
    await open('outcomes');
    assert.ok(!root.querySelector('[data-gathering-percentile-callout]'), 'no callout');
    assert.ok(root.querySelector('[data-gathering-odds-task="forage"]'), 'the task row');
    harness.remount();
    const empty = await mountMode('d100');
    await empty.open('outcomes');
    empty.root
      .querySelector(':scope [data-gathering-odds] .fabricate-data-table-status button')
      .click();
    await settle();
    assert.deepEqual(empty.opened, ['tasks']);
  });

  it("counts d100's own triggers on its Triggers tab, as every mode counts its slot's", async () => {
    const face = { id: 'f', condition: { type: 'd100Face', operator: '==', value: 1 } };
    const d100 = { failureRule: 'none', checkBreakage: { triggers: [face, { ...face, id: 'g' }] } };
    const { root } = await mountMode('d100', {
      gatheringCheck: { drafts: { simple, d100 }, update: {} },
    });
    const count = root.querySelector(
      ':scope [data-checks-section-button="triggers"] .manager-editor-tab-count'
    );
    assert.equal(count?.textContent.trim(), '2');
  });

  it('draws no modifier catalogue or failure policy in d100, where neither reaches the roll', async () => {
    const { root, open } = await mountMode('d100');
    await open('modifiers');
    assert.ok(!root.querySelector('[data-crafting-modifier-catalogue]'), 'no catalogue');
    await open('on-failure');
    assert.ok(!root.querySelector('[data-failure-result-policy]'), 'no failure policy');
  });

  for (const mode of ['d100', 'routed', 'progressive', 'simple']) {
    it(`keeps every ${mode} rail from saying an attempt has no roll`, async () => {
      const { root, open } = await mountMode(mode);
      for (const section of SECTIONS) {
        await open(section);
        const rail = root.querySelector('[data-checks-rail]').textContent;
        for (const key of NO_ROLL_KEYS) {
          assert.equal(rail.includes(localized(key)), false, `${mode} ${section}: ${key}`);
        }
      }
    });
  }

  it('keeps the preview panels on a Simple rail whose check is on, and folds Simple and d100 off', async () => {
    const on = (await mountMode('simple')).root;
    for (const hook of ['preview-as', 'simulator', 'odds', 'digest']) {
      assert.ok(Boolean(on.querySelector(`[data-checks-${hook}]`)), `on: ${hook}`);
    }
    for (const mode of ['simple', 'd100']) {
      harness.remount();
      const off = (await mountMode(mode, { active: false })).root;
      for (const hook of ['preview-as', 'simulator', 'odds']) {
        assert.ok(!off.querySelector(`[data-checks-${hook}]`), `${mode} off: ${hook}`);
      }
      assert.ok(Boolean(off.querySelector('[data-checks-digest]')), `${mode} off: the digest`);
    }
  });

  for (const [mode, hooks] of [
    [
      'routed',
      {
        roll: '[data-check-roll-formula]',
        outcomes: '[data-check-type-card]',
        triggers: '[data-check-triggers]',
        modifiers: '[data-crafting-modifier-catalogue]',
        'on-failure': '[data-failure-result-policy]',
      },
    ],
    [
      'simple',
      {
        roll: '[data-check-roll-formula]',
        outcomes: '[data-simple-outcome="failure"]',
        triggers: '[data-check-triggers]',
        modifiers: '[data-crafting-modifier-catalogue]',
        'on-failure': '[data-gathering-failure-result="simple"]',
      },
    ],
    [
      'progressive',
      {
        roll: '[data-check-roll-formula]',
        outcomes: '[data-gathering-award-mode]',
        triggers: '[data-check-triggers]',
        modifiers: '[data-crafting-modifier-catalogue]',
        'on-failure': '[data-gathering-failure-result="progressive"]',
      },
    ],
  ]) {
    it(`gives each ${mode} tab its own editor and keeps its pane lead`, async () => {
      const { root, open } = await mountMode(mode);
      for (const section of SECTIONS) {
        await open(section);
        const panel = root.querySelector('[role="tabpanel"]');
        assert.ok(Boolean(panel.querySelector(hooks[section])), `${mode} ${section}: its editor`);
        for (const [other, hook] of Object.entries(hooks)) {
          if (hook === hooks[section]) continue;
          assert.ok(!panel.querySelector(hook), `${mode} ${section}: not ${other}'s editor`);
        }
        const lead = root.querySelector('.manager-checks-pane-lead');
        assert.ok(Boolean(lead?.textContent.trim()), `${mode} ${section}: the pane lead`);
      }
    });
  }

  it("leads the Triggers tab with the facts gathering's conditions read", async () => {
    const { root, open } = await mountMode('progressive');
    await open('triggers');
    const lead = root.querySelector('.manager-checks-pane-lead')?.textContent ?? '';
    assert.match(lead, /Gathering\.TriggersLeadProgressive/);
  });

  it('blanks the pane lead on d100 alone, where each lead would describe a formula', async () => {
    const { root, open } = await mountMode('d100');
    for (const section of SECTIONS) {
      await open(section);
      assert.ok(!root.querySelector('.manager-checks-pane-lead'), `d100 ${section}: no lead`);
    }
  });

  it('draws no inert failure note in Routed, where a failure result is awarded', async () => {
    const { root, open } = await mountMode('routed');
    await open('on-failure');
    assert.ok(root.querySelector('[data-failure-result-policy]'), 'the policy card');
    assert.ok(!root.querySelector('[data-failure-result-policy-inert]'));
  });

  it('shows the previewed task in the gathering failure feedback', async () => {
    const root = await harness.mount({
      activity: 'gathering',
      features: { salvage: true, gathering: true },
      gatheringResolutionMode: 'routed',
      gatheringCheckRouted: routed,
      activation: { gathering: gatheringActivation({ mode: 'routed', active: true }) },
      previewedGatheringTask: { id: 't1', name: 'Prospect', failureOutcome: { mode: 'text' } },
    });
    root.querySelector('[data-checks-section-button="on-failure"]').click();
    await settle();
    const value = root.querySelector('[data-gathering-failure-outcome-value]');
    assert.ok(value?.textContent.includes('Prospect'), 'the previewed task is named');
    assert.ok(value.textContent.includes(localized(`${CHECKS}.FailureResults.FailureOutcomeText`)));
  });

  it('draws the mode callout on a crafting tab only on The roll', async () => {
    const root = await harness.mount({
      activity: 'crafting',
      features: { salvage: true, gathering: true },
      resolutionMode: 'simple',
      craftingCheckSimple: { rollFormula: '1d20', dc: 15, thresholdMode: 'meet', dcMode: 'static' },
      activation: {},
    });
    for (const section of SECTIONS) {
      root.querySelector(`[data-checks-section-button="${section}"]`).click();
      await settle();
      const callout = root.querySelector('[data-checks-mode-callout]');
      assert.equal(Boolean(callout), section === 'roll', `crafting ${section}`);
    }
  });

  // Simple is judged by its own slot: no other slot's draft marks it, and its own blank formula does.
  for (const active of [true, false]) {
    it(`marks a Simple screen, check ${active ? 'on' : 'off'}, by its own formula alone`, async () => {
      for (const [routedDraft, simpleDraft, marked] of [
        [{ ...routed, rollFormula: '' }, simple, false],
        [{ ...routed, rollFormula: '1d20 +' }, simple, false],
        [routed, { ...simple, rollFormula: '' }, active],
      ]) {
        const { root } = await mountMode('simple', {
          active,
          gatheringCheckRouted: routedDraft,
          gatheringCheck: { drafts: { simple: simpleDraft }, update: {} },
          gatheringTasks: [{ id: 't1', name: 'Forage', resolutionMode: 'simple' }],
        });
        await settle();
        const label = `${active} ${routedDraft.rollFormula} ${simpleDraft.rollFormula}`;
        const badges = root.querySelectorAll(
          ':scope .manager-checks-rail-head .manager-chip.is-warning'
        );
        assert.equal(badges.length > 0, marked, `${label}: the issue badge`);
        harness.remount();
      }
    });
  }

  it('gives a d100 rail its sandbox and digest, but no chance chart', async () => {
    const { root } = await mountMode('d100');
    for (const hook of ['preview-as', 'simulator', 'digest']) {
      assert.ok(root.querySelector(`[data-checks-${hook}]`), hook);
    }
    assert.ok(!root.querySelector('[data-checks-odds]'), 'odds');
    const roll = root.querySelector('[data-checks-digest-row="formula"]').textContent.trim();
    assert.equal(roll, localized(`${CHECKS}.Mode.StateFixedD100`), 'never a formula it keeps');
    assert.ok(Boolean(root.querySelector('[data-checks-active="gathering"]')), 'the switch card');
    assert.ok(Boolean(root.querySelector('[data-checks-docs-link]')), 'the documentation');
  });
});

describe("Checks › Gathering's difficulty", () => {
  const CARD = '[data-check-difficulty-card]';
  const FIXED_BANDS = '[data-gathering-fixed-bands]';
  const legends = (card) =>
    [...card.querySelectorAll(':scope fieldset > legend')].map((legend) =>
      legend.textContent.trim()
    );
  const fixedCopy = (card) =>
    card.querySelector('[data-check-target-source-option="fixed"]').textContent;
  const dcLabel = (card) => card.querySelector('[data-check-dc]').getAttribute('aria-label');
  const SCOPED = {
    task: [`${CHECKS}.Gathering.DcScope.DefaultDc`, `${CHECKS}.Evaluation.SourceFixedDescOverride`],
    system: [`${CHECKS}.Gathering.DcScope.SystemDc`, `${CHECKS}.Evaluation.SourceFixedDescSystem`],
  };
  // A stored dynamic DC and macro, which gathering never reads.
  const dynamic = { dcMode: 'dynamic', macroUuid: 'Macro.kept' };

  for (const dcScope of ['task', 'system']) {
    it(`draws Routed's and Simple's card under ${dcScope} with two groups and no macro`, async () => {
      for (const mode of ['routed', 'simple']) {
        const { root } = await mountMode(mode, {
          gatheringCheckRouted: { ...routed, ...dynamic, dcScope },
          gatheringCheck: { drafts: { simple: { ...simple, ...dynamic, dcScope } }, update: {} },
        });
        const card = root.querySelector(CARD);
        assert.ok(card, `${mode} draws the Difficulty card`);
        assert.equal(
          card.querySelector('[data-gathering-dc-scope]').dataset.gatheringDcScope,
          dcScope
        );
        assert.deepEqual(
          legends(card),
          [
            localized(`${CHECKS}.Gathering.DcScope.Legend`),
            localized(`${CHECKS}.Evaluation.SourceTitle`),
          ],
          `${mode}: the difficulty source and the target, never how the number is set`
        );
        assert.ok(
          !root.querySelector('[data-dc-mode-option], [data-dynamic-dc]'),
          `${mode}: no macro`
        );
        const [label, copy] = SCOPED[dcScope];
        assert.ok(dcLabel(card).includes(localized(label)), `${mode}: the number's name`);
        assert.ok(fixedCopy(card).includes(`${copy} `), `${mode}: the fixed copy`);
        assert.ok(!root.querySelector(FIXED_BANDS), `${mode}: no fixed-bands note`);
        harness.remount();
      }
    });
  }

  it('draws a fixed-band Routed roll with the note alone, and the note on no other tab', async () => {
    // Rolled under, so a relative check draws the formula's target chip.
    const under = { ...routed, evaluation: { product: 'sum', direction: 'under' } };
    const HOOKS = [CARD, '[data-check-formula-target]'];
    const relative = await mountMode('routed', { gatheringCheckRouted: under });
    for (const hook of HOOKS) assert.ok(relative.root.querySelector(hook), `relative: ${hook}`);
    assert.ok(relative.root.querySelector('[data-routed-tiers]'), 'relative: the tier list');
    harness.remount();
    const fixed = {
      ...under,
      type: 'fixed',
      fixedOutcomes: [{ id: 'f', name: 'Pass', start: 1, end: 20, success: true }],
    };
    const { root, open } = await mountMode('routed', { gatheringCheckRouted: fixed });
    assert.ok(root.querySelector(FIXED_BANDS), 'the note naming the bands');
    // A relative roll draws the tier list a task picks from; the fixed roll draws none.
    for (const hook of [...HOOKS, '[data-routed-tiers]', '[data-preview-against]']) {
      assert.ok(!root.querySelector(hook), `no ${hook}`);
    }
    for (const section of SECTIONS.slice(1)) {
      await open(section);
      assert.ok(!root.querySelector(FIXED_BANDS), `no note on ${section}`);
    }
  });

  // Routed's tier list is `data-routed-tiers`, Simple's `data-static-dc`, as on Checks › Crafting.
  const TIER_LIST = { routed: '[data-routed-tiers]', simple: '[data-static-dc]' };
  const TIERS = [{ id: 'hard', name: 'Hard', dc: 19 }];
  const mountTiers = (mode, slot, written) =>
    mountMode(mode, {
      gatheringCheckRouted: { ...routed, ...slot },
      onUpdateGatheringCheckRouted: (next) => {
        written.push(next);
      },
      gatheringCheck: {
        drafts: { simple: { ...simple, ...slot } },
        update: {
          simple: (next) => {
            written.push(next);
          },
        },
      },
    });

  for (const mode of ['routed', 'simple']) {
    it(`draws ${mode}'s task difficulty tiers while each task's own difficulty is read`, async () => {
      const written = [];
      const { root } = await mountTiers(mode, { tiers: TIERS }, written);
      const list = root.querySelector(TIER_LIST[mode]);
      assert.ok(list, 'the tier list');
      const copy = list.querySelector('.manager-checks-card-head').textContent;
      for (const key of ['Title', 'Lead']) {
        assert.ok(copy.includes(localized(`${CHECKS}.Gathering.Tiers.${key}`)), key);
      }
      assert.ok(list.querySelector('[data-tier-row="hard"]'), 'the stored tier');
      list.querySelector('[data-add-tier]').click();
      await settle();
      assert.deepEqual(
        written.at(-1).tiers.map((tier) => tier.id === 'hard'),
        [true, false],
        'adding a tier writes the slot'
      );
    });

    it(`names what ${mode}'s task writes instead of a tier, by the evaluation`, async () => {
      const cases = [
        [{ evaluation: { product: 'count' } }, 'LeadCount'],
        [{ evaluation: { product: 'sum', target: { source: 'attribute' } } }, 'LeadAttribute'],
      ];
      for (const [slot, key] of cases) {
        const { root } = await mountTiers(mode, { tiers: [], ...slot }, []);
        const list = root.querySelector(TIER_LIST[mode]);
        const copy = list.querySelector('.manager-checks-card-head').textContent;
        assert.ok(copy.includes(localized(`${CHECKS}.Gathering.Tiers.${key}`)), key);
        assert.equal(
          list.querySelector('[data-tiers-empty]').textContent.trim(),
          localized(`${CHECKS}.Gathering.Tiers.Empty`)
        );
        harness.remount();
      }
    });

    it(`draws no ${mode} tier list under one DC for every attempt, and keeps the stored tiers`, async () => {
      const written = [];
      const { root } = await mountTiers(mode, { tiers: TIERS, dcScope: 'system' }, written);
      assert.ok(root.querySelector('[data-check-difficulty-card]'), 'the Difficulty card');
      assert.ok(!root.querySelector(TIER_LIST[mode]), 'no tier list');
      root.querySelector(':scope [data-gathering-dc-scope-option="task"] input').click();
      await settle();
      assert.deepEqual(written.at(-1).tiers, TIERS, 'the tiers a task picks are kept');
    });
  }
});

// A trigger forcing an event no environment can reach warns where triggers are edited.
describe("Checks › Gathering's forced events", () => {
  const forcing = { ...routed, checkBreakage: { triggers: [{ id: 't1', forceEventId: 'quake' }] } };
  const task = { id: 'dig', name: 'Dig', resolutionMode: 'routed' };
  const place = { id: 'mine', compositionMode: 'manual', enabledTaskIds: ['dig'] };
  const reach = (enabledEventIds) => ({
    events: [{ id: 'quake', name: 'Quake' }],
    environments: [{ ...place, enabledEventIds }],
    tasks: [task],
  });
  const notices = (root) =>
    [...root.querySelectorAll('[data-checks-section-notice]')].map((notice) =>
      notice.getAttribute('data-checks-section-notice')
    );

  it('names an unreachable forced event on the Triggers tab, and only there', async () => {
    const gatheringCheck = { drafts: { simple }, update: {}, forcedEvents: reach([]) };
    const { root, open } = await mountMode('routed', {
      gatheringCheckRouted: forcing,
      gatheringCheck,
    });
    await open('triggers');
    assert.deepEqual(notices(root), ['unreachableForcedEvent']);
    const title = root.querySelector('.fab-notice-title').textContent.trim();
    assert.equal(title, localized(`${CHECKS}.Validation.IssueUnreachableForcedEventTitle`));
    await open('roll');
    assert.deepEqual(notices(root), [], 'no other tab carries it');
  });

  it('lists it on the Validation route, beside an unmet tick', async () => {
    const gatheringCheck = { drafts: { simple }, update: {}, forcedEvents: reach([]) };
    const props = { gatheringCheckRouted: forcing, gatheringCheck, activity: 'validation' };
    const { root } = await mountMode('routed', props);
    assert.ok(root.querySelector('[data-issue="unreachableForcedEvent"]'), 'the issue row');
    const tick = root.querySelector('[data-check="forcedEventsReachable"]');
    assert.equal(tick?.dataset.satisfied, 'false');
  });

  it('says nothing once the event is composed beside the task', async () => {
    const gatheringCheck = { drafts: { simple }, update: {}, forcedEvents: reach(['quake']) };
    const { root, open } = await mountMode('routed', {
      gatheringCheckRouted: forcing,
      gatheringCheck,
    });
    await open('triggers');
    assert.deepEqual(notices(root), []);
  });
});

describe("Checks › Gathering's sandbox rail", () => {
  const TASKS = [
    { id: 'moss', name: 'Moss' },
    { id: 'root', name: 'Root' },
  ];
  const place = (id) => ({
    id,
    name: id,
    craftingSystemId: 'sys',
    enabled: true,
    compositionMode: 'manual',
    enabledTaskIds: ['moss', 'root'],
  });
  const face = { id: 'face', condition: { type: 'd100Face', operator: '<=', value: 50 } };
  const other = { ...face, id: 'other' };
  const d100 = { failureRule: 'none', checkBreakage: { triggers: [face, other] } };
  const attempt = {
    mode: 'd100',
    firedIds: ['face'],
    outcome: {
      status: 'succeeded',
      checkResult: {
        data: { d100Face: 30 },
        itemRows: [
          { id: 'r1', name: 'Herb', finalDropRate: 60, dropped: true },
          { id: 'r2', name: 'Root', finalDropRate: 10, dropped: false },
        ],
        events: [],
      },
    },
    stamina: { enabled: false },
    node: { enabled: false },
  };

  /** A sandbox route holding `attempt` for every actor, logging what the rail asks of it. */
  function heldSandbox(mode, slot) {
    const calls = [];
    const log =
      (kind) =>
      (...args) => {
        calls.push([kind, args.at(-1)]);
      };
    const choices = sandboxChoices({
      tasks: TASKS,
      environments: [place('glade'), place('cave')],
      systemId: 'sys',
    });
    return {
      calls,
      sandbox: {
        choices,
        rolling: false,
        chooseTask: log('task'),
        chooseEnvironment: log('place'),
        resultFor: () => attempt,
        readout: (preview) => sandboxReadout(attempt, { preview, mode, slot }),
        roll: log('roll'),
      },
    };
  }

  async function mountHeld() {
    const { sandbox, calls } = heldSandbox('d100', d100);
    const mounted = await mountMode('d100', {
      gatheringCheck: { drafts: { simple, d100 }, update: {}, sandbox },
    });
    return { ...mounted, calls };
  }

  it("draws the attempt's drop rules, hit and missed, and its task and place choices", async () => {
    const { root } = await mountHeld();
    assert.equal(root.querySelectorAll('[data-checks-simulator-drop="hit"]').length, 1);
    assert.equal(root.querySelectorAll('[data-checks-simulator-drop="miss"]').length, 1);
    assert.match(selectTriggerText(root, '[data-checks-sandbox-task]'), /Moss/);
    assert.match(selectTriggerText(root, '[data-checks-sandbox-environment]'), /glade/);
    assert.ok(root.querySelector('[data-checks-sandbox-place]') === null, 'the picker names it');
  });

  it('marks the d100 trigger the attempt fired, and no other', async () => {
    const { root, open } = await mountHeld();
    await open('triggers');
    const fired = (id) =>
      root.querySelector(`:scope [data-trigger="${id}"] [data-rule-row-status]`);
    assert.ok(fired('face') !== null, 'the fired row');
    assert.ok(fired('other') === null, 'the row that did not fire');
  });

  it('rolls through the sandbox, and hands it the task and place a GM picks', async () => {
    const { root, calls } = await mountHeld();
    root.querySelector('[data-checks-simulator-roll]').click();
    await settle();
    chooseSelectOption(root, '[data-checks-sandbox-task]', 'root');
    chooseSelectOption(root, '[data-checks-sandbox-environment]', 'cave');
    await settle();
    assert.deepEqual(calls, [
      ['roll', ''],
      ['task', 'root'],
      ['place', 'cave'],
    ]);
  });
});
