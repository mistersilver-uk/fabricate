/** The bulk edit panel's remove leg: the set delete in the dock. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  createComponentBulkDraft,
  setBulkCategory,
} from '../../src/ui/model/componentBulkEditModel.js';
import {
  BULK,
  COUNT,
  PANEL_COMPILED_MODULES,
  PANEL_PATH,
  PANEL_RAW_MODULES,
  SYSTEM,
  announce,
  applyButton,
  click,
  impactOf,
  mountPanel as mountPanelWith,
  removeButton,
  removeNote,
  removeNoteOf,
} from '../helpers/componentBulkPanelFixtures.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
let restoreI18n;

const panel = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-component-bulk-remove-',
  rawModules: PANEL_RAW_MODULES,
  compiledModules: PANEL_COMPILED_MODULES,
  componentPath: PANEL_PATH,
});

const mountPanel = (props = {}) => mountPanelWith(panel, props);

before(async () => {
  await panel.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  panel.teardown();
});
afterEach(() => {
  panel.remount();
});

// ── The remove leg (the set delete, in the dock) ────
describe('ComponentBulkEditPanel remove leg', () => {
  it('states the consequence BEFORE it is armed, counted, and gates each recipe sentence on its count', async () => {
    const { root } = await mountPanel({
      deleteImpact: impactOf({ recipesRewritten: 2, recipesDisabled: 1 }),
    });
    assert.equal(
      removeButton(root).querySelector('span').textContent.trim(),
      rendered(`${BULK}.Remove`, { count: COUNT, system: SYSTEM })
    );
    assert.equal(removeButton(root).getAttribute('data-armed'), 'false');
    assert.equal(
      removeNote(root).textContent.trim(),
      removeNoteOf(
        rendered(`${BULK}.ImpactRecipes`, { count: 2 }),
        localized(`${BULK}.ImpactDisabledOne`)
      )
    );
    assert.equal(removeNote(root).getAttribute('data-component-bulk-remove-note'), 'proceed');
    assert.ok(
      Boolean(removeButton(root).querySelector('i.fa-arrow-right-from-bracket')),
      'the reference’s glyph'
    );
  });

  it('omits a ZERO recipe sentence rather than stating "0 recipes"', async () => {
    const { root } = await mountPanel();
    assert.equal(removeNote(root).textContent.trim(), removeNoteOf());
    assert.ok(!mentions(removeNote(root).textContent, `${BULK}.ImpactRecipes`), 'no zero sentence');
  });

  it('words one rewritten recipe in the singular and several disabled ones in the plural', async () => {
    const { root } = await mountPanel({
      deleteImpact: impactOf({ recipesRewritten: 1, recipesDisabled: 2 }),
    });
    const sentences = [
      localized(`${BULK}.ImpactRecipesOne`),
      rendered(`${BULK}.ImpactDisabled`, { count: 2 }),
    ];
    assert.equal(removeNote(root).textContent.trim(), removeNoteOf(...sentences));
  });

  it('counts the Crafting Actions whose materials keep naming the components, after the recipes', async () => {
    const actions = [
      { id: 'stoke', label: 'Stoke' },
      { id: 'bank', label: 'Bank' },
    ];
    const { root } = await mountPanel({ deleteImpact: impactOf({ recipesRewritten: 2, actions }) });
    assert.equal(
      removeNote(root).textContent.trim(),
      removeNoteOf(
        rendered(`${BULK}.ImpactRecipes`, { count: 2 }),
        rendered(`${BULK}.ImpactActions`, { count: actions.length })
      )
    );
    await panel.setProps({ deleteImpact: impactOf({ actions: actions.slice(0, 1) }) });
    flushSync();
    assert.equal(
      removeNote(root).textContent.trim(),
      removeNoteOf(localized(`${BULK}.ImpactActionsOne`))
    );
    await panel.setProps({ deleteImpact: impactOf({ actions: undefined }) });
    flushSync();
    const noActions = removeNote(root).textContent;
    assert.ok(
      !mentions(noActions, `${BULK}.ImpactActions`) &&
        !mentions(noActions, `${BULK}.ImpactActionsOne`),
      'an impact with no actions says none'
    );
  });

  it('never says the reference’s broken-ingredient sentence, which this store does not perform', async () => {
    const { root } = await mountPanel({ deleteImpact: impactOf({ recipesRewritten: 4 }) });
    assert.equal(
      removeNote(root).textContent.trim(),
      removeNoteOf(rendered(`${BULK}.ImpactRecipes`, { count: 4 })),
      'the note states the recipes and nothing about broken ingredients'
    );
  });

  it('associates the note with the control and announces the arm and the cancellation', async () => {
    const { root } = await mountPanel({ deleteImpact: impactOf({ recipesRewritten: 2 }) });
    const described = removeButton(root).getAttribute('aria-describedby');
    assert.ok(described, 'the button names a description');
    assert.ok(
      Boolean(root.querySelector(`#${described}[data-component-bulk-remove-note]`)),
      'and it is the note'
    );
    assert.equal(announce(root).getAttribute('aria-live'), 'polite');
    assert.equal(announce(root).textContent.trim(), '', 'silent while idle');

    await panel.setProps({ deleteArmed: true });
    flushSync();
    assert.equal(
      announce(root).textContent.trim(),
      rendered(`${BULK}.RemoveArmedAnnouncement`, { count: COUNT, recipes: 2, system: SYSTEM })
    );

    await panel.setProps({ deleteArmed: false });
    flushSync();
    assert.equal(announce(root).textContent.trim(), localized(`${BULK}.RemoveCancelled`));
  });

  it('gives the ARMED control a name containing its visible label (WCAG 2.5.3)', async () => {
    const { root } = await mountPanel({ deleteArmed: true });
    const button = removeButton(root);
    const visible = button.querySelector('span').textContent.trim();
    assert.equal(visible, rendered(`${BULK}.RemoveArmed`, { count: COUNT, system: SYSTEM }));
    assert.ok(button.getAttribute('aria-label').startsWith(visible));
    assert.equal(button.getAttribute('aria-label'), `${visible} — ${removeNoteOf()}`);
  });

  it('counts the deletable set, not the selection, in every remove label', async () => {
    const deleteImpact = impactOf({
      deletable: 2,
      deletableIds: ['c1', 'c2'],
      recipesRewritten: 1,
    });
    const { root } = await mountPanel({ count: COUNT, deleteImpact });
    assert.equal(
      removeButton(root).querySelector('span').textContent.trim(),
      rendered(`${BULK}.Remove`, { count: 2, system: SYSTEM })
    );
    await panel.setProps({ deleteArmed: true });
    flushSync();
    assert.equal(
      removeButton(root).querySelector('span').textContent.trim(),
      rendered(`${BULK}.RemoveArmed`, { count: 2, system: SYSTEM })
    );
    assert.equal(
      announce(root).textContent.trim(),
      rendered(`${BULK}.RemoveArmedAnnouncement`, { count: 2, recipes: 1, system: SYSTEM })
    );
  });

  it('takes TWO clicks, and the first writes nothing', async () => {
    const { root, state } = await mountPanel();
    click(removeButton(root));
    assert.equal(state.armed, 1, 'the first click ARMS');
    assert.deepEqual(state.deleted, [], 'and writes NOTHING');

    await panel.setProps({ deleteArmed: true });
    flushSync();
    assert.equal(removeButton(root).getAttribute('data-armed'), 'true');
    click(removeButton(root));
    assert.deepEqual(
      state.deleted,
      [['c1', 'c2', 'c3']],
      'the second click removes the store’s deletable set'
    );
  });

  it('REFUSES per record: a selection this system holds none of arms to `Cannot remove` and writes nothing', async () => {
    const { root, state } = await mountPanel({
      deleteImpact: impactOf({ deletable: 0, deletableIds: [] }),
    });
    assert.equal(
      removeButton(root).querySelector('span').textContent.trim(),
      rendered(`${BULK}.RemoveNone`, { system: SYSTEM }),
      'uncounted where nothing can go'
    );
    assert.equal(
      removeButton(root).disabled,
      false,
      'a disabled button would leave the GM no explanation'
    );
    assert.equal(removeNote(root).getAttribute('data-component-bulk-remove-note'), 'refused');
    assert.equal(
      removeNote(root).textContent.trim(),
      rendered(`${BULK}.RemoveNoteNone`, { system: SYSTEM })
    );

    await panel.setProps({ deleteArmed: true });
    flushSync();
    assert.equal(
      removeButton(root).querySelector('span').textContent.trim(),
      localized(`${BULK}.RemoveBlocked`)
    );
    click(removeButton(root));
    assert.deepEqual(state.deleted, [], 'the confirm writes nothing');
    assert.equal(state.disarmed, 1, 'and drops the arm instead');
  });

  it('is inert while an apply is in flight, and shows its busy face while removing', async () => {
    const { root } = await mountPanel({ applying: true });
    assert.equal(removeButton(root).disabled, true, 'a staged apply and a remove must not race');
    await panel.setProps({ applying: false, deleting: true });
    flushSync();
    assert.equal(
      removeButton(root).querySelector('span').textContent.trim(),
      localized(`${BULK}.RemoveBusy`)
    );
  });

  it('announces the busy label through the polite region when the remove starts', async () => {
    const { root } = await mountPanel({ deleteArmed: true });
    assert.equal(
      announce(root).textContent.trim(),
      rendered(`${BULK}.RemoveArmedAnnouncement`, { count: COUNT, recipes: 0, system: SYSTEM }),
      'pre-condition: the arm was announced'
    );

    await panel.setProps({ deleting: true, deleteArmed: false });
    flushSync();
    assert.equal(announce(root).textContent.trim(), localized(`${BULK}.RemoveBusy`));
    assert.ok(!removeButton(root).contains(announce(root)), 'outside the focused control');

    await panel.setProps({ deleting: false });
    flushSync();
    assert.equal(announce(root).textContent.trim(), '', 'and silent again once the write ends');
  });

  it('goes inert on its axes while the armed remove is being confirmed', async () => {
    const { root } = await mountPanel({
      draft: setBulkCategory(createComponentBulkDraft(), 'Metal'),
      deleteArmed: true,
    });
    const clearCategory = () => root.querySelector('[data-component-bulk-clear-category]');
    assert.equal(clearCategory().disabled, false, 'the control: a staged axis is live while idle');
    assert.equal(applyButton(root).disabled, false, 'and so is Apply');

    await panel.setProps({ deleting: true, deleteArmed: false });

    assert.equal(
      clearCategory().disabled,
      true,
      'an axis cannot be re-staged under a running remove'
    );
    assert.equal(applyButton(root).disabled, true, 'and Apply cannot race the remove');
  });
});
