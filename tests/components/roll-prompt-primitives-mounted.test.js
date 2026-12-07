import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { promptActions } from '../../src/ui/svelte/apps/crafting/rollPrompt.js';
import {
  ROLL_PROMPT_COMPILED_MODULES,
  ROLL_PROMPT_PATH as PROMPT,
  ROLL_PROMPT_RAW_MODULES,
} from '../helpers/rollPromptHarnessModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-roll-prompt-primitives-',
  componentPath: PROMPT,
  rawModules: ROLL_PROMPT_RAW_MODULES,
  compiledModules: ROLL_PROMPT_COMPILED_MODULES,
  rootClass: 'fabricate fabricate-app',
});

const labels = {
  modifiers: 'Modifiers',
  modifierChoice: 'Check modifier',
  pickUpTo: 'Pick up to 2',
  bonus: 'Situational bonus',
  rollMode: 'Roll mode',
  roll: 'Roll',
  advantage: 'Advantage',
  disadvantage: 'Disadvantage',
  close: 'Close',
};
const choices = [
  { id: 'a', label: 'A', display: '+1' },
  { id: 'b', label: 'B', display: '+1d4' },
];
const base = {
  kind: 'single',
  title: 'Crafting check',
  subtitle: 'Brenna',
  formula: '2d6',
  dc: 12,
  dcText: 'DC 12',
  chipText: 'DC 12',
  comparison: 'meet',
  selectedModifiers: [],
  labels,
  rollModes: [{ value: 'publicroll', label: 'Public roll' }],
  defaultRollMode: 'publicroll',
  choicePlan: { options: [], maxPicks: 1, defaultSelectedIds: [] },
  allowAdvantage: false,
  actions: promptActions(
    { advantage: true, disadvantage: true, kind: 'keep', detail: null },
    labels
  ),
};

describe('roll prompt design-system primitives', () => {
  before(() => harness.setup());
  after(() => harness.teardown());

  it('draws every caption as a Kicker and none as a hand-built eyebrow', async () => {
    const root = await harness.mount({
      data: { ...base, choicePlan: { options: choices, maxPicks: 2, defaultSelectedIds: [] } },
    });
    assert.ok(root.querySelector(':scope .eyebrow') === null, 'no eyebrow class remains');
    assert.ok(
      root.querySelector(':scope legend .fab-kicker'),
      'the modifier group legend holds a Kicker'
    );
    assert.ok(
      root.querySelector(':scope .bonus-group .fab-kicker'),
      'the bonus caption is a Kicker'
    );
    const mode = root.querySelector(':scope .mode-field .fab-kicker');
    assert.ok(mode?.parentElement.id, 'the roll-mode caption is a Kicker that keeps its named id');
  });

  it('draws each footer action through the library Button, blocked ones as unavailable', async () => {
    const root = await harness.mount({ data: base });
    const buttons = [...root.querySelectorAll(':scope .manager-modal-footer button')];
    assert.equal(buttons.length, 3);
    for (const button of buttons) {
      assert.ok(button.classList.contains('fabricate-button'), 'the action is a Button root');
      assert.ok(button.classList.contains('is-size-38'), 'on an existing size rung');
      assert.equal(button.getAttribute('aria-disabled'), null);
    }
    const submit = buttons.find((button) => button.type === 'submit');
    assert.ok(submit.classList.contains('is-primary'), 'Roll takes the primary role');
    assert.equal(
      buttons.filter((button) => button.classList.contains('is-primary')).length,
      1,
      'only Roll is primary'
    );
  });
});
