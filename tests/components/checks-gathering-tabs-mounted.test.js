/**
 * Checks › Gathering's five tabs in each gathering mode, mounted: every tab has a body and states
 * its mode, a d100 tab's callout button opens its own target, and no rail says an attempt that
 * rolls has no roll.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import { gatheringActivation } from '../../src/ui/svelte/apps/manager/checks/gatheringCheckActivation.js';
import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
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
async function mountMode(mode) {
  const opened = [];
  const root = await harness.mount({
    activity: 'gathering',
    features: { salvage: true, gathering: true },
    gatheringResolutionMode: mode,
    gatheringCheckRouted: routed,
    gatheringCheckProgressive: progressive,
    activation: { gathering: gatheringActivation({ mode, active: true, fromSystem: true }) },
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

  it('opens each d100 callout button at its own target', async () => {
    const { root, opened, open } = await mountMode('d100');
    const roll = ['roll', `${CHECKS}.Gathering.D100.OpenRollLabel`];
    const expected = {
      outcomes: ['tasks', `${CHECKS}.Gathering.D100.OpenTasksLabel`],
      triggers: roll,
      modifiers: roll,
      'on-failure': roll,
    };
    for (const [section, [target, name]] of Object.entries(expected)) {
      await open(section);
      const callout = root.querySelector(`[data-gathering-percentile-callout="${section}"]`);
      assert.ok(Boolean(callout), `${section}: the d100 callout`);
      const button = callout.querySelector('[data-gathering-percentile-open]');
      assert.equal(button.getAttribute('aria-label'), localized(name), section);
      opened.length = 0;
      button.click();
      await settle();
      if (target === 'roll') {
        // The roll is this page's own tab: the button selects it, and its failure rule shows.
        const tab = root.querySelector('[data-checks-section-button="roll"]');
        assert.equal(tab.getAttribute('aria-selected'), 'true', section);
        assert.ok(root.querySelector('[data-gathering-d100-failure-rule]'), section);
        assert.deepEqual(opened, [], section);
      } else {
        assert.deepEqual(opened, [target], section);
      }
    }
  });

  it('draws no modifier catalogue or failure policy in d100, where neither reaches the roll', async () => {
    const { root, open } = await mountMode('d100');
    await open('modifiers');
    assert.ok(!root.querySelector('[data-crafting-modifier-catalogue]'), 'no catalogue');
    await open('on-failure');
    assert.ok(!root.querySelector('[data-failure-result-policy]'), 'no failure policy');
  });

  for (const mode of ['d100', 'routed', 'progressive']) {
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

  it('draws no preview panels on a Simple rail, which rolls nothing, and keeps its digest', async () => {
    const { root } = await mountMode('simple');
    for (const hook of ['preview-as', 'simulator', 'odds']) {
      assert.ok(!root.querySelector(`[data-checks-${hook}]`), hook);
    }
    assert.ok(Boolean(root.querySelector('[data-checks-digest]')), 'the digest');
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
      'progressive',
      {
        roll: '[data-check-roll-formula]',
        outcomes: '[data-award-mode]',
        triggers: '[data-check-triggers]',
        modifiers: '[data-crafting-modifier-catalogue]',
        'on-failure': '[data-failure-result-policy]',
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

  it('blanks the pane lead on d100 alone, where each lead would describe a formula', async () => {
    const { root, open } = await mountMode('d100');
    for (const section of SECTIONS) {
      await open(section);
      assert.ok(!root.querySelector('.manager-checks-pane-lead'), `d100 ${section}: no lead`);
    }
  });

  for (const mode of ['simple', 'progressive']) {
    it(`notes that the failure policy is kept for Routed by check in ${mode}`, async () => {
      const { root, open } = await mountMode(mode);
      await open('on-failure');
      const note = root.querySelector('[data-failure-result-policy-inert]');
      assert.ok(note?.textContent.includes(localized(`${CHECKS}.FailureResults.InertGathering`)));
    });
  }

  it('draws no inert failure note in Routed by check, where a failure result is awarded', async () => {
    const { root, open } = await mountMode('routed');
    await open('on-failure');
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

  // Until Simple's check has an editor, no other slot's draft is judged by Simple's rules.
  for (const active of [true, false]) {
    it(`marks no issue on a Simple screen, check ${active ? 'on' : 'off'}, whatever the routed draft`, async () => {
      for (const draft of [
        {},
        { ...routed, rollFormula: '' },
        { ...routed, rollFormula: '1d20 +' },
      ]) {
        const root = await harness.mount({
          activity: 'gathering',
          features: { salvage: true, gathering: true },
          gatheringResolutionMode: 'simple',
          gatheringCheckRouted: draft,
          gatheringCheckProgressive: progressive,
          gatheringTasks: [{ id: 't1', name: 'Forage', resolutionMode: 'simple' }],
          activation: {
            gathering: gatheringActivation({ mode: 'simple', active, fromSystem: true }),
          },
        });
        await settle();
        const label = `${active} ${JSON.stringify(draft)}`;
        assert.equal(
          root.querySelectorAll('[data-checks-section-dot]').length,
          0,
          `${label}: no tab mark`
        );
        assert.equal(
          root.querySelector('[data-checks-issue-announcement]').textContent.trim(),
          '',
          `${label}: no issue announced`
        );
        assert.equal(
          root.querySelectorAll(':scope .manager-checks-rail-head .manager-chip.is-warning').length,
          0,
          `${label}: no issue badge`
        );
        harness.remount();
      }
    });
  }

  it('leaves a d100 rail with the switch and the documentation alone', async () => {
    const { root } = await mountMode('d100');
    for (const hook of ['preview-as', 'simulator', 'odds', 'digest']) {
      assert.ok(!root.querySelector(`[data-checks-${hook}]`), hook);
    }
    assert.ok(Boolean(root.querySelector('[data-checks-active="gathering"]')), 'the switch card');
    assert.ok(Boolean(root.querySelector('[data-checks-docs-link]')), 'the documentation');
  });
});
