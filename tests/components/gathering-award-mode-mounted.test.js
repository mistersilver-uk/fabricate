/**
 * Progressive's award cards and comparison, mounted through Checks › Gathering's editor: Outcomes
 * draws the three cards and the worked example, The roll draws the comparison beside the formula,
 * a partial award makes the comparison unavailable with its reason tied to it, and leaving Partial
 * hands back Meets or beats. Each choice is handed to the caller whole; nothing is written here.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const GATHERING = 'src/ui/svelte/apps/manager/checks/gathering';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-award-mode-',
  rawModules: [
    ...CHECK_EDITOR_RAW_MODULES,
    'src/ui/svelte/apps/manager/gathering-settings/gatheringRuleDefs.js',
    'src/ui/svelte/components/stepperLabels.js',
    `${GATHERING}/gatheringAwardExample.js`,
    'src/utils/progressiveStageThresholds.js',
  ],
  compiledModules: [
    ...CHECK_EDITOR_COMPILED_MODULES,
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/Caption.svelte',
    'src/ui/svelte/components/KickerHeading.svelte',
    'src/ui/svelte/components/ListRow.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    ...[
      'GatheringCheckEditor',
      'GatheringD100Callout',
      'GatheringD100Roll',
      'GatheringAwardMode',
      'GatheringAwardComparison',
    ].map((name) => `${GATHERING}/${name}.svelte`),
  ],
  componentPath: `${GATHERING}/GatheringCheckEditor.svelte`,
});

const KEY = 'FABRICATE.Admin.Manager.Checks.Gathering.Award.';

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

async function settle() {
  flushSync();
  await tick();
  flushSync();
}

/** Mount Progressive's `section` over `progressive`, logging each draft handed back. */
async function mountProgressive(section, progressive) {
  const handed = [];
  const root = await harness.mount({
    mode: 'progressive',
    section,
    drafts: { progressive: { rollFormula: '1d20', ...progressive } },
    update: {
      progressive: (next) => {
        handed.push(next);
      },
    },
  });
  const choose = async (attr, value) => {
    const input = root.querySelector(`[${attr}="${value}"] input`);
    input.checked = true;
    input.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    await settle();
  };
  return { root, handed, choose };
}

const cardOf = (root) =>
  root.querySelector('[data-gathering-award-mode]')?.dataset.gatheringAwardMode;
const steps = (root) =>
  [...root.querySelectorAll('[data-gathering-award-step]')].map(
    (row) => row.dataset.gatheringAwardStep
  );

describe('Progressive Outcomes', () => {
  it('draws the three award cards in order and marks the stored one', async () => {
    const { root } = await mountProgressive('outcomes', {
      awardMode: 'exceed',
      awardStages: 'highest',
    });
    const options = [...root.querySelectorAll('[data-gathering-award-option]')];
    assert.deepEqual(
      options.map((option) => option.dataset.gatheringAwardOption),
      ['all', 'highest', 'partial']
    );
    assert.equal(cardOf(root), 'highest');
    assert.match(options[1].textContent, new RegExp(localized(`${KEY}Highest`)));
    // How a step is covered is said once, under the cards, by the comparison The roll sets.
    const covered = root.querySelectorAll('[data-gathering-award-covered]');
    assert.equal(covered.length, 1);
    assert.match(covered[0].textContent, new RegExp(localized(`${KEY}CoveredBeat`)));
    assert.ok(
      options.every((option) => !option.textContent.includes(localized(`${KEY}CoveredBeat`))),
      'no card repeats how a step is covered'
    );
    assert.ok(
      root.querySelector('[data-gathering-award-footer]'),
      'the footer names the task list'
    );
    assert.ok(!root.querySelector('[data-progressive-check-editor]'), 'no shared award editor');
  });

  it('says how the partial card covers a step', async () => {
    const { root } = await mountProgressive('outcomes', { awardMode: 'partial' });
    const covered = root.querySelector('[data-gathering-award-covered]');
    assert.equal(covered.dataset.gatheringAwardCovered, 'partial');
    assert.match(covered.textContent, new RegExp(localized(`${KEY}CoveredPartial`)));
  });

  it('works the example by the chosen card', async () => {
    const highest = await mountProgressive('outcomes', { awardStages: 'highest' });
    assert.deepEqual(steps(highest.root), ['met', 'met', 'granted', 'short']);
    await harness.remount();
    const partial = await mountProgressive('outcomes', { awardMode: 'partial' });
    assert.deepEqual(steps(partial.root), ['granted', 'granted', 'granted', 'partial']);
  });

  it('hands back the whole draft for each card, restoring Meets or beats after Partial', async () => {
    const { handed, choose } = await mountProgressive('outcomes', { awardMode: 'partial' });
    await choose('data-gathering-award-option', 'highest');
    assert.deepEqual(handed.at(-1), {
      rollFormula: '1d20',
      awardMode: 'equal',
      awardStages: 'highest',
    });

    await harness.remount();
    const kept = await mountProgressive('outcomes', { awardMode: 'exceed' });
    await kept.choose('data-gathering-award-option', 'highest');
    assert.equal(kept.handed.at(-1).awardMode, 'exceed');
    await kept.choose('data-gathering-award-option', 'partial');
    assert.deepEqual(kept.handed.at(-1).awardMode, 'partial');
  });
});

describe('Progressive The roll', () => {
  it('draws the comparison after the formula and hands back the chosen award mode', async () => {
    const { root, handed, choose } = await mountProgressive('roll', { awardStages: 'highest' });
    const editor = root.querySelector('[data-progressive-check-editor]');
    const comparison = root.querySelector('[data-gathering-award-comparison]');
    assert.ok(editor && comparison);
    assert.equal(
      editor.compareDocumentPosition(comparison) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      globalThis.Node.DOCUMENT_POSITION_FOLLOWING
    );
    assert.equal(comparison.dataset.gatheringAwardComparison, 'equal');
    assert.ok(!root.querySelector('[data-gathering-award-comparison-reason]'), 'no reason drawn');
    await choose('data-gathering-award-comparison-option', 'exceed');
    assert.deepEqual(handed.at(-1), {
      rollFormula: '1d20',
      awardMode: 'exceed',
      awardStages: 'highest',
    });
  });

  it('under a partial award makes both choices unavailable and ties the reason to them', async () => {
    const { root, handed } = await mountProgressive('roll', { awardMode: 'partial' });
    const comparison = root.querySelector('[data-gathering-award-comparison]');
    assert.equal(comparison.dataset.gatheringAwardComparison, 'partial');
    const radios = [...comparison.querySelectorAll('input[type="radio"]')];
    assert.equal(radios.length, 2);
    assert.ok(radios.every((radio) => radio.disabled));
    const reason = comparison.querySelector('[data-gathering-award-comparison-reason]');
    assert.equal(reason.textContent.trim(), localized(`${KEY}ComparisonPartial`));
    const group = comparison.querySelector('[aria-describedby]');
    assert.equal(group.getAttribute('aria-describedby'), reason.id);
    // A press on a disabled radio does nothing.
    comparison
      .querySelector(':scope [data-gathering-award-comparison-option="exceed"] input')
      .click();
    await settle();
    assert.deepEqual(handed, []);
  });
});
