/**
 * A gathering roll prompt under Player picks, mounted: the descriptor gathering's engine builds
 * goes through the Journal's prompt into the real RollPrompt, as crafting's does.
 */
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { flushSync } from 'svelte';

import { promptJournalStageCheck } from '../../src/bootstrap/journalOperations.js';
import { prepareGatheringModifiers } from '../../src/systems/versionedCheckDescriptor.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { createRollPromptDrivers } from '../helpers/rollPromptCopy.js';
import {
  ROLL_PROMPT_COMPILED_MODULES,
  ROLL_PROMPT_PATH as PROMPT,
  ROLL_PROMPT_RAW_MODULES,
} from '../helpers/rollPromptHarnessModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-picks-',
  componentPath: PROMPT,
  rawModules: ROLL_PROMPT_RAW_MODULES,
  compiledModules: ROLL_PROMPT_COMPILED_MODULES,
  rootClass: 'fabricate fabricate-app',
});
const { openThroughEntry, settleUi } = createRollPromptDrivers(harness, PROMPT);

const SYSTEM = {
  id: 'system',
  modifiers: [
    { id: 'steady', label: 'Steady hands', expression: '2' },
    { id: 'keen', label: 'Keen eye', expression: '@abilities.wis.mod' },
    { id: 'lucky', label: 'Lucky', expression: '1d4' },
  ],
  gatheringCraftingCheck: {
    defaultModifierPolicy: 'playerPicks',
    defaultModifierIds: ['steady', 'keen', 'lucky'],
    maxModifierPicks: 2,
    simple: { rollFormula: '1d20', dc: 15 },
  },
};
const ACTOR = { name: 'Brenna', getRollData: () => ({ abilities: { wis: { mod: 3 } } }) };

/** Foundry's `Roll`, as far as the choice reads it: roll data substituted, flat terms summed. */
class FlatRoll {
  constructor(formula) {
    this.formula = String(formula);
    this.dice = /\d*d\d/.test(this.formula) ? [{}] : [];
    this.total = 0;
  }

  static validate() {
    return true;
  }

  static replaceFormulaData(formula, data) {
    return String(formula).replaceAll(/@([\w.]+)/g, (_m, path) =>
      String(path.split('.').reduce((value, key) => value?.[key], data) ?? 0)
    );
  }

  evaluateSync() {
    this.total = Number(this.formula.replaceAll(/[()\s]/g, '')) || 0;
    return this;
  }
}

/** Define `Roll` as `value`, or remove it when `value` is undefined. */
function defineRoll(value) {
  if (value === undefined) delete globalThis.Roll;
  else Object.defineProperty(globalThis, 'Roll', { value, configurable: true, writable: true });
}

/** Gathering's public prompt for an open (`secret: false`) or blind run. */
function gatheringPrompt(secret) {
  const modifiers = prepareGatheringModifiers({
    system: SYSTEM,
    task: { id: 'task' },
    actor: ACTOR,
    secret,
    rollFormula: '1d20',
    shown: secret ? '' : '1d20',
    evaluation: { product: 'sum', direction: 'over' },
  });
  return {
    label: 'Forage',
    actorName: secret ? '' : ACTOR.name,
    formula: modifiers.formula,
    displayFormula: secret ? '' : '1d20',
    ...modifiers.promptFields,
  };
}

const boxes = (dialog) => [...dialog.querySelectorAll('input[name="craftingModifier"]')];

describe('gathering roll prompt under Player picks (mounted)', () => {
  let restoreI18n;
  let savedRoll;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
    savedRoll = globalThis.Roll;
    defineRoll(FlatRoll);
  });
  after(() => {
    defineRoll(savedRoll);
    restoreI18n?.();
    harness.teardown();
  });
  beforeEach(() => {
    harness.remount();
    document.body.replaceChildren();
  });

  it('offers the choice as checkboxes in place of the chips, and returns what was picked', async () => {
    const prompt = gatheringPrompt(false);
    const { dialog, pending } = await openThroughEntry(() => promptJournalStageCheck(prompt));
    assert.deepEqual(
      boxes(dialog).map((box) => [box.type, box.value, box.checked]),
      [
        ['checkbox', 'steady', false],
        ['checkbox', 'keen', true],
        ['checkbox', 'lucky', true],
      ],
      'the best legal pick, Keen eye +3 and Lucky +1d4, starts checked, up to the cap of two'
    );
    assert.equal(dialog.querySelector(':scope .formula').textContent, '1d20');
    assert.ok(!dialog.querySelector(':scope .static-modifiers'), 'no chips beside the choice');
    boxes(dialog)[2].click();
    flushSync();
    boxes(dialog)[0].click();
    flushSync();
    dialog.querySelector('form').requestSubmit();
    const answer = await pending;
    assert.equal(answer.confirmed, true);
    assert.deepEqual(answer.chosenModifierIds, ['steady', 'keen']);
  });

  it('confirms the defaults the GM rolls when no answer comes', async () => {
    const prompt = gatheringPrompt(false);
    const { dialog, pending } = await openThroughEntry(() => promptJournalStageCheck(prompt));
    await settleUi();
    dialog.querySelector('form').requestSubmit();
    const answer = await pending;
    assert.deepEqual(answer.chosenModifierIds, prompt.modifierChoice.defaultSelectedIds);
    assert.deepEqual(answer.chosenModifierIds, ['keen', 'lucky']);
  });

  it('offers a blind run no choice and no chips', async () => {
    const prompt = gatheringPrompt(true);
    const { dialog, pending } = await openThroughEntry(() => promptJournalStageCheck(prompt));
    assert.equal(boxes(dialog).length, 0, 'no choice');
    assert.ok(!dialog.querySelector(':scope .static-modifiers'), 'no chips');
    dialog.querySelector('[data-manager-modal-close]').click();
    await pending;
  });
});
