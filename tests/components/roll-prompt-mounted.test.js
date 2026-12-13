import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after, beforeEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import { flushSync } from 'svelte';

import { promptJournalStageCheck } from '../../src/bootstrap/journalOperations.js';
import { intersectAdvantageOffers } from '../../src/systems/checkAdvantage.js';
import { describeD100Check } from '../../src/systems/gatheringD100Check.js';
import {
  buildBulkPromptData,
  buildSinglePromptData,
  promptActions,
  promptBulkCheckRoll,
  promptCheckRoll,
} from '../../src/ui/svelte/apps/crafting/rollPrompt.js';
import { openRollPromptModal } from '../../src/ui/svelte/apps/crafting/rollPromptHost.js';
import { installKeyedI18n, mentions, rendered as render } from '../helpers/localizedCopy.js';
import { pressPointer } from '../helpers/pointerPress.js';
import {
  actionName,
  DECISION,
  createRollPromptDrivers,
  countLine,
  countNote,
  dcChip,
  diceCopy,
  faceClause,
  lineOf,
  offerFor,
  promptCopy,
  signedStep,
  sumOver,
  sumUnder,
  targetChip,
  targetSource,
} from '../helpers/rollPromptCopy.js';
import { stubI18n } from '../helpers/rollPromptDialogStub.js';
import {
  ROLL_PROMPT_COMPILED_MODULES,
  ROLL_PROMPT_PATH as PROMPT,
  ROLL_PROMPT_RAW_MODULES,
} from '../helpers/rollPromptHarnessModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-roll-prompt-',
  componentPath: PROMPT,
  rawModules: ROLL_PROMPT_RAW_MODULES,
  compiledModules: ROLL_PROMPT_COMPILED_MODULES,
  rootClass: 'fabricate fabricate-app',
});

const RP = 'FABRICATE.App.RollPrompt';
const labels = {
  modifiers: 'Modifiers', modifierChoice: 'Probe modifier', unnamedModifier: 'Probe unnamed',
  unnamedSubject: 'Unnamed item', dcValue: 'DC {dc}', pickUpTo: 'Probe cap 2',
  eachAdds: 'Each adds', bonus: 'Situational bonus', bonusPlaceholder: '+2 or 1d4',
  bonusHelp: 'A bonus adds', rollMode: 'Probe mode', meet: 'meet or beat', exceed: 'beat',
  bulkNote: 'One choice applies to all', bulkRows: 'Probe batch', noCheck: 'No check',
  noSingleTarget: 'No single target', roll: 'Roll', advantage: 'Advantage', disadvantage: 'Disadvantage', close: 'Close',
};
const EXCEED_CHIP = dcChip(12, 'exceed');
const modes = [{ value: 'publicroll', label: 'Public roll' }, { value: 'gmroll', label: 'Private GM roll' }];
const choices = [
  { id: 'a', label: 'A', display: '+1' },
  { id: 'b', label: 'B', display: '+1d4' },
  { id: 'c', label: 'C', display: '+3' },
];
const noChoice = { options: [], maxPicks: 1, defaultSelectedIds: [] };
const base = {
  kind: 'single', title: 'Probe check', subtitle: 'Brenna · Forge rivets', formula: '2d6 + 3',
  dc: 12, dcText: 'DC 12', chipText: 'DC 12 · meet or beat', comparison: 'meet', selectedModifiers: [], labels, rollModes: modes,
  defaultRollMode: 'publicroll', choicePlan: noChoice, allowAdvantage: false,
  actions: promptActions(null, labels),
};
const bulk = {
  ...base, kind: 'bulk', title: 'Salvage checks', subtitle: 'Brenna · 3 items', subjects: [
    { name: 'Ore', need: { kind: 'dc', dc: 18 }, needText: 'DC 18' },
    { name: 'Scrap', need: { kind: 'noCheck' }, needText: 'Probe no check' },
    { name: 'Map', need: { kind: 'noSingleTarget' }, needText: 'Probe no target' },
  ],
};

const { dialogOf, modeTrigger, keydown, nextFrame, settleUi, chooseRollMode, openThroughHost, openThroughEntry, footerOf, loadPrompt } = createRollPromptDrivers(harness, PROMPT);

describe('mounted roll prompt', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  beforeEach(() => {
    harness.remount();
    document.body.replaceChildren();
  });

  it('renders one header, the actual formula, an info DC chip and named controls', async () => {
    const root = await harness.mount({ data: base });
    const dialog = dialogOf(root);
    assert.equal(dialog.parentElement, root, 'the modal layers inside the app it covers');
    assert.equal(dialog.querySelectorAll('h1, h2, h3, h4').length, 1, 'one header, no second title');
    assert.equal(dialog.querySelector('.manager-modal-title').textContent, base.title);
    assert.equal(dialog.querySelector('.manager-modal-subtitle').textContent, 'Brenna · Forge rivets');
    assert.equal(dialog.querySelector('.formula').textContent, '2d6 + 3');
    assert.ok(!dialog.querySelector('code'), 'the formula is not a core-styled code element');
    const chip = dialog.querySelector('.formula-content .manager-chip');
    assert.equal(chip.textContent.trim(), base.chipText);
    assert.ok(chip.classList.contains('is-info'), chip.className);
    assert.ok(!chip.classList.contains('is-mono'), 'the DC chip is not mono');
    assert.ok(dialog.querySelector('.manager-modal-body > .fabricate-roll-prompt'), 'in a padded body');
    assert.ok(dialog.querySelector('[data-manager-modal-close]').classList.contains('is-size-26'));
    assert.ok(!dialog.querySelector('select'), 'no native select remains');
    const mode = modeTrigger(dialog);
    assert.equal(mode.getAttribute('name'), 'rollMode');
    assert.equal(mode.textContent.trim(), modes[0].label);
    const caption = dialog.querySelector(`[id="${mode.getAttribute('aria-labelledby')}"]`);
    assert.equal(caption?.textContent, labels.rollMode, 'the caption names the roll-mode Select');
  });

  it('shows the exact selected modifiers, naming an unlabelled one and zeroing a non-finite value', async () => {
    const root = await harness.mount({ data: {
      ...base, comparison: 'exceed', chipText: EXCEED_CHIP,
      selectedModifiers: [choices[1], { value: 3 }, { label: 'Odd', value: 'n/a' }],
    } });
    assert.ok(root.textContent.includes(EXCEED_CHIP));
    const chips = [...root.querySelectorAll('.static-modifiers .manager-chip')];
    assert.deepEqual(chips.map((chip) => chip.textContent.trim()), ['B +1d4', `${labels.unnamedModifier} +3`, 'Odd 0']);
    assert.ok(chips[1].querySelector('i.fa-dice-d20'), 'an icon-less modifier takes the d20 glyph');
  });

  it('changes a native radio choice and spaces the legend', async () => {
    const root = await harness.mount({ data: { ...base, choicePlan: { options: choices, maxPicks: 1, defaultSelectedIds: ['b'] } } });
    const radios = [...root.querySelectorAll('input[type="radio"][name="craftingModifier"]')];
    assert.equal(radios.length, 3);
    assert.equal(radios.find((input) => input.checked)?.value, 'b');
    radios[0].click();
    flushSync();
    assert.equal(radios.find((input) => input.checked)?.value, 'a');
    assert.equal(root.querySelector('fieldset legend').textContent, labels.modifierChoice);
  });

  it('caps multipick checkboxes, then releases and replaces a choice', async () => {
    const root = await harness.mount({ data: { ...base, choicePlan: { options: choices, maxPicks: 2, defaultSelectedIds: ['a', 'b'] } } });
    assert.equal(root.querySelector('fieldset legend').textContent, `${labels.modifierChoice} · ${labels.pickUpTo}`);
    const inputs = [...root.querySelectorAll('input[type="checkbox"][name="craftingModifier"]')];
    assert.equal(inputs.length, 3);
    assert.equal(inputs[2].disabled, true);
    assert.equal(inputs[1].getAttribute('aria-label'), 'B +1d4');
    inputs[0].click();
    flushSync();
    assert.equal(inputs[2].disabled, false);
    inputs[2].click();
    flushSync();
    assert.equal(inputs[2].checked, true);
    assert.equal(inputs[0].disabled, true);
  });

  it('lists each bulk need under its kicker and keeps the batch note on a count-only prompt', async () => {
    const root = await harness.mount({ data: bulk });
    const rows = [...root.querySelectorAll('.bulk-row')].map((row) => [
      row.querySelector('.bulk-name').textContent,
      row.querySelector('.bulk-need').textContent,
    ]);
    assert.deepEqual(rows, bulk.subjects.map((subject) => [subject.name, subject.needText]));
    const group = root.querySelector('.bulk-group');
    assert.equal(group.firstElementChild.textContent, labels.bulkRows, 'the kicker sits above the list');
    assert.ok(group.querySelector('.bulk-list + .bulk-note'));
    harness.remount();
    const empty = await harness.mount({ data: { ...bulk, subtitle: '3 items', subjects: [] } });
    assert.ok(!empty.querySelector('.bulk-row'));
    assert.equal(empty.querySelector('.bulk-note')?.textContent, 'One choice applies to all');
    assert.ok(modeTrigger(empty), 'the roll mode is offered without subjects');
  });

  it('keeps Roll the only submit button, between the outer actions, and one Roll for an empty offer', async () => {
    const keep = { advantage: true, disadvantage: true, kind: 'keep', detail: null };
    const root = await harness.mount({ data: { ...base, actions: promptActions(keep, labels) } });
    const actions = [...root.querySelectorAll('.manager-modal-footer button')];
    assert.deepEqual(actions.map((button) => button.dataset.action), ['disadvantage', 'normal', 'advantage']);
    assert.deepEqual(actions.map((button) => button.type), ['button', 'submit', 'button']);
    assert.equal(root.querySelector('form').querySelector('button[type="submit"]').dataset.action, 'normal');
    assert.deepEqual(
      actions.map((button) => button.querySelector('.action-note')?.textContent ?? null),
      [promptCopy('KeepWorse'), null, promptCopy('KeepBetter')]
    );
    for (const offer of [undefined, null, { advantage: 'true', disadvantage: true, kind: 'keep' }]) {
      harness.remount();
      const single = await harness.mount({ data: { ...base, actions: promptActions(offer, labels) } });
      const buttons = [...single.querySelectorAll('.manager-modal-footer button')];
      assert.deepEqual(buttons.map((button) => button.dataset.action), ['roll'], JSON.stringify(offer));
      assert.equal(buttons[0].type, 'submit');
    }
  });

  it('submits radio, bonus and mode fields through every footer action on the real host path', async () => {
    for (const [action, advantage] of [['disadvantage', 'disadvantage'], ['normal', 'normal'], ['advantage', 'advantage']]) {
      document.body.replaceChildren();
      const data = { ...base, choicePlan: { options: choices, maxPicks: 1, defaultSelectedIds: ['b'] } };
      const { dialog, pending } = await openThroughHost(data, true);
      dialog.querySelector('input[value="c"]').click();
      flushSync();
      dialog.querySelector('input[name="situationalBonus"]').value = '+1d4';
      await chooseRollMode(dialog, 'gmroll');
      dialog.querySelector(`button[data-action="${action}"]`).click();
      assert.deepEqual(await pending, {
        confirmed: true, bonus: '1d4', rollMode: 'gmroll', advantage,
        chosenModifierIds: ['c'], chosenModifierId: 'c',
      });
    }
  });

  it('rolls normally when the form submits from the bonus field, in the client default mode', async () => {
    const privateMode = 'FABRICATE.App.RollPrompt.RollModePrivate';
    const restore = stubI18n({ [privateMode]: render(privateMode) }, { rollMode: 'gmroll' });
    try {
      const { dialog, pending } = await openThroughHost(base, true, noChoice);
      const form = dialog.querySelector('form');
      assert.equal(form.querySelector('button[type="submit"]').dataset.action, 'normal');
      assert.equal(modeTrigger(dialog).textContent.trim(), render(privateMode), 'the default mode reaches the Select');
      form.elements.namedItem('situationalBonus').value = '2';
      form.requestSubmit();
      assert.deepEqual(await pending, { confirmed: true, bonus: '2', rollMode: 'gmroll', advantage: 'normal' });
    } finally {
      restore();
    }
  });

  it('moves focus in, traps Tab, and returns focus to the opener on close', async () => {
    const { root, opener, dialog, pending } = await openThroughHost(base, true);
    const bonus = dialog.querySelector('input[name="situationalBonus"]');
    assert.ok(document.activeElement === bonus, 'focus enters on the bonus field');
    const close = dialog.querySelector('[data-manager-modal-close]');
    const advantage = dialog.querySelector('button[data-action="advantage"]');
    advantage.focus();
    advantage.dispatchEvent(new document.defaultView.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    assert.ok(document.activeElement === close, 'Tab from the last control wraps to the first');
    close.dispatchEvent(new document.defaultView.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    assert.ok(
      document.activeElement === advantage,
      'Shift+Tab from the first control wraps to the last'
    );
    close.click();
    assert.deepEqual(await pending, { confirmed: false });
    assert.ok(!dialogOf(root), 'the prompt unmounted');
    await nextFrame();
    assert.ok(document.activeElement === opener, 'focus returned to the opener');
  });

  it('dismisses on Escape without letting Foundry see the key, and ignores an outside click', async () => {
    const { root, dialog, pending } = await openThroughHost(base, false);
    const seen = [];
    const onWindowKey = (event) => seen.push(event.key);
    document.defaultView.addEventListener('keydown', onWindowKey);
    try {
      pressPointer(root);
      assert.ok(dialog.isConnected, 'a stray click does not cancel a roll');
      dialog.querySelector('input[name="situationalBonus"]')
        .dispatchEvent(new document.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      assert.deepEqual(await pending, { confirmed: false });
      assert.deepEqual(seen, [], 'Escape stopped at the prompt');
      assert.ok(!dialogOf(root));
    } finally {
      document.defaultView.removeEventListener('keydown', onWindowKey);
    }
  });

  it('resolves a double-activated Roll once and leaks no listener on any exit', async () => {
    const win = document.defaultView;
    const proto = win.EventTarget.prototype;
    const { addEventListener, removeEventListener } = proto;
    const live = new Set();
    proto.addEventListener = function add(type, listener, options) {
      if (this === document || this === win) live.add(JSON.stringify([this === win, type, String(listener)]));
      return addEventListener.call(this, type, listener, options);
    };
    proto.removeEventListener = function remove(type, listener, options) {
      if (this === document || this === win) live.delete(JSON.stringify([this === win, type, String(listener)]));
      return removeEventListener.call(this, type, listener, options);
    };
    try {
      const baseline = new Set(live);
      for (const exit of ['roll', 'escape', 'close']) {
        const { root, dialog, pending } = await openThroughHost(base, false);
        let settled = 0;
        pending.then(() => { settled += 1; });
        if (exit === 'roll') {
          const roll = dialog.querySelector('button[data-action="roll"]');
          roll.click();
          roll.click();
        } else if (exit === 'escape') {
          dialog.dispatchEvent(new document.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        } else {
          dialog.querySelector('[data-manager-modal-close]').click();
        }
        const result = await pending;
        await new Promise((settle) => setImmediate(settle));
        assert.equal(settled, 1, `${exit} settled once`);
        assert.equal(result.confirmed, exit === 'roll');
        assert.ok(!dialogOf(root), `${exit} unmounted the prompt`);
        root.remove();
      }
      assert.deepEqual([...live].filter((entry) => !baseline.has(entry)), [], 'no document or window listener survives');
    } finally {
      proto.addEventListener = addEventListener;
      proto.removeEventListener = removeEventListener;
    }
  });

  it('owns every key while trapped, yet still lets its own delegated handlers run', async () => {
    const { dialog, pending } = await openThroughHost(base, false);
    const seen = [];
    const onWindowKey = (event) => seen.push(event.key);
    document.defaultView.addEventListener('keydown', onWindowKey);
    try {
      const close = dialog.querySelector('[data-manager-modal-close]');
      close.focus();
      close.dispatchEvent(keydown('Tab'));
      close.dispatchEvent(keydown(' '));
      assert.deepEqual(seen, [], 'Foundry never sees Tab or Space from the close control');
      const trigger = modeTrigger(dialog);
      trigger.focus();
      trigger.dispatchEvent(keydown('ArrowDown'));
      await settleUi();
      assert.equal(trigger.getAttribute('aria-expanded'), 'true', 'the Select still opens from the keyboard');
      trigger.dispatchEvent(keydown('Escape'));
      await settleUi();
      assert.equal(trigger.getAttribute('aria-expanded'), 'false', 'Escape closes the open list');
      assert.ok(dialog.isConnected, 'and leaves the prompt open');
      dialog.querySelector('input[name="situationalBonus"]').dispatchEvent(keydown('Escape'));
      assert.deepEqual(await pending, { confirmed: false });
      assert.deepEqual(seen, [], 'no key escaped the trapped prompt');
    } finally {
      document.defaultView.removeEventListener('keydown', onWindowKey);
    }
  });

  it('returns focus to an opener re-enabled after the answer, else to the host, never to body', async () => {
    for (const reEnable of [true, false]) {
      document.body.replaceChildren();
      const { root, opener, dialog, pending } = await openThroughHost(base, false);
      opener.disabled = true;
      dialog.querySelector('button[data-action="roll"]').click();
      await pending;
      if (reEnable) queueMicrotask(() => (opener.disabled = false));
      await nextFrame();
      const expected = reEnable ? opener : root;
      assert.ok(document.activeElement === expected, `focus lands on the ${reEnable ? 'opener' : 'host'}`);
      assert.ok(document.activeElement !== document.body, 'focus never falls to the page');
    }
  });

  it('answers a dismissal when the window hosting it is removed', async () => {
    const { root, pending } = await openThroughHost(base, false);
    root.remove();
    assert.deepEqual(await pending, { confirmed: false });
    assert.ok(!dialogOf(root), 'the prompt unmounted with its window');
  });

  it('opens on a themed standalone layer with no app root, and removes it on close', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const previousError = console.error;
    const errors = [];
    console.error = (...args) => errors.push(args);
    try {
      const pending = openRollPromptModal(base, { loadComponent: loadPrompt });
      let layer = null;
      for (let attempt = 0; attempt < 20 && !layer?.querySelector('[data-roll-prompt]'); attempt += 1) {
        await new Promise((settle) => setImmediate(settle));
        layer = document.querySelector('.fabricate-standalone-overlay');
      }
      assert.ok(layer?.querySelector('[data-roll-prompt]'), 'the prompt mounted into the standalone layer');
      layer.querySelector('[data-manager-modal-close]').click();
      assert.equal(await pending, null);
      assert.ok(!layer.isConnected, 'closing removes the layer');
      await nextFrame();
      assert.ok(document.activeElement === opener, 'focus returns to where it was');
      assert.deepEqual(errors, [], 'the standalone layer is not the missing-host fallback');
    } finally {
      console.error = previousError;
    }
  });

  it('answers once however often Roll is pressed, and claims the submit event', async () => {
    const answers = [];
    const root = await harness.mount({ data: base, onSubmit: (answer) => answers.push(answer) });
    const form = dialogOf(root).querySelector('form');
    const submit = new document.defaultView.Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(submit);
    assert.equal(submit.defaultPrevented, true, 'the page never navigates on submit');
    form.querySelector('button[data-action="roll"]').click();
    assert.equal(answers.length, 1, 'the component settles once');
  });

  it('leaves a composing Escape to the input method editor', async () => {
    let dismissed = 0;
    const root = await harness.mount({ data: base, onDismiss: () => (dismissed += 1) });
    dialogOf(root).querySelector('input[name="situationalBonus"]').dispatchEvent(keydown('Escape', { isComposing: true }));
    assert.equal(dismissed, 0, 'Escape that ends a composition does not dismiss the prompt');
  });

  it('stops handling keys once it is destroyed', async () => {
    let dismissed = 0;
    const root = await harness.mount({ data: base, onDismiss: () => (dismissed += 1) });
    const dialog = dialogOf(root);
    harness.remount();
    dialog.dispatchEvent(keydown('Escape'));
    assert.equal(dismissed, 0, 'a destroyed prompt keeps no keydown listener');
  });

  it('submits the checked multipick modifiers', async () => {
    const data = { ...base, choicePlan: { options: choices, maxPicks: 2, defaultSelectedIds: ['a'] } };
    const { dialog, pending } = await openThroughHost(data, false);
    dialog.querySelector('input[type="checkbox"][value="c"]').click();
    flushSync();
    dialog.querySelector('button[data-action="roll"]').click();
    const answer = await pending;
    assert.deepEqual(answer.chosenModifierIds, ['a', 'c']);
  });

  it('names a roll-under target to stay under, and raises it with every modifier and bonus', async () => {
    const focus = [{ label: 'Focus', display: '+2' }];
    const TARGET = 15;
    for (const thresholdMode of ['meet', 'exceed']) {
      document.body.replaceChildren();
      const view = buildSinglePromptData({
        displayFormula: '1d20', dc: TARGET, target: TARGET, direction: 'under', thresholdMode, selectedModifiers: focus,
      });
      const { dialog, pending } = await openThroughHost(view, false, noChoice);
      const chip = dialog.querySelector('.formula-content .manager-chip');
      assert.equal(chip.textContent.trim(), targetChip({ target: TARGET, comparison: thresholdMode }));
      assert.equal(chip.dataset.rollPromptTarget, 'under');
      assert.ok(chip.classList.contains('is-info'), 'the DC chip primitive, retoned nowhere');
      assert.equal(chip.parentElement.className.split(' ')[0], 'target-live', 'a bare chip in its live region');
      assert.equal(chip.parentElement.parentElement.className.split(' ')[0], 'formula-content');
      const note = dialog.querySelector('.formula-content .formula + .formula-note');
      assert.equal(note.textContent, promptCopy('ComparedAsRolled'));
      assert.equal(dialog.querySelector('.static-modifiers .help').textContent, promptCopy('EachRaises'));
      assert.equal(dialog.querySelector('.bonus-group .help').textContent, promptCopy('BonusHelpUnder'));
      dialog.querySelector('[data-manager-modal-close]').click();
      await pending;
    }
  });

  it('explains a roll-under target beside its chip, and moves both with the picked modifiers', async () => {
    const targetBasis = {
      expression: '@skills.smith.level', value: 12, adjustment: { kind: 'add', value: -2, label: 'Hard Work' },
    };
    const DC = 10;
    const actor = 'Sera Vane';
    const view = buildSinglePromptData({
      displayFormula: '1d20', dc: DC, target: DC, direction: 'under', targetBasis, actorName: actor,
      selectedModifiers: [{ label: 'Steady hands', value: 1, display: '+1' }],
    });
    const { expression, value, adjustment } = targetBasis;
    const basis = { actor, expression, value, adjustment: { label: adjustment.label, value: signedStep(adjustment.value) } };
    const frame = await openThroughHost(view, false, noChoice);
    const row = frame.dialog.querySelector('.formula-content .target-row');
    assert.deepEqual([...row.children].map((child) => child.textContent.trim()), [
      targetChip({ target: DC + 1 }), targetSource({ ...basis, modifiers: 1 }),
    ], 'the chip, then its explanation naming the character, on the same row');
    assert.equal(row.querySelector('.manager-chip').dataset.rollPromptTarget, 'under');
    frame.dialog.querySelector('[data-manager-modal-close]').click();
    await frame.pending;

    document.body.replaceChildren();
    const options = [
      { id: 'a', label: 'A', value: 1, display: '+1' },
      { id: 'b', label: 'B', value: null, display: '+1d4' },
      { id: 'c', label: 'C', value: 3, display: '+3' },
    ];
    const picks = { options, maxPicks: 1, defaultSelectedIds: ['a'] };
    const { dialog, pending } = await openThroughHost({ ...view, selectedModifiers: [] }, false, picks);
    const shown = () => [...dialog.querySelectorAll('.target-row > *')].map((child) => child.textContent.trim());
    assert.equal(
      dialog.querySelector('.modifier-group .help').textContent.trim(),
      promptCopy('EachRaises'),
      'a roll-under pick says what it does, as an applied modifier does'
    );
    assert.deepEqual(shown(), [targetChip({ target: DC + 1 }), targetSource({ ...basis, modifiers: 1 })]);
    dialog.querySelector('input[type="radio"][value="c"]').click();
    flushSync();
    assert.deepEqual(shown(), [targetChip({ target: DC + 3 }), targetSource({ ...basis, modifiers: 3 })]);
    dialog.querySelector('input[type="radio"][value="b"]').click();
    flushSync();
    assert.deepEqual(
      shown(),
      [targetChip({ target: DC, pending: '1d4' }), targetSource(basis)],
      'a rolled pick is pending, never averaged into the target'
    );
    const TYPED = 4;
    dialog.querySelector('input[name="situationalBonus"]').value = String(TYPED);
    dialog.querySelector('input[name="situationalBonus"]').dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
    flushSync();
    assert.deepEqual(
      shown(),
      [targetChip({ target: DC + TYPED, pending: '1d4' }), targetSource({ ...basis, situational: TYPED })],
      'a typed number raises the target as it is typed'
    );
    dialog.querySelector('[data-manager-modal-close]').click();
    await pending;
  });

  it('names a typed rolled bonus as pending, in a live region, and draws no number for it', async () => {
    const view = buildSinglePromptData({ displayFormula: '1d20', dc: 12, target: 12, direction: 'under' });
    const { dialog, pending } = await openThroughHost(view, false, noChoice);
    const chip = () => dialog.querySelector('.formula-content .manager-chip');
    const region = dialog.querySelector('.formula-content [aria-live]');
    assert.equal(region.getAttribute('aria-live'), 'polite', 'the roll-under target announces');
    assert.ok(region.contains(chip()), 'from one region around the chip');
    const bonus = dialog.querySelector('input[name="situationalBonus"]');
    for (const [typed, text] of [
      ['1d4', targetChip({ target: 12, pending: '1d4' })],
      ['+2', targetChip({ target: 14 })],
      ['', targetChip({ target: 12 })],
    ]) {
      bonus.value = typed;
      bonus.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
      flushSync();
      assert.equal(chip().textContent.trim(), text, `typed ${JSON.stringify(typed)}`);
    }
    const row = dialog.querySelector('.target-row');
    bonus.value = '2';
    bonus.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
    flushSync();
    assert.ok(!row, 'an unraised fixed target starts as a bare chip');
    assert.ok(dialog.querySelector('.target-row'), 'a raised one gains its line');
    assert.ok(
      dialog.querySelector('.formula-content [aria-live]') === region,
      'the live region is the same node before and after typing, so it announces the change'
    );
    assert.equal(dialog.querySelectorAll('[aria-live]').length, 1, 'and it is the only one');
    dialog.querySelector('[data-manager-modal-close]').click();
    await pending;
  });

  it('shows no bonus field, caption or help when the check offers none, and focus lands on Roll', async () => {
    for (const offer of [undefined, false]) {
      document.body.replaceChildren();
      const view = buildSinglePromptData({ displayFormula: '1d20', dc: 12, offerSituationalBonus: offer });
      const { dialog, pending } = await openThroughHost(view, false, noChoice);
      const input = dialog.querySelector('input[name="situationalBonus"]');
      if (offer === false) {
        assert.ok(!input, 'no bonus input');
        assert.ok(!dialog.querySelector('.bonus-group'), 'and no group around one');
        assert.ok(['SituationalBonus', 'BonusHelp', 'BonusHelpUnder', 'BonusHelpDice', 'BonusHelpThreshold'].every((name) => !mentions(dialog.textContent, `${RP}.${name}`)), 'no caption or help');
        assert.ok(
          document.activeElement === dialog.querySelector('button[type="submit"]'),
          'focus is on the submit button'
        );
      } else {
        assert.ok(
          document.activeElement === input && mentions(dialog.textContent, `${RP}.SituationalBonus`),
          'positive control: the offer focuses the field under its caption'
        );
      }
      dialog.querySelector('form').requestSubmit();
      const answer = await pending;
      assert.equal(answer.confirmed, true, 'Enter still rolls');
      assert.equal(answer.bonus, null);
    }
  });

  it('shows a d100 gather its 1d100, a blind one no formula, neither a target, both the bonus', async () => {
    const publicPrompt = (taskId) =>
      describeD100Check({
        actor: { name: 'Brenna' },
        run: { taskId },
        task: { name: 'Gather Meadow Herbs' },
        localize: (key) => key,
      }).publicPrompt;
    for (const [taskId, formula] of [
      ['meadow-herbs', '1d100'],
      ['blind:meadow', ''],
    ]) {
      document.body.replaceChildren();
      const { dialog, pending } = await openThroughEntry(() =>
        promptJournalStageCheck(publicPrompt(taskId))
      );
      assert.equal(dialog.querySelector(':scope .formula')?.textContent ?? '', formula, taskId);
      assert.ok(
        !dialog.querySelector(':scope .formula-content .manager-chip'),
        `${taskId}: every row grades itself`
      );
      assert.ok(
        !dialog.querySelector(':scope .formula-content .target-row'),
        `${taskId}: no target row`
      );
      assert.ok(
        dialog.querySelector('input[name="situationalBonus"]'),
        `${taskId}: the bonus is offered`
      );
      dialog.querySelector('[data-manager-modal-close]').click();
      await pending;
    }
  });

  it('hides a bulk bonus only when every row with a check declines the offer', async () => {
    const rows = (offers) =>
      offers.map((offerSituationalBonus, index) => ({
        name: `Row ${index}`,
        need: { kind: 'dc', dc: 10 + index },
        offerSituationalBonus,
      }));
    for (const [offers, shown] of [
      [[false, false], false],
      [[false, true], true],
      [[false, undefined], true],
    ]) {
      document.body.replaceChildren();
      const view = buildBulkPromptData({
        count: offers.length,
        subjects: [...rows(offers), { name: 'Scrap', need: { kind: 'noCheck' }, offerSituationalBonus: true }],
      });
      const { dialog, pending } = await openThroughHost(view, false, noChoice);
      assert.equal(Boolean(dialog.querySelector('input[name="situationalBonus"]')), shown, JSON.stringify(offers));
      if (!shown)
        assert.ok(
          document.activeElement === dialog.querySelector('button[type="submit"]'),
          'focus is on the submit button'
        );
      dialog.querySelector('[data-manager-modal-close]').click();
      await pending;
    }
  });

  it('gives a roll-over pick no help line', async () => {
    const picks = { options: [{ id: 'a', label: 'A', value: 1, display: '+1' }], maxPicks: 1, defaultSelectedIds: ['a'] };
    const view = buildSinglePromptData({ displayFormula: '1d20', dc: 12, target: 12, direction: 'over' });
    const { dialog, pending } = await openThroughHost(view, false, picks);
    assert.ok(dialog.querySelector('.modifier-group'), 'positive control: the picks render');
    assert.ok(!dialog.querySelector('.modifier-group .help'));
    dialog.querySelector('[data-manager-modal-close]').click();
    await pending;
  });

  it('keeps a roll-over prompt byte-identical, whether or not it names a direction', async () => {
    const focus = [{ label: 'Focus', display: '+2' }];
    const rendered = [];
    for (const extra of [{}, { target: 12, direction: 'over' }]) {
      document.body.replaceChildren();
      const view = buildSinglePromptData({ displayFormula: '1d20', dc: 12, selectedModifiers: focus, ...extra });
      const { dialog, pending } = await openThroughHost(view, false, noChoice);
      const chip = dialog.querySelector('.formula-content .manager-chip');
      assert.equal(chip.textContent.trim(), dcChip(12));
      assert.ok(!chip.hasAttribute('data-roll-prompt-target'), 'no target hook on a roll-over chip');
      assert.ok(
        dialog.querySelector('.target-row, .target-source') === null,
        'no target explanation over'
      );
      assert.ok(dialog.querySelector('.formula-note') === null, 'no compared-as-rolled note over');
      assert.ok(!chip.hasAttribute('data-roll-prompt-required'), 'no successes hook on a DC chip');
      assert.ok(!dialog.querySelector('[data-roll-prompt-count]'), 'no count hook on a summed formula');
      assert.equal(dialog.querySelector('.static-modifiers .help').textContent, promptCopy('EachAdds'));
      assert.equal(dialog.querySelector('.bonus-group .help').textContent, promptCopy('BonusHelp'));
      rendered.push(dialog.querySelector('.fabricate-roll-prompt').innerHTML.replaceAll(/id="[^"]*"|aria-labelledby="[^"]*"/g, ''));
      dialog.querySelector('[data-manager-modal-close]').click();
      await pending;
    }
    assert.equal(rendered[1], rendered[0], 'a named roll-over direction renders the same markup as none');
  });

  it('shows a count check its pool line and successes chip, in both directions and destinations', async () => {
    const FOCUS = 2;
    const focus = [{ label: 'Focus', display: signedStep(FOCUS), value: FOCUS }];
    const overInput = {
      direction: 'over', comparison: 'meet', pool: 6, die: 10, threshold: 8, required: 2, modifierDestination: 'pool',
      explode: { kind: 'best', face: 10, once: false }, cancel: { kind: 'worst', face: 1 },
    };
    const underInput = {
      direction: 'under', comparison: 'exceed', pool: 3, die: 20, threshold: 13, required: 1, modifierDestination: 'threshold',
      thresholdSource: 'character', thresholdAnchor: 13,
    };
    const overLine = lineOf(overInput, { dice: overInput.pool + FOCUS });
    const underLine = lineOf(underInput, { threshold: underInput.threshold + FOCUS });
    const cases = [
      {
        input: overInput, formula: countLine(overLine), chip: promptCopy('CountNeeded', { count: overInput.required }),
        note: promptCopy('EachAddsDice'),
        rules: countNote({ ...overLine, clauses: [faceClause('explode', { face: overInput.explode.face }), faceClause('cancel', { face: overInput.cancel.face })] }),
        help: promptCopy('BonusHelpDice'),
      },
      {
        input: underInput, formula: countLine(underLine), chip: promptCopy('CountNeededOne'),
        note: promptCopy('EachMovesThreshold'),
        rules: countNote({ ...underLine, character: underInput.thresholdAnchor, moved: FOCUS }),
        help: promptCopy('BonusHelpThreshold'),
      },
    ];
    for (const { input, formula, chip: chipText, note, rules, help } of cases) {
      document.body.replaceChildren();
      const view = buildSinglePromptData({
        product: 'count', displayFormula: '1d20 + 3', dc: 12, target: 12, selectedModifiers: focus, ...input,
      });
      const { dialog, pending } = await openThroughHost(view, false, noChoice);
      const line = dialog.querySelector('.formula-content .formula');
      assert.equal(line.textContent, formula, 'the pool line settled by Focus +2, never the retained 1d20 + 3');
      assert.equal(line.dataset.rollPromptCount, input.direction);
      const ruleLine = line.nextElementSibling;
      assert.ok(ruleLine.matches('p.help.formula-note'), 'the rule sits under the pool line');
      assert.equal(ruleLine.textContent.trim(), rules);
      assert.ok(ruleLine.nextElementSibling.matches('.manager-chip'), 'and above the successes chip');
      const chips = [...dialog.querySelectorAll('.formula-content .manager-chip')];
      assert.equal(chips.length, 1);
      assert.equal(chips[0].textContent.trim(), chipText);
      assert.equal(chips[0].dataset.rollPromptRequired, String(input.required));
      assert.ok(chips[0].classList.contains('is-info'), 'the DC chip primitive, retoned nowhere');
      assert.ok(!chips[0].hasAttribute('data-roll-prompt-target'));
      assert.ok(
        dialog.querySelector('.target-row, .target-source') === null,
        'a count explains no target'
      );
      const rowText = dialog.querySelector('.formula-row').textContent;
      assert.ok(mentions(rowText, 'FABRICATE.Check.CountRoll.Pool'), 'positive control: the pool line');
      assert.ok(['DcValue', 'MeetOrBeat', 'Beat'].every((key) => !mentions(rowText, `${RP}.${key}`)), 'no DC');
      assert.equal(dialog.querySelector('.static-modifiers .help').textContent, note);
      assert.equal(dialog.querySelector('.bonus-group .help').textContent, help);
      dialog.querySelector('[data-manager-modal-close]').click();
      await pending;
    }
  });

  it('shows a count prompt whose pool is hidden no pool line, rule or chip, only its wording', async () => {
    const view = buildSinglePromptData({
      product: 'count', direction: 'under', comparison: 'exceed', modifierDestination: 'threshold',
      displayFormula: '1d20 + 3', dc: 12,
    });
    const { dialog, pending } = await openThroughHost(view, false, noChoice);
    assert.ok(dialog.querySelector('.formula-row') === null, 'no pool, threshold or count to show');
    assert.ok(!/\d/.test(dialog.querySelector('.fabricate-roll-prompt').textContent.replace('1d4', '')), 'no number');
    assert.equal(dialog.querySelector('.bonus-group .help').textContent, promptCopy('BonusHelpThreshold'));
    dialog.querySelector('[data-manager-modal-close]').click();
    await pending;
  });

  it('shows a progressive count check its pool line and no successes chip', async () => {
    const input = { direction: 'over', comparison: 'meet', pool: 4, die: 6, threshold: 5 };
    const view = buildSinglePromptData({ product: 'count', ...input, required: null, modifierDestination: 'pool' });
    const { dialog, pending } = await openThroughHost(view, false, noChoice);
    const progressive = lineOf(input);
    assert.equal(dialog.querySelector('.formula-content .formula').textContent, countLine(progressive));
    assert.equal(dialog.querySelector('.formula-note').textContent.trim(), countNote(progressive));
    assert.ok(!dialog.querySelector('.formula-content .manager-chip'), 'a budget has no count to reach');
    dialog.querySelector('[data-manager-modal-close]').click();
    await pending;
  });

  it('settles the count line and its note as the player picks and types, never naming a default face', async () => {
    const picks = {
      options: [
        { id: 'a', label: 'Steady', value: 1, display: '+1' },
        { id: 'b', label: 'Luck', value: null, display: '+1d4' },
      ],
      maxPicks: 2,
      defaultSelectedIds: ['a'],
    };
    const input = { direction: 'over', comparison: 'meet', pool: 6, die: 10, threshold: 8 };
    const view = buildSinglePromptData({
      product: 'count', ...input, thresholdAnchor: input.threshold,
      thresholdSource: 'fixed', required: 2, modifierDestination: 'threshold',
      explode: { kind: 'from', face: 9, once: true }, displayFormula: '1d20 + @skills.smith.rank', dc: 15,
    });
    const { dialog, pending } = await openThroughHost(view, false, picks);
    const STEADY = picks.options[0].value;
    const TYPED = 2;
    const exploded = faceClause('explode', { face: 9, from: true, once: true });
    const at = (moved, pending = '') =>
      lineOf(input, { threshold: input.threshold - moved, pending, destination: 'threshold' });
    const ruleAt = (moved) => countNote({ ...at(moved), moved, clauses: [exploded] });
    const line = () => dialog.querySelector('.formula-content .formula');
    const note = () => dialog.querySelector('.formula-content .formula-note').textContent.trim();
    assert.equal(line().getAttribute('aria-live'), 'polite', 'the settled line announces each change');
    assert.equal(line().textContent, countLine(at(STEADY)), 'the default pick already moved the threshold');
    assert.equal(note(), ruleAt(STEADY));
    dialog.querySelectorAll('input[name="craftingModifier"]')[1].click();
    flushSync();
    assert.equal(line().textContent, countLine(at(STEADY, '1d4')), 'a rolled pick is pending, never averaged');
    const bonus = dialog.querySelector('input[name="situationalBonus"]');
    bonus.value = `+${TYPED}`;
    bonus.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(line().textContent, countLine(at(STEADY + TYPED, '1d4')));
    assert.equal(note(), ruleAt(STEADY + TYPED));
    dialog.querySelectorAll('input[name="craftingModifier"]')[0].click();
    flushSync();
    assert.equal(line().textContent, countLine(at(TYPED, '1d4')), 'unpicking a flat modifier gives its step back');
    const shown = dialog.querySelector('.formula-row').textContent;
    assert.ok(shown.includes(exploded), 'positive control: the authored face is named');
    assert.ok(!shown.includes(faceClause('explode', { face: input.die })), 'no default face');
    assert.ok(!/@|1d20|15/.test(shown) && !mentions(shown, `${RP}.DcValue`), 'no expression, path, DC or formula');
    dialog.querySelector('[data-manager-modal-close]').click();
    await pending;
  });

  it('warns that a pool reduced to zero fails, and still rolls', async () => {
    const input = { direction: 'over', comparison: 'meet', pool: 1, die: 6, threshold: 5 };
    const view = buildSinglePromptData({
      product: 'count', ...input, thresholdAnchor: 5,
      thresholdSource: 'fixed', required: null, modifierDestination: 'pool', zeroPoolFails: true,
    });
    const { dialog, pending } = await openThroughHost(view, false, noChoice);
    const notice = () => dialog.querySelector('[data-roll-prompt-zero-pool]');
    assert.ok(!notice(), 'a pool holding a die claims no automatic failure');
    const bonus = dialog.querySelector('input[name="situationalBonus"]');
    const type = (value) => {
      bonus.value = value;
      bonus.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
      flushSync();
    };
    type('-1');
    assert.equal(
      dialog.querySelector('.formula-content .formula').textContent,
      countLine(lineOf(input, { dice: 0 }))
    );
    assert.ok(Boolean(notice()), 'the zero-pool notice shows');
    assert.equal(notice().textContent.trim(), promptCopy('CountZeroPool'));
    assert.deepEqual([notice().dataset.noticeTone, notice().getAttribute('role')], ['warning', 'status']);
    const roll = dialog.querySelector('button[type="submit"]');
    assert.equal(roll.disabled, false, 'Roll stays enabled');
    type('');
    assert.ok(!notice(), 'and it leaves once the pool holds a die again');
    type('-3');
    dialog.querySelector('form').requestSubmit();
    const answer = await pending;
    assert.deepEqual([answer.confirmed, answer.bonus], [true, '-3'], 'the player can still roll it');
  });

  it('names a rolled pool Tool on the pool line and claims no zero pool it could lift', async () => {
    const input = { direction: 'over', comparison: 'meet', pool: 0, die: 10, threshold: 8 };
    const view = buildSinglePromptData({
      product: 'count', ...input, thresholdAnchor: 8,
      thresholdSource: 'fixed', required: 1, modifierDestination: 'pool', zeroPoolFails: true, pendingTools: ['1d4'],
    });
    const { dialog, pending } = await openThroughHost(view, false, noChoice);
    assert.equal(
      dialog.querySelector(':scope .formula-content .formula').textContent,
      countLine(lineOf(input, { pending: '1d4' }))
    );
    assert.ok(!dialog.querySelector('[data-roll-prompt-zero-pool]'), 'the Tool may lift the pool');
    const roll = dialog.querySelector('button[type="submit"]');
    assert.ok(!roll.disabled && !roll.hasAttribute('aria-disabled'), 'Roll stays enabled');
    dialog.querySelector('form').requestSubmit();
    assert.equal((await pending).confirmed, true);
  });

  it('shows the base formula once and itemises each applied modifier as a chip', async () => {
    const view = buildSinglePromptData({
      formula: '1d20 + 3 + 6[Modifiers]', resolvedFormula: '1d20 + 3 + 6[Modifiers]',
      displayFormula: '1d20 + 3', selectedModifiers: [{ label: 'Focus', display: '+6' }],
    });
    const { dialog, pending } = await openThroughHost(view, false, noChoice);
    assert.equal(dialog.querySelector('.formula').textContent, '1d20 + 3');
    const chips = [...dialog.querySelectorAll('.static-modifiers .manager-chip')];
    assert.deepEqual(chips.map((chip) => chip.textContent.trim()), ['Focus +6']);
    dialog.querySelector('[data-manager-modal-close]').click();
    await pending;
  });
  it('offers each check its own buttons and notes, and every button answers its own choice', async () => {
    const better = promptCopy('KeepBetter');
    const keep = [['disadvantage', promptCopy('KeepWorse')], ['normal', ''], ['advantage', better]];
    const D6 = '1d6', THREE = 3;
    const COMPOUND = { authored: ' +1d8 + 1 ', shown: '(1d8 + 1)' };
    const bonusNotes = (where, expression) => ['Disadvantage', 'Advantage'].map((side) => promptCopy(`Bonus${where}${side}`, { expression }));
    const countNotes = (dice) => ['Disadvantage', 'Advantage'].map((side) => dice === 1 ? promptCopy(`Count${side}One`) : promptCopy(`Count${side}`, { count: dice }));
    const countDice = (dice) => countNotes(dice).flatMap((note, index) => (index === 0 ? [['disadvantage', note], ['normal', '']] : [['advantage', note]]));
    const cases = [
      ['keep over', offerFor({ mode: 'keep' }), keep],
      ['keep under', offerFor({ mode: 'keep' }, sumUnder, '1d20'), keep],
      ['keep, two dice', offerFor({ mode: 'keep', extraDice: 2 }, sumOver, '2d6 + @prof'), keep],
      ['bonus over', offerFor({ mode: 'bonus', bonusExpression: D6 }), [
        ['disadvantage', bonusNotes('Total', D6)[0]], ['normal', ''], ['advantage', bonusNotes('Total', D6)[1]],
      ]],
      ['bonus under', offerFor({ mode: 'bonus', bonusExpression: COMPOUND.authored }, sumUnder, '1d20'), [
        ['disadvantage', bonusNotes('Target', COMPOUND.shown)[0]], ['normal', ''], ['advantage', bonusNotes('Target', COMPOUND.shown)[1]],
      ]],
      ['bonus, no disadvantage', offerFor({ mode: 'bonus', bonusExpression: D6, offerDisadvantage: false }), [
        ['normal', ''], ['advantage', bonusNotes('Total', D6)[1]],
      ]],
      ['keep, no disadvantage', offerFor({ mode: 'keep', offerDisadvantage: false }), [
        ['normal', ''], ['advantage', better],
      ]],
      ['count', offerFor({}, { product: 'count' }, ''), countDice(1)],
      ['count, three dice', offerFor({ countDice: THREE }, { product: 'count' }), countDice(THREE)],
      ['off', offerFor({ mode: 'off' }), [['roll', '']]],
      ['keep, no plain first group', offerFor({ mode: 'keep' }, sumOver, '(1d20 + 2) * 2'), [['roll', '']]],
      ['count, disabled', offerFor({ countEnabled: false }, { product: 'count' }), [['roll', '']]],
    ];
    const name = Object.fromEntries(
      [['disadvantage', 'disadvantage'], ['normal', 'roll'], ['advantage', 'advantage'], ['roll', 'roll']].map(([action, key]) => [action, promptCopy(key)])
    );
    for (const [label, advantageOffer, expected] of cases) {
      for (const [clicked] of expected) {
        document.body.replaceChildren();
        const { dialog, pending } = await openThroughEntry(() =>
          promptCheckRoll({ displayFormula: '1d20 + 3', dc: 12, allowAdvantage: advantageOffer.advantage, advantageOffer })
        );
        // `title` stays empty here: happy-dom's zeroed scrollWidth/clientWidth never overflow, so
        // none of these untruncated notes duplicate onto `title` (the truncated case is
        // proven below with an overridden layout).
        assert.deepEqual(
          footerOf(dialog),
          expected.map(([action, note]) => [action, note, actionName(name[action], note), '']),
          label
        );
        assert.deepEqual(
          [...dialog.querySelectorAll(':scope .manager-modal-footer button[type="submit"]')].map((button) => button.dataset.action),
          [expected.length === 1 ? 'roll' : 'normal'],
          `${label}: Roll is the only submit`
        );
        assert.ok(!dialog.querySelector(':scope .manager-modal-footer i'), `${label}: no footer glyph`);
        dialog.querySelector(`:scope .manager-modal-footer button[data-action="${clicked}"]`).click();
        assert.equal((await pending).advantage, DECISION[clicked], `${label}: ${clicked}`);
      }
    }
  });

  it('adds a title only once the footer note actually clips', async () => {
    const keep = { advantage: true, disadvantage: true, kind: 'keep', detail: null };
    const scrollWidthDescriptor = Object.getOwnPropertyDescriptor(globalThis.Element.prototype, 'scrollWidth');
    const clientWidthDescriptor = Object.getOwnPropertyDescriptor(globalThis.HTMLElement.prototype, 'clientWidth');
    // happy-dom never lays out real pixels, so the note is stubbed to overflow its box the way a
    // real browser's ellipsis would once the text is longer than the button can show on one line.
    Object.defineProperty(globalThis.Element.prototype, 'scrollWidth', {
      configurable: true,
      get() {
        return this.classList?.contains('action-note') ? 200 : scrollWidthDescriptor.get.call(this);
      },
    });
    Object.defineProperty(globalThis.HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() {
        return this.classList?.contains('action-note') ? 80 : clientWidthDescriptor.get.call(this);
      },
    });
    try {
      const { dialog, pending } = await openThroughEntry(() =>
        promptCheckRoll({ displayFormula: '1d20 + 3', dc: 12, allowAdvantage: true, advantageOffer: keep })
      );
      const advantage = dialog.querySelector('button[data-action="advantage"]');
      const better = promptCopy('KeepBetter');
      assert.equal(advantage.getAttribute('title'), better, 'the clipped note becomes the title');
      assert.equal(advantage.getAttribute('aria-label'), actionName(promptCopy('advantage'), better), 'unchanged');
      dialog.querySelector('button[data-action="normal"]').click();
      await pending;
    } finally {
      Object.defineProperty(globalThis.Element.prototype, 'scrollWidth', scrollWidthDescriptor);
      Object.defineProperty(globalThis.HTMLElement.prototype, 'clientWidth', clientWidthDescriptor);
    }
  });

  it('offers a batch only what every roll in it offers, and a note only when every roll agrees', async () => {
    const keepOver = offerFor({ mode: 'keep' });
    const keepUnder = offerFor({ mode: 'keep' }, sumUnder, '1d20');
    const count = offerFor({}, { product: 'count' });
    const bonus = (bonusExpression) => offerFor({ mode: 'bonus', bonusExpression });
    const bare = [['disadvantage', ''], ['normal', ''], ['advantage', '']];
    const better = promptCopy('KeepBetter');
    const cases = [
      ['keep over and under', [keepOver, keepUnder], [['disadvantage', promptCopy('KeepWorse')], ['normal', ''], ['advantage', better]]],
      ['keep and count', [keepOver, count], bare],
      ['bonus 1d6 and 1d8', [bonus('1d6'), bonus('1d8')], bare],
      ['one off subject', [keepOver, offerFor({ mode: 'off' })], [['roll', '']]],
      ['one without disadvantage', [keepOver, offerFor({ mode: 'keep', offerDisadvantage: false })], [
        ['normal', ''], ['advantage', better],
      ]],
    ];
    const subjects = [{ name: 'Ore', need: { kind: 'dc', dc: 12 } }, { name: 'Scrap', need: { kind: 'dc', dc: 14 } }];
    for (const [label, offers, expected] of cases) {
      const advantageOffer = intersectAdvantageOffers(offers);
      const [clicked] = expected.at(-1);
      document.body.replaceChildren();
      const { dialog, pending } = await openThroughEntry(() =>
        promptBulkCheckRoll({ allowAdvantage: advantageOffer.advantage, advantageOffer, count: 2, subjects })
      );
      assert.equal(dialog.dataset.rollPrompt, 'bulk');
      assert.deepEqual(footerOf(dialog).map(([action, note]) => [action, note]), expected, label);
      dialog.querySelector(`:scope .manager-modal-footer button[data-action="${clicked}"]`).click();
      assert.equal((await pending).advantage, DECISION[clicked], `${label}: ${clicked}`);
    }
  });

  describe('additional dice', () => {
    const countCheck = {
      product: 'count',
      direction: 'under',
      comparison: 'meet',
      pool: 2,
      die: 20,
      threshold: 14,
      thresholdAnchor: 14,
      thresholdSource: 'fixed',
      modifierDestination: 'pool',
      actorName: 'Brenna',
    };
    const OFFER = { available: 2, limit: 1, max: 1, resourceLabel: 'Momentum' };
    const available = (count = OFFER.available) =>
      diceCopy('Available', { resource: OFFER.resourceLabel, available: count });
    const spends = (n) => diceCopy('Spends', { n, resource: OFFER.resourceLabel });
    const spendsAcross = (total, rolls, n) =>
      diceCopy('Bulk.Spends', { total, resource: OFFER.resourceLabel, rolls, n });
    const cannotReach = ` · ${diceCopy('Bulk.CannotReach')}`;
    const diceOffer = (needed, over = {}) => ({
      ...OFFER,
      unavailable: null,
      reach: { needed, perDieMost: 1, explode: 'off', rescued: false },
      ...over,
    });
    const openCount = (input) =>
      openThroughEntry(() =>
        promptCheckRoll({
          ...countCheck,
          required: input.additionalDiceOffer.reach?.needed,
          ...input,
        })
      );
    const controlOf = (dialog) => dialog.querySelector('[data-roll-prompt-additional-dice-group]');
    const stepperInput = (dialog) =>
      dialog.querySelector('input[data-roll-prompt-additional-dice]');
    const actionOf = (dialog, action) =>
      dialog.querySelector(`:scope .manager-modal-footer button[data-action="${action}"]`);
    const blockNote = (dialog) => dialog.querySelector('[data-roll-prompt-block-note]');
    const answered = (pending) => {
      const state = { done: false };
      pending.then(() => (state.done = true));
      return state;
    };

    it('opens at 0 between the bonus and roll mode, and an immediate Enter buys nothing', async () => {
      const { dialog, pending } = await openCount({ additionalDiceOffer: diceOffer(3) });
      const control = controlOf(dialog);
      assert.ok(
        control.previousElementSibling.matches('.bonus-group'),
        'after the situational bonus'
      );
      assert.ok(control.nextElementSibling.classList.contains('mode-field'), 'before roll mode');
      assert.equal(stepperInput(dialog).value, '0', 'the shortfall is stated, never pre-selected');
      assert.equal(control.querySelector('[data-notice-tone]').dataset.noticeTone, 'warning');
      dialog.querySelector('form').requestSubmit();
      const answer = await pending;
      assert.deepEqual(
        [answer.confirmed, answer.advantage, answer.additionalDice],
        [true, 'normal', 0]
      );
    });

    it('draws the whole control in the shared well rather than a hand-rolled frame', async () => {
      const { dialog, pending } = await openCount({ additionalDiceOffer: diceOffer(3) });
      const well = stepperInput(dialog).closest('.fab-well');
      assert.ok(Boolean(well), 'the stepper sits inside the shared `<Well>`');
      assert.ok(well.matches('[data-roll-prompt-additional-dice-group]'), 'the well is the group');
      for (const hook of ['title', 'line', 'message']) {
        const part = well.querySelector(`[data-roll-prompt-additional-dice-${hook}]`);
        assert.ok(Boolean(part), `the ${hook} renders inside the well`);
      }
      dialog.querySelector('form').requestSubmit();
      await pending;
    });

    it('steps within the limit, settles the pool line and answers the chosen dice', async () => {
      const { dialog, pending } = await openCount({ additionalDiceOffer: diceOffer(3) });
      const control = controlOf(dialog);
      const line = control.querySelector('[data-roll-prompt-additional-dice-line]');
      const input = stepperInput(dialog);
      assert.equal(line.textContent, `${available()} · ${spends(0)}`);
      assert.deepEqual([input.name, input.max, input.disabled], ['additionalDice', '1', false]);
      const message = control.querySelector('[data-roll-prompt-additional-dice-message]');
      assert.deepEqual(input.getAttribute('aria-describedby').split(' '), [
        line.id,
        message.parentElement.id,
      ]);
      control.querySelector('[data-stepper-increment]').click();
      flushSync();
      assert.equal(input.value, '1');
      assert.equal(line.textContent, `${available()} · ${spends(1)}`);
      assert.equal(
        dialog.querySelector(':scope .formula-content .formula').textContent,
        countLine(lineOf(countCheck, { dice: countCheck.pool + 1 }))
      );
      assert.equal(control.querySelector('[data-notice-tone]').textContent.trim(), diceCopy('EnoughOne'));
      assert.equal(
        control.querySelector('[data-stepper-increment]').disabled,
        true,
        'no step past the limit'
      );
      input.value = '5';
      input.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
      flushSync();
      assert.equal(
        line.textContent,
        `${available()} · ${spends(1)}`,
        'a typed 5 clamps to 1'
      );
      dialog.querySelector('form').requestSubmit();
      assert.equal((await pending).additionalDice, 1);
    });

    it('disables a single Roll that cannot reach and refuses Enter and clicks until a bonus reaches', async () => {
      const { dialog, pending } = await openCount({ additionalDiceOffer: diceOffer(4) });
      const roll = actionOf(dialog, 'roll');
      assert.equal(roll.getAttribute('aria-disabled'), 'true');
      assert.equal(roll.disabled, false, 'never the native disabled');
      assert.equal(blockNote(dialog).textContent, diceCopy('BlockedAll'));
      assert.deepEqual(
        [blockNote(dialog).getAttribute('role'), roll.getAttribute('aria-describedby')],
        ['status', blockNote(dialog).id]
      );
      assert.ok(
        document.activeElement === dialog.querySelector('input[name="situationalBonus"]'),
        'focus is on the situational bonus input'
      );
      const state = answered(pending);
      dialog.querySelector('form').requestSubmit();
      roll.click();
      await settleUi();
      assert.equal(state.done, false, 'neither Enter nor a click rolls a blocked action');
      const bonus = dialog.querySelector('input[name="situationalBonus"]');
      bonus.value = '2';
      bonus.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
      flushSync();
      assert.ok(!roll.hasAttribute('aria-disabled'), 'a bonus that reaches unblocks Roll');
      assert.ok(!blockNote(dialog), 'and the note leaves');
      dialog.querySelector('form').requestSubmit();
      assert.deepEqual([(await pending).bonus, state.done], ['2', true]);
    });

    // A zero pool with nothing to spend that a rolled Tool bonus may still lift.
    it('keeps Roll enabled while a rolled Tool bonus could still lift a zero pool', async () => {
      const zero = { pool: 0, additionalDiceOffer: diceOffer(1, { available: 0, limit: 0 }) };
      const blocked = await openCount(zero);
      assert.equal(actionOf(blocked.dialog, 'roll').getAttribute('aria-disabled'), 'true', 'control');
      blocked.dialog.querySelector('input[name="situationalBonus"]').dispatchEvent(keydown('Escape'));
      assert.deepEqual(await blocked.pending, { confirmed: false });
      const { dialog, pending } = await openCount({ ...zero, pendingTools: ['1d4'] });
      assert.ok(!actionOf(dialog, 'roll').hasAttribute('aria-disabled'), 'the Tool may lift it');
      assert.ok(!blockNote(dialog), 'no block note');
      assert.ok(!dialog.querySelector('[data-roll-prompt-zero-pool]'), 'no automatic failure');
      dialog.querySelector('form').requestSubmit();
      assert.equal((await pending).confirmed, true);
    });

    it('keeps Advantage rollable when only it reaches, and focuses it with no bonus field', async () => {
      const advantageOffer = offerFor({}, { product: 'count' });
      const NEEDED = 3;
      const { dialog, pending } = await openCount({
        additionalDiceOffer: diceOffer(NEEDED, { available: 0, limit: 0 }),
        advantageOffer,
        allowAdvantage: true,
        offerSituationalBonus: false,
      });
      assert.deepEqual(
        ['disadvantage', 'normal', 'advantage'].map((action) =>
          actionOf(dialog, action).getAttribute('aria-disabled')
        ),
        ['true', 'true', null]
      );
      assert.equal(blockNote(dialog).textContent, diceCopy('BlockedOnlyAdvantage'));
      const message = controlOf(dialog).querySelector('[data-roll-prompt-additional-dice-message]');
      assert.equal(
        message.textContent.trim(),
        `${diceCopy('UnreachableNormal', { needed: NEEDED })} ${diceCopy('UnreachableAfford', {
          pool: countCheck.pool,
          shortfall: NEEDED - countCheck.pool,
          limit: 0,
        })}`,
        'never "Cannot reach" beside an Advantage that can'
      );
      assert.equal(stepperInput(dialog).disabled, true, 'nothing to buy');
      assert.ok(
        document.activeElement === actionOf(dialog, 'advantage'),
        'never the close control or a blocked action'
      );
      const state = answered(pending);
      actionOf(dialog, 'disadvantage').click();
      await settleUi();
      assert.equal(state.done, false);
      actionOf(dialog, 'advantage').click();
      const answer = await pending;
      assert.deepEqual([answer.advantage, answer.additionalDice], ['advantage', 0]);
    });

    it('shows an unavailable control disabled with its reason and no path', async () => {
      const { dialog, pending } = await openCount({
        additionalDiceOffer: diceOffer(2, {
          available: 0,
          limit: 0,
          unavailable: 'resourceNotWritable',
        }),
      });
      const control = controlOf(dialog);
      assert.equal(stepperInput(dialog).disabled, true);
      assert.equal(
        control.querySelector('[data-roll-prompt-additional-dice-line]').textContent,
        `${diceCopy('Unavailable', { resource: OFFER.resourceLabel })} · ${diceCopy('SpendsUnlabelled', { n: 0 })}`
      );
      assert.equal(control.querySelector('[data-notice-tone]').dataset.noticeTone, 'info');
      assert.equal(
        control.querySelector('[data-notice-tone]').textContent.trim(),
        render('FABRICATE.Check.AdditionalDiceRefusal.ResourceNotWritable', {
          actor: countCheck.actorName,
          resource: OFFER.resourceLabel,
        })
      );
      assert.ok(!/system\.|Macro\./.test(dialog.textContent));
      dialog.querySelector('[data-manager-modal-close]').click();
      await pending;
    });

    it('renders no control for a check that offers no additional dice', async () => {
      const { dialog, pending } = await openThroughEntry(() =>
        promptCheckRoll({ ...countCheck, required: 2 })
      );
      assert.ok(!controlOf(dialog));
      assert.ok(!dialog.querySelector(':scope .manager-modal-footer [aria-disabled]'));
      dialog.querySelector('form').requestSubmit();
      assert.ok(!('additionalDice' in (await pending)));
    });

    describe('in a batch', () => {
      const batchRow = (name, needed) => ({
        name,
        need: { kind: 'successes', count: needed, destination: 'pool' },
        offerSituationalBonus: true,
        additionalDice: {
          countDice: { base: 2, poolDelta: 0, zeroPoolFails: true, destination: 'pool' },
          reach: { needed, perDieMost: 1, explode: 'off', rescued: false },
        },
      });
      const rowsNeeding = (...needs) => needs.map((needed, index) => batchRow(`Row ${index + 1}`, needed));
      const openBatch = (subjects, over = {}) =>
        openThroughEntry(() =>
          promptBulkCheckRoll({
            count: subjects.length,
            subjects,
            activity: 'Salvage',
            actorName: 'Brenna',
            allowAdvantage: true,
            advantageOffer: offerFor({}, { product: 'count' }),
            additionalDiceOffer: diceOffer(null, { available: 2, limit: 0, reach: null }),
            ...over,
          })
        );
      const disabledActions = (dialog) =>
        ['disadvantage', 'normal', 'advantage'].filter(
          (action) => actionOf(dialog, action).getAttribute('aria-disabled') === 'true'
        );
      const suffixes = (dialog) =>
        [...dialog.querySelectorAll('.bulk-row')].map(
          (row) => row.querySelector('[data-roll-prompt-bulk-unreachable]')?.textContent ?? ''
        );

      it('states the whole batch spend, and one choice answers every roll', async () => {
        const subjects = rowsNeeding(1, 1, 1, 1);
        const rolls = subjects.length;
        const unaffordable = await openBatch(subjects);
        const control = controlOf(unaffordable.dialog);
        assert.equal(
          control.querySelector('[data-roll-prompt-additional-dice-line]').textContent,
          `${available()} · ${spendsAcross(0, rolls, 0)}`
        );
        assert.equal(
          control.querySelector('[data-notice-tone]').textContent.trim(),
          diceCopy('Bulk.Unaffordable', { resource: OFFER.resourceLabel })
        );
        assert.equal(stepperInput(unaffordable.dialog).disabled, true);
        unaffordable.dialog.querySelector('[data-manager-modal-close]').click();
        await unaffordable.pending;

        document.body.replaceChildren();
        const { dialog, pending } = await openBatch(subjects, {
          additionalDiceOffer: diceOffer(null, { available: rolls, limit: 1, reach: null }),
        });
        controlOf(dialog).querySelector('[data-stepper-increment]').click();
        flushSync();
        assert.equal(
          controlOf(dialog).querySelector('[data-roll-prompt-additional-dice-spend]').textContent,
          spendsAcross(rolls, rolls, 1)
        );
        dialog.querySelector('form').requestSubmit();
        assert.deepEqual((await pending).additionalDice, 1);
      });

      it('disables Roll and Disadvantage when every row reaches only with Advantage (-blocked)', async () => {
        const { dialog, pending } = await openBatch(rowsNeeding(3, 3, 3));
        assert.deepEqual(disabledActions(dialog), ['disadvantage', 'normal']);
        assert.equal(blockNote(dialog).textContent, diceCopy('BlockedOnlyAdvantage'));
        assert.deepEqual(suffixes(dialog), ['', '', ''], 'Advantage reaches every row');
        const state = answered(pending);
        dialog.querySelector('form').requestSubmit();
        await settleUi();
        assert.equal(state.done, false, 'a blocked Roll never answers');
        actionOf(dialog, 'advantage').click();
        assert.equal((await pending).advantage, 'advantage');
      });

      it('disables every action and marks every row when none can reach (-blocked-all)', async () => {
        const { dialog, pending } = await openBatch(rowsNeeding(4, 4));
        assert.deepEqual(disabledActions(dialog), ['disadvantage', 'normal', 'advantage']);
        assert.equal(blockNote(dialog).textContent, diceCopy('Bulk.BlockedAll'));
        assert.deepEqual(suffixes(dialog), [cannotReach, cannotReach]);
        const suffix = dialog.querySelector('[data-roll-prompt-bulk-unreachable]');
        assert.ok(suffix.parentElement.matches('.bulk-need'), 'after the needed count');
        assert.ok(suffix.classList.contains('bulk-unreachable'), 'in danger ink');
        dialog.querySelector('[data-manager-modal-close]').click();
        await pending;
      });

      it('marks only the row no action reaches and keeps every action (-partial)', async () => {
        const { dialog, pending } = await openBatch(rowsNeeding(1, 5, 1, 1));
        assert.deepEqual(disabledActions(dialog), []);
        assert.ok(!blockNote(dialog), 'no block note');
        assert.deepEqual(suffixes(dialog), ['', cannotReach, '', '']);
        dialog.querySelector('form').requestSubmit();
        assert.equal((await pending).advantage, 'normal');
      });

      it('notes a batch whose rows pay differently in the titled well, with no stepper', async () => {
        const { dialog, pending } = await openBatch(rowsNeeding(1, 1), {
          additionalDiceOffer: undefined,
          additionalDiceMixed: true,
        });
        const control = controlOf(dialog);
        assert.ok(control.matches('.fab-well'), 'the shared well');
        const title = control.querySelector('[data-roll-prompt-additional-dice-title]');
        assert.equal(title.textContent, diceCopy('Title'));
        assert.ok(!stepperInput(dialog), 'nothing to choose');
        assert.ok(!control.querySelector('[data-roll-prompt-additional-dice-line]'), 'no spend line');
        const message = control.querySelector('[data-roll-prompt-additional-dice-message]');
        assert.deepEqual(
          [message.dataset.noticeTone, message.textContent.trim()],
          ['info', diceCopy('Bulk.Mixed')]
        );
        dialog.querySelector('form').requestSubmit();
        assert.ok(!('additionalDice' in (await pending)));
      });
    });
  });
});
