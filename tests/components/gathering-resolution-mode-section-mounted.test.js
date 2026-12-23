/** Gathering settings' mode section with a host double: staging, Keep, Save and where focus lands. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const SECTION_PATH =
  'src/ui/svelte/apps/manager/gathering-settings/GatheringResolutionModeSection.svelte';
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-mode-section-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/systems/gatheringTaskModes.js',
    'src/ui/svelte/apps/manager/gatheringModeOptions.js',
    'src/ui/svelte/apps/manager/modeCardBadges.js',
    'src/ui/svelte/apps/manager/gathering-settings/gatheringModeChangeWarning.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/RadioCardGroup.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Notice.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/components/Caption.svelte',
    'src/ui/svelte/apps/manager/ModeChangePanel.svelte',
    SECTION_PATH,
  ],
  componentPath: SECTION_PATH,
});

const SECTION = 'FABRICATE.Admin.Manager.GatheringMode.Section';
const CARDS = 'FABRICATE.Admin.Manager.ModeCards';
const MODES = ['simple', 'd100', 'routed', 'progressive'];
const CHANGE_DATA = Object.freeze({
  taskCount: 3,
  unusedCount: 3,
  needsResults: ['Fell a Tree'],
  ready: ['Forage', 'Snare Game'],
  runCount: 2,
});

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

const settle = () => new Promise((done) => setTimeout(done, 0));
/** A key pressed on `element`. */
const press = (element, key) =>
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
/** Runs `act`, then lets the section's awaited callbacks and focus moves finish. */
async function settled(act) {
  act();
  flushSync();
  await settle();
  await settle();
}
const card = (root, mode) => root.querySelector(`[data-gathering-mode-option="${mode}"]`);
const radio = (root, mode) => card(root, mode).querySelector('input[type="radio"]');
const badge = (root, mode) =>
  card(root, mode).querySelector('[data-radio-card-badge]')?.textContent.trim() ?? '';
const badges = (root) => MODES.map((mode) => badge(root, mode));
const panel = (root) => root.querySelector('[data-gathering-mode-change]');
const keepButton = (root) => root.querySelector('[data-mode-change-keep]');
const saveButton = (root) => root.querySelector('[data-mode-change-apply]');

/** Mounts the section as a host would, staging and clearing through `setProps`. */
async function mountSection(props = {}, { save = async () => true } = {}) {
  const calls = { stage: [], keep: 0, save: 0 };
  const root = await harness.mount({
    systemName: 'Wilds',
    savedMode: 'd100',
    stagedMode: null,
    change: CHANGE_DATA,
    onStage: (mode) => {
      calls.stage.push(mode);
      harness.setProps({ stagedMode: mode });
    },
    onKeep: () => {
      calls.keep += 1;
      harness.setProps({ stagedMode: null });
    },
    onSave: async () => {
      calls.save += 1;
      return save();
    },
    ...props,
  });
  return { root, calls };
}

describe('GatheringResolutionModeSection (mounted)', () => {
  it('draws the four modes in order, Current on the saved one and the note on Simple only', async () => {
    // A staged mode equal to the saved one stages nothing.
    const { root } = await mountSection({ stagedMode: 'd100' });
    const cards = [...root.querySelectorAll('[data-gathering-mode-option]')];
    assert.deepEqual(
      cards.map((el) => el.getAttribute('data-gathering-mode-option')),
      MODES
    );
    assert.deepEqual(badges(root), ['', rendered(`${CARDS}.CurrentBadge`), '', '']);
    assert.equal(radio(root, 'd100').checked, true);
    const notes = [...root.querySelectorAll('[data-gathering-mode-simple-note]')];
    assert.equal(notes.length, 1);
    assert.ok(card(root, 'simple').contains(notes[0]), 'the note sits on the Simple card');
    assert.equal(notes[0].textContent.trim(), rendered(`${SECTION}.SimpleNote`));
    const shared = root.querySelector('[data-gathering-mode-shared]');
    assert.ok(shared.textContent.includes(rendered(`${SECTION}.SharedTitle`)));
    assert.ok(!panel(root), 'nothing is staged');
  });

  it('stages a pressed mode: Selected beside Current, and the confirmation under the card', async () => {
    const { root, calls } = await mountSection();
    await settled(() => card(root, 'routed').click());
    assert.deepEqual(calls.stage, ['routed']);
    assert.deepEqual(badges(root), [
      '',
      rendered(`${CARDS}.CurrentBadge`),
      rendered(`${CARDS}.SelectedBadge`),
      '',
    ]);
    assert.equal(panel(root).getAttribute('data-gathering-mode-change'), 'routed');
    assert.deepEqual(
      [...panel(root).querySelectorAll('[data-mode-change-row]')].map((row) =>
        row.getAttribute('data-mode-change-row')
      ),
      ['kept', 'unused', 'needs', 'ready', 'runs']
    );
    assert.ok(
      !root.querySelector('[data-gathering-mode-card]').contains(panel(root)),
      'the confirmation is its own card, never inside the section card'
    );
    assert.ok(saveButton(root).classList.contains('is-primary'), 'Save is primary, never danger');
  });

  it('moves focus alone on an arrow key, and stages on Enter', async () => {
    const { root, calls } = await mountSection();
    radio(root, 'd100').focus();
    await settled(() => press(radio(root, 'd100'), 'ArrowRight'));
    assert.ok(root.ownerDocument.activeElement === radio(root, 'routed'), 'focus lands there');
    assert.deepEqual(calls.stage, [], 'an arrow stages nothing');
    assert.equal(radio(root, 'd100').checked, true);
    assert.ok(!panel(root));
    await settled(() => press(radio(root, 'routed'), 'Enter'));
    assert.deepEqual(calls.stage, ['routed']);
    assert.ok(panel(root));
  });

  it('Keep clears the selection and returns focus to the saved card', async () => {
    const { root, calls } = await mountSection({ stagedMode: 'progressive' });
    await settled(() => keepButton(root).click());
    assert.equal(calls.keep, 1);
    assert.ok(!panel(root));
    assert.ok(root.ownerDocument.activeElement === radio(root, 'd100'), 'focus lands there');
  });

  it('Save that lands returns focus to the saved card the host now reports', async () => {
    const { root, calls } = await mountSection(
      { stagedMode: 'routed' },
      {
        save: async () => {
          harness.setProps({ savedMode: 'routed', stagedMode: null });
          return true;
        },
      }
    );
    await settled(() => saveButton(root).click());
    assert.equal(calls.save, 1);
    assert.ok(!panel(root));
    assert.equal(badge(root, 'routed'), rendered(`${CARDS}.CurrentBadge`));
    assert.ok(root.ownerDocument.activeElement === radio(root, 'routed'), 'focus lands there');
  });

  it('a refused Save keeps the confirmation and returns focus to Save', async () => {
    const { root, calls } = await mountSection(
      { stagedMode: 'routed' },
      { save: async () => false }
    );
    await settled(() => saveButton(root).click());
    assert.equal(calls.save, 1);
    assert.ok(panel(root), 'the selection stays');
    assert.ok(root.ownerDocument.activeElement === saveButton(root), 'focus lands there');
  });

  it('a refused Save after the host cleared the stage returns focus to the saved card', async () => {
    const save = async () => {
      harness.setProps({ stagedMode: null });
      return false;
    };
    const { root } = await mountSection({ stagedMode: 'routed' }, { save });
    await settled(() => saveButton(root).click());
    assert.ok(!panel(root));
    assert.ok(root.ownerDocument.activeElement === radio(root, 'd100'), 'focus lands there');
  });

  it('unmounting during a Save throws nothing and moves no focus', async () => {
    let answer;
    const save = () => new Promise((done) => (answer = done));
    const { root } = await mountSection({ stagedMode: 'routed' }, { save });
    const doc = root.ownerDocument;
    await settled(() => saveButton(root).click());
    harness.remount();
    doc.body.focus();
    const before = doc.activeElement;
    answer(true);
    await settled(() => {});
    assert.ok(doc.activeElement === before, 'focus stays where it was');
  });

  it('while saving, disables the cards, reads Switching… and swallows another Save', async () => {
    const { root, calls } = await mountSection({ stagedMode: 'routed', saving: true });
    assert.ok(MODES.every((mode) => radio(root, mode).disabled));
    assert.equal(
      saveButton(root).textContent.trim(),
      rendered('FABRICATE.Admin.Manager.ModeChange.Switching')
    );
    await settled(() => saveButton(root).click());
    assert.equal(calls.save, 0);
  });

  it('draws a task name as text', async () => {
    const name = '<img src=x onerror=alert(1)>';
    const { root } = await mountSection({
      stagedMode: 'routed',
      change: { ...CHANGE_DATA, needsResults: [name] },
    });
    const row = panel(root).querySelector('[data-mode-change-row="needs"]');
    assert.ok(!row.querySelector('img'), 'no element is made from the name');
    assert.ok(row.textContent.includes(name));
  });
});
