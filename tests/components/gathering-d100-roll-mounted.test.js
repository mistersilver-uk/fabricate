/**
 * d100's The roll, mounted: the failure rule's three cards in order, the bar's stepper only under
 * Below a number and held to 2-99, the caption's count of failing faces, and Modifier mode's two
 * cards. Each choice is handed to the caller whole; nothing is written here.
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
  tmpPrefix: 'fabricate-gathering-d100-roll-',
  rawModules: [
    ...CHECK_EDITOR_RAW_MODULES,
    'src/ui/svelte/apps/manager/gathering-settings/gatheringRuleDefs.js',
    'src/ui/svelte/components/stepperLabels.js',
  ],
  compiledModules: [
    ...CHECK_EDITOR_COMPILED_MODULES,
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/Caption.svelte',
    `${GATHERING}/GatheringD100Roll.svelte`,
  ],
  componentPath: `${GATHERING}/GatheringD100Roll.svelte`,
});

const KEY = 'FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.';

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

/** Mount the page over `rule` and `modifierMode`, logging what each control hands back. */
async function mountRoll(rule, modifierMode = 'additive') {
  const handed = [];
  const root = await harness.mount({
    rule,
    modifierMode,
    onRule: (next) => {
      handed.push(['rule', next]);
    },
    onModifierMode: (next) => {
      handed.push(['mode', next]);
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

const failing = (root) =>
  root.querySelector('[data-gathering-percentile-failing]')?.dataset.gatheringPercentileFailing;

describe("d100's The roll", () => {
  it('offers None, Natural 1 and Below a number, in that order, as stacked cards', async () => {
    const { root } = await mountRoll({ failureRule: 'none', failureBelow: 5 });
    const cards = root.querySelectorAll(
      ':scope [data-gathering-percentile-rule] [data-gathering-percentile-rule-option]'
    );
    assert.deepEqual(
      [...cards].map((card) => card.dataset.gatheringPercentileRuleOption),
      ['none', 'natural1', 'threshold']
    );
    assert.ok(cards[1].textContent.includes(localized(`${KEY}Natural1`)), 'the card is named');
    // Three options stack their chip over the text; Modifier mode's two keep the row layout.
    const group = (card) => root.querySelector(`:scope ${card} .manager-radio-card-group`);
    assert.ok(group('[data-gathering-percentile-rule]').classList.contains('is-stacked'));
    assert.ok(!group('[data-gathering-percentile-modifier-mode]').classList.contains('is-stacked'));
  });

  it('counts the failing faces in its caption, for each rule', async () => {
    for (const [rule, faces] of [
      [{ failureRule: 'none', failureBelow: 5 }, '0'],
      [{ failureRule: 'natural1', failureBelow: 40 }, '1'],
      [{ failureRule: 'threshold', failureBelow: 2 }, '1'],
      [{ failureRule: 'threshold', failureBelow: 99 }, '98'],
    ]) {
      const { root } = await mountRoll(rule);
      assert.equal(failing(root), faces, JSON.stringify(rule));
      harness.remount();
    }
  });

  it('draws the bar only under Below a number, and hands back the whole rule', async () => {
    const none = await mountRoll({ failureRule: 'none', failureBelow: 7 });
    assert.ok(
      !none.root.querySelector('[data-gathering-percentile-bar-input]'),
      'no bar under None'
    );
    await none.choose('data-gathering-percentile-rule-option', 'threshold');
    assert.deepEqual(none.handed, [['rule', { failureRule: 'threshold', failureBelow: 7 }]]);
    harness.remount();

    const below = await mountRoll({ failureRule: 'threshold', failureBelow: 7 });
    const input = below.root.querySelector('[data-gathering-percentile-bar-input]');
    assert.ok(input, 'the bar');
    assert.equal(input.getAttribute('min'), '2');
    assert.equal(input.getAttribute('max'), '99');
    for (const [typed, held] of [
      ['150', 99],
      ['1', 2],
      ['40', 40],
    ]) {
      input.value = typed;
      input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
      await settle();
      assert.deepEqual(below.handed.at(-1), [
        'rule',
        { failureRule: 'threshold', failureBelow: held },
      ]);
    }
  });

  it("hands back the Modifier mode chosen, and names each mode's effect on its card", async () => {
    const { root, handed, choose } = await mountRoll(
      { failureRule: 'none', failureBelow: 5 },
      'multiplicative'
    );
    const card = root.querySelector('[data-gathering-percentile-modifier-mode]');
    assert.equal(card.dataset.gatheringPercentileModifierMode, 'multiplicative');
    for (const [mode, key] of [
      ['additive', 'ModifierAdditive'],
      ['multiplicative', 'ModifierMultiplicative'],
    ]) {
      const option = card.querySelector(`[data-gathering-percentile-modifier-option="${mode}"]`);
      assert.ok(
        option.textContent.includes(
          localized(`FABRICATE.Admin.Manager.Environment.Rules.Effective.${key}`)
        ),
        `${mode} names its effect`
      );
    }
    await choose('data-gathering-percentile-modifier-option', 'additive');
    assert.deepEqual(handed, [['mode', 'additive']]);
  });
});
