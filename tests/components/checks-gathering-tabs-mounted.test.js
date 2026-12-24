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
    onOpenGatheringSettings: () => opened.push('settings'),
    onOpenGatheringTasks: () => opened.push('tasks'),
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
    const expected = {
      outcomes: ['tasks', `${CHECKS}.Gathering.D100.OpenTasksLabel`],
      triggers: ['settings', `${CHECKS}.Mode.OpenResolutionModeLabel`],
      modifiers: ['settings', `${CHECKS}.Gathering.D100.OpenSettingsLabel`],
      'on-failure': ['settings', `${CHECKS}.Gathering.D100.OpenSettingsLabel`],
    };
    for (const [section, [target, name]] of Object.entries(expected)) {
      await open(section);
      const callout = root.querySelector(`[data-gathering-percentile-callout="${section}"]`);
      assert.ok(Boolean(callout), `${section}: the d100 callout`);
      const button = callout.querySelector('[data-gathering-percentile-open]');
      assert.equal(button.getAttribute('aria-label'), localized(name), section);
      opened.length = 0;
      button.click();
      assert.deepEqual(opened, [target], section);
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

  it('leaves a d100 rail with the switch and the documentation alone', async () => {
    const { root } = await mountMode('d100');
    for (const hook of ['preview-as', 'simulator', 'odds', 'digest']) {
      assert.ok(!root.querySelector(`[data-checks-${hook}]`), hook);
    }
    assert.ok(Boolean(root.querySelector('[data-checks-active="gathering"]')), 'the switch card');
    assert.ok(Boolean(root.querySelector('[data-checks-docs-link]')), 'the documentation');
  });
});
