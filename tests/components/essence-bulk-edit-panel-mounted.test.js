/**
 * `EssenceBulkEditPanel` mounted, in isolation.
 * The panel is where the maintainer's binding decision lands: *"Warn the GM about the impact
 * of the delete in the bulk edit sidebar and use the Arm/Confirm delete pattern on the bulk
 * delete button."* That DEVIATES from the foundry-and-architecture.md carve-out reserving
 * `confirmDialog` for bulk actions, and it is what this suite pins — including the two halves a
 * confirmDialog would have made unobservable: that the impact is stated BEFORE the action is
 * armed, and that it RECOMPUTES when the selection changes.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import {
  createEssenceBulkDraft,
  setBulkEssenceIcon,
  toBulkEssenceEdit,
} from '../../src/ui/model/essenceBulkEditModel.js';
import { makeEssenceRow } from '../helpers/makeEssenceRow.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-essence-bulk-panel-',
  rawModules: [
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    // `BulkDeleteCard`'s shared focus/announce ordering rule.
    'src/ui/svelte/util/announceAfterFocus.js',
    'src/ui/svelte/util/managerColorTokens.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/model/essenceBulkEditModel.js',
    'src/utils/bulkSelectionModel.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/components/ArmedDangerButton.svelte',
    // The shared bulk-delete card. The panel renders its delete block through it,
    // so it is a STATIC import of the component under test; omitting it HANGS this suite as
    // `# cancelled` rather than failing it.
    'src/ui/svelte/apps/manager/BulkDeleteCard.svelte',
    // The shared `<Select>`'s whole compiled closure.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/apps/manager/BulkEditPanelShell.svelte',
    'src/ui/svelte/apps/manager/InspectorPanel.svelte',
    'src/ui/svelte/components/Notice.svelte',
    'src/ui/svelte/apps/manager/BulkEditSection.svelte',
    'src/ui/svelte/apps/manager/BulkEditSelect.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/IconPicker.svelte',
    'src/ui/svelte/components/TintSwatches.svelte',
    'src/ui/svelte/components/TintPicker.svelte',
    'src/ui/svelte/apps/manager/essences/EssenceBulkEditPanel.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/essences/EssenceBulkEditPanel.svelte',
});

/** Four essences, and every number the statement reports is a different one. */
const SELECTION = [
  makeEssenceRow({
    id: 'fire',
    name: 'Fire',
    componentUsageItems: [{ id: 'comp-a' }, { id: 'comp-b' }],
    componentUsageCount: 2,
    recipeUsageIds: ['r1', 'r2'],
    recipeUsageCount: 2,
  }),
  makeEssenceRow({
    id: 'water',
    name: 'Water',
    componentUsageItems: [{ id: 'comp-b' }, { id: 'comp-c' }, { id: 'comp-d' }],
    componentUsageCount: 3,
    recipeUsageIds: ['r2'],
    recipeUsageCount: 1,
  }),
  makeEssenceRow({
    id: 'earth',
    name: 'Earth',
    recipeUsageIds: ['r1', 'r2', 'r3'],
    recipeUsageCount: 3,
    deleteRewritesRecipes: true,
  }),
  makeEssenceRow({
    id: 'air',
    name: 'Air',
    recipeUsageIds: ['r2'],
    recipeUsageCount: 1,
    deleteRewritesRecipes: true,
  }),
];

function props(rows, extra = {}) {
  return {
    count: rows.length,
    selectedRows: rows,
    draft: createEssenceBulkDraft(),
    ...extra,
  };
}

const BULK = 'FABRICATE.Admin.Manager.Essence.BulkEdit';
let restoreI18n;
const bulkText = (name, data) => rendered(`${BULK}.${name}`, data);

const impactRowEl = (root, name) => root.querySelector(`[data-essence-bulk-impact-row="${name}"]`);

const impactRow = (root, name) => impactRowEl(root, name).textContent.trim();

const deleteButton = (root) =>
  root.querySelector('[data-essence-bulk-delete-card] .fabricate-button.is-danger');

const applyButton = (root) => root.querySelector('[data-essence-bulk-apply]');

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});

after(() => {
  restoreI18n();
  harness.teardown();
});

describe('EssenceBulkEditPanel — the delete impact statement', () => {
  it('reports three numbers that are three different questions', async () => {
    const root = await harness.mount(props(SELECTION));

    assert.equal(
      impactRow(root, 'essences'),
      bulkText('ImpactEssences', { count: 4 }),
      'all 4 selected are deletable'
    );
    assert.equal(
      impactRow(root, 'components'),
      bulkText('ImpactComponents', { count: 4 }),
      'comp-a…comp-d over the whole selection — a SUM of the per-essence counts would say 5'
    );
    assert.equal(
      impactRow(root, 'recipes'),
      bulkText('ImpactRecipes', { count: 3 }),
      'r1, r2 and r3 — a SUM would say 6 before an operation that rewrites 3'
    );
    harness.remount();
  });

  it('counts carrying components over the WHOLE selection as a distinct-carrier union', async () => {
    // A component carrying two selected essences counts ONCE.
    const root = await harness.mount(props([SELECTION[0], SELECTION[1]]));
    assert.equal(
      impactRow(root, 'essences'),
      bulkText('ImpactEssences', { count: 2 }),
      'both are deletable'
    );
    assert.equal(
      impactRow(root, 'components'),
      bulkText('ImpactComponents', { count: 4 }),
      'comp-a…comp-d, comp-b unioned once — a SUM would say 5'
    );

    // Negative control: a selection carried by nothing reports NO carriers.
    await harness.setProps(props([SELECTION[2], SELECTION[3]]));
    assert.ok(
      !impactRowEl(root, 'components'),
      'a zero-carrier selection states nothing about carriers, rather than stating a nought'
    );
    assert.equal(
      impactRow(root, 'essences'),
      bulkText('ImpactEssences', { count: 2 }),
      'while the SUBJECT row still renders — a card that states nothing has lost the pairing the arm depends on'
    );
    harness.remount();
  });

  it('states the impact BEFORE the action is armed', async () => {
    const root = await harness.mount(props(SELECTION));
    assert.ok(
      root.querySelector('[data-essence-bulk-impact]'),
      'the statement is present with the button still idle'
    );
    assert.ok(
      deleteButton(root).textContent.includes(bulkText('Delete', { count: SELECTION.length })),
      'and the idle button already names the count it will act on'
    );
    harness.remount();
  });

  it('RECOMPUTES when the selection changes', async () => {
    const root = await harness.mount(props(SELECTION));
    assert.equal(impactRow(root, 'recipes'), bulkText('ImpactRecipes', { count: 3 }));

    // Drop `fire` and `earth`: `water` is carried by comp-b/c/d, and `air` names only r2.
    await harness.setProps(props([SELECTION[1], SELECTION[3]]));
    assert.equal(impactRow(root, 'essences'), bulkText('ImpactEssences', { count: 2 }));
    assert.equal(impactRow(root, 'components'), bulkText('ImpactComponents', { count: 3 }));
    assert.equal(
      impactRow(root, 'recipes'),
      localized(`${BULK}.ImpactRecipesOne`),
      'a latched statement would still be reporting the previous selection'
    );
    harness.remount();
  });

  it('has NO blocked callout — every selected essence is deletable', async () => {
    // The delete is warned, not blocked: a carried essence deletes like any other, so the
    // panel never renders a skipped-members callout.
    const carried = await harness.mount(props(SELECTION));
    assert.ok(
      !carried.querySelector('[data-essence-bulk-blocked]'),
      'no member is skipped, so nothing is called out'
    );
    assert.equal(
      impactRow(carried, 'essences'),
      bulkText('ImpactEssences', { count: 4 }),
      'all four delete, including the carried pair'
    );
    harness.remount();
  });

  it('stays ENABLED for a single carried essence, with its carriers stated as impact', async () => {
    const root = await harness.mount(props([SELECTION[0]]));
    assert.equal(
      deleteButton(root).disabled,
      false,
      'a carried essence is deletable, so the button is live'
    );
    assert.equal(impactRow(root, 'essences'), localized(`${BULK}.ImpactEssencesOne`));
    assert.equal(
      impactRow(root, 'components'),
      bulkText('ImpactComponents', { count: 2 }),
      'comp-a and comp-b, stated as impact'
    );
    harness.remount();
  });
});

describe('EssenceBulkEditPanel — the impact statement agrees at count 1', () => {
  // The shipped defect (View Lab frame `manager-essences-bulk-delete-armed`): every number
  // in the impact statement read a bare plural noun against `{count}` — "1 essence
  // definitions", "1 components carry", "1 recipes" — because the panel had no `…One` sibling
  // for these keys, unlike its own `Heading`/`Apply`/`Delete` labels a few lines above, which
  // already do. This fixture is a SINGLE carried essence, so all three numbers are exactly 1
  // at once and one mount proves every string.
  const ONE_OF_EACH = [
    makeEssenceRow({
      id: 'fire',
      name: 'Fire',
      componentUsageItems: [{ id: 'comp-a' }],
      componentUsageCount: 1,
      recipeUsageIds: ['r1'],
      recipeUsageCount: 1,
    }),
  ];

  it('states every number in the singular, not a bare plural noun after "1"', async () => {
    const root = await harness.mount(props(ONE_OF_EACH));

    assert.equal(
      impactRow(root, 'essences'),
      localized(`${BULK}.ImpactEssencesOne`),
      'not "1 essence definitions"'
    );
    assert.equal(
      impactRow(root, 'components'),
      localized(`${BULK}.ImpactComponentsOne`),
      'not "1 components carry"'
    );
    assert.equal(
      impactRow(root, 'recipes'),
      localized(`${BULK}.ImpactRecipesOne`),
      'not "1 recipes"'
    );

    assert.equal(
      deleteButton(root).getAttribute('aria-label'),
      localized(`${BULK}.DeleteAriaOne`),
      'the idle button\'s consequence sentence, not "1 essence definitions"'
    );
    harness.remount();
  });

  it('still uses the plural form when a number is not 1', async () => {
    // Negative control: the fixture already exercised by the earlier suite (4, 4, 3) must
    // still read as the ordinary plural, so the fix above is a real branch, not a rename.
    const root = await harness.mount(props(SELECTION));

    assert.equal(impactRow(root, 'essences'), bulkText('ImpactEssences', { count: 4 }));
    assert.equal(impactRow(root, 'components'), bulkText('ImpactComponents', { count: 4 }));
    assert.equal(impactRow(root, 'recipes'), bulkText('ImpactRecipes', { count: 3 }));
    // The idle name and the visible face each read their own key, with the same count.
    assert.equal(
      deleteButton(root).getAttribute('aria-label'),
      bulkText('DeleteAria', { count: SELECTION.length })
    );
    assert.equal(
      deleteButton(root).querySelector('span').textContent.trim(),
      bulkText('Delete', { count: SELECTION.length }),
      'and the visible face is the count-bearing label'
    );
    harness.remount();
  });

  it('the armed confirm sentence reads correctly when both counts are 1', async () => {
    // `DeleteConfirmAria` carries TWO independent counts (essences and recipes) with no
    // established two-axis "…One" convention anywhere in the repo (checked: no sibling key
    // pluralizes two numbers in one sentence). It uses the same "(s)" idiom the essence
    // namespace already uses nearby (`Essence.DisabledInvalidatesRecipes`) rather than
    // inventing a four-way key matrix.
    const root = await harness.mount(props(ONE_OF_EACH, { deleteArmed: true }));
    assert.equal(
      deleteButton(root).getAttribute('aria-label'),
      bulkText('DeleteConfirmAria', { count: 1, recipes: 1 })
    );
    harness.remount();
  });

  it('the armed confirm sentence still carries both counts when neither is 1', async () => {
    const root = await harness.mount(props(SELECTION, { deleteArmed: true }));
    assert.equal(
      deleteButton(root).getAttribute('aria-label'),
      bulkText('DeleteConfirmAria', { count: SELECTION.length, recipes: 3 })
    );
    harness.remount();
  });

  it('the ARMED name opens with the armed visible label (WCAG 2.5.3)', async () => {
    // It shipped as "Confirm deleting 4 essence definition(s)…".
    const root = await harness.mount(props(SELECTION, { deleteArmed: true }));
    const button = deleteButton(root);
    const visible = button.querySelector('span').textContent.trim();

    assert.equal(visible, localized(`${BULK}.DeleteConfirm`));
    assert.equal(
      button.getAttribute('aria-label'),
      bulkText('DeleteConfirmAria', { count: SELECTION.length, recipes: 3 }),
      'the armed name is its own key, carrying both counts'
    );
    harness.remount();
  });
});

describe('EssenceBulkEditPanel — the armed delete', () => {
  it('takes TWO clicks, and the first writes nothing', async () => {
    const armed = [];
    const deleted = [];
    let isArmed = false;
    const root = await harness.mount(
      props(SELECTION, {
        deleteArmed: false,
        onArmDelete: (token) => {
          armed.push(token);
          isArmed = true;
        },
        onDelete: (ids) => deleted.push(ids),
      })
    );

    deleteButton(root).click();
    flushSync();
    assert.equal(armed.length, 1, 'the first click ARMS');
    assert.deepEqual(deleted, [], 'and writes nothing — this is the whole point of the pattern');

    // The owner holds the armed latch, so the armed render is a PROP change.
    assert.equal(isArmed, true);
    await harness.setProps(
      props(SELECTION, { deleteArmed: true, onDelete: (ids) => deleted.push(ids) })
    );
    assert.ok(
      mentions(deleteButton(root).textContent, `${BULK}.DeleteConfirm`),
      'the armed state is stated in WORDS, so it survives greyscale'
    );

    deleteButton(root).click();
    flushSync();
    assert.deepEqual(
      deleted,
      [['fire', 'water', 'earth', 'air']],
      'the second click deletes exactly the selected members, carried or not'
    );
    harness.remount();
  });

  it('is a real button rather than a dialog trigger', async () => {
    // The deviation, pinned: foundry-and-architecture.md reserves `confirmDialog` for bulk actions
    // and this action deliberately does not use one. A regression to a dialog would remove the
    // impact statement's whole reason to exist, because a modal cannot carry it.
    const root = await harness.mount(props(SELECTION));
    const button = deleteButton(root);
    assert.equal(button.tagName, 'BUTTON');
    assert.equal(button.getAttribute('type'), 'button', 'and never submits a host form');
    assert.equal(
      button.getAttribute('aria-label'),
      bulkText('DeleteAria', { count: SELECTION.length }),
      'the consequence sentence is on the control, not only in the panel body'
    );
    harness.remount();
  });

  it('sits inside the delete card that scopes it to the inspector-action label size', async () => {
    // happy-dom cannot compute the cascade (see essence-studio-fidelity.test.js for the
    // source-level font-size pin), but it CAN prove the structural half of that fix: the
    // button the scoped `.fab-bulk-delete-card :global(.fabricate-button)` rule targets is
    // actually a descendant of that card, in both the idle and armed states.
    const root = await harness.mount(props(SELECTION));
    assert.ok(
      deleteButton(root).closest('.fab-bulk-delete-card'),
      'the idle delete button is inside the scoped card'
    );
    await harness.setProps(props(SELECTION, { deleteArmed: true }));
    assert.ok(
      deleteButton(root).closest('.fab-bulk-delete-card'),
      'the armed confirm button stays inside it too'
    );
    harness.remount();
  });

  it("rides the shell's dock under Apply", async () => {
    const root = await harness.mount(props(SELECTION));
    const dock = root.querySelector(':scope [data-essence-bulk-panel] .fab-bulk-edit-dock');
    assert.ok(Boolean(dock), 'the shell renders no dock');
    const [first, second] = dock.querySelectorAll(
      '[data-essence-bulk-apply], [data-essence-bulk-delete-card]'
    );
    assert.ok(Boolean(first?.matches('[data-essence-bulk-apply]')), 'Apply leads the dock');
    assert.ok(
      Boolean(second?.matches('[data-essence-bulk-delete-card]')),
      'and the delete card follows it inside the dock'
    );
    harness.remount();
  });
});

describe('EssenceBulkEditPanel — in-flight delete', () => {
  it('goes inert while the armed delete is being confirmed, as it does for an apply', async () => {
    const staged = setBulkEssenceIcon(createEssenceBulkDraft(), 'icons/svg/fire.svg');
    const root = await harness.mount(props(SELECTION, { draft: staged, deleteArmed: true }));
    const iconReset = () => root.querySelector('[data-essence-bulk-icon-reset]');
    assert.equal(iconReset().disabled, false, 'the control: a staged axis is live while idle');
    assert.equal(applyButton(root).disabled, false, 'and so is Apply');

    await harness.setProps(props(SELECTION, { draft: staged, deleting: true }));

    assert.equal(iconReset().disabled, true, 'an axis cannot be re-staged under a running delete');
    assert.equal(applyButton(root).disabled, true, 'and Apply cannot race the delete');
    harness.remount();
  });
});

describe('EssenceBulkEditPanel — the staged axes', () => {
  it('gates Apply on something being staged, including the two falsy-but-real values', async () => {
    const drafts = [];
    const root = await harness.mount(
      props(SELECTION, { onDraftChange: (next) => drafts.push(next) })
    );
    assert.equal(root.querySelector('[data-essence-bulk-apply]').disabled, true);

    // `Clear colour` stages `colorToken: null` — falsy, and REAL.
    root.querySelector('[data-essence-bulk-colour] [data-manager-color-none]').click();
    flushSync();
    const cleared = drafts.at(-1);
    assert.equal(cleared.colorTokenStaged, true);
    assert.equal(cleared.colorToken, null);

    await harness.setProps(props(SELECTION, { draft: cleared }));
    assert.equal(
      root.querySelector('[data-essence-bulk-apply]').disabled,
      false,
      'a staged null must enable Apply; a truthiness gate would leave it dead'
    );
    assert.equal(
      root.querySelector('[data-essence-bulk-colour]').dataset.essenceBulkColour,
      '__none__',
      'and the panel states WHICH of the three colour instructions is staged'
    );
    harness.remount();
  });

  it('marks nothing in the palette while the colour axis is UNSTAGED', async () => {
    // `Leave unchanged` and `Clear colour` are both "no preset is selected".
    const root = await harness.mount(props(SELECTION));
    const palette = root.querySelector('[data-essence-bulk-colour]');
    assert.equal(palette.querySelectorAll('[data-manager-color-token].is-selected').length, 0);
    assert.equal(
      palette.querySelector('[data-manager-color-none]').classList.contains('is-selected'),
      false,
      'nothing at all is marked while the axis is unstaged'
    );
    harness.remount();
  });

  it('stages a real colour token without naming it in the section sub-hint', async () => {
    // No colour-NAME copy in the essence editor.
    // colour combinations" — the palette cell (`[data-manager-color-token].is-selected`)
    // already marks which token is staged, so the sub-hint states the generic fact instead
    // of resolving and repeating the token's display name.
    const drafts = [];
    const root = await harness.mount(
      props(SELECTION, { onDraftChange: (next) => drafts.push(next) })
    );
    root.querySelector('[data-essence-bulk-colour] [data-manager-color-token="rose"]').click();
    flushSync();
    const staged = drafts.at(-1);
    await harness.setProps(props(SELECTION, { draft: staged }));

    assert.equal(
      root.querySelector('[data-essence-bulk-colour]').dataset.essenceBulkColour,
      'rose',
      'the panel still states which token is staged, via the machine-readable attribute'
    );
    const subhint = root.querySelector('[data-essence-bulk-colour-state]');
    assert.ok(subhint, 'the colour section carries a sub-hint');
    assert.equal(
      subhint.textContent.trim(),
      localized(`${BULK}.ColourStaged`),
      'the visible sub-hint never names the staged colour'
    );
    assert.ok(
      root
        .querySelector('[data-essence-bulk-colour] [data-manager-color-token="rose"]')
        .classList.contains('is-selected'),
      'the palette cell itself is what marks the staged token'
    );
    harness.remount();
  });
});

describe('EssenceBulkEditPanel — the colour axis and the world catalogue', () => {
  // A system-scope essence is drawn in the colour the world Essence Catalogue gave it.

  it('WITHHOLDS the colour axis when the world corpus holds the selection, and says why', async () => {
    const root = await harness.mount(
      props(SELECTION.map((row) => ({ ...row, worldDefined: true })))
    );

    assert.ok(!root.querySelector('[data-essence-bulk-colour]'), 'no palette');
    assert.ok(!root.querySelector('[data-essence-bulk-colour-reset]'), 'and no axis reset');
    const note = root.querySelector('[data-essence-bulk-colour-world]');
    assert.ok(note, 'the absence is STATED in place rather than left to be inferred');
    assert.equal(
      note.textContent.trim(),
      localized(`${BULK}.ColourWorldNote`),
      'and it names where the colour is edited instead'
    );
    // AND THE AXIS KEEPS ITS HEADING. Withholding the control is not
    // withholding the axis: the rail reads Icon / Colour / Status, and a bare note between two
    // headed sections left a GM unable to tell whether the panel had a colour axis at all.
    assert.deepEqual(
      [...root.querySelectorAll('.fab-bulk-edit-label')].map((label) => label.textContent.trim()),
      [
        localized('FABRICATE.Admin.Manager.Essence.Icon'),
        localized('FABRICATE.Admin.Manager.Essence.Colour.Label'),
        localized('FABRICATE.Admin.Manager.Essence.Status.Label'),
      ],
      'the rail still reads Icon / Colour / Status, with the note where the control would be'
    );
    // NON-VACUITY: the two axes this panel still owns are untouched.
    assert.ok(root.querySelector('[data-essence-bulk-icon-reset]'), 'the Icon axis stays');
    assert.ok(root.querySelector('[data-essence-bulk-status]'), 'and the Status axis stays');
    harness.remount();
  });

  it('keeps the axis when NO selected essence is world-known', async () => {
    // The default path, and the other half of the pair above.
    const root = await harness.mount(props(SELECTION));

    assert.ok(root.querySelector('[data-essence-bulk-colour]'), 'the palette is there');
    assert.ok(!root.querySelector('[data-essence-bulk-colour-world]'), 'and no note in its place');
    harness.remount();
  });

  it('withholds it for a MIXED selection, because the axis cannot be true of only some', async () => {
    const root = await harness.mount(
      props([{ ...SELECTION[0], worldDefined: true }, SELECTION[1]])
    );

    assert.ok(!root.querySelector('[data-essence-bulk-colour]'));
    assert.ok(root.querySelector('[data-essence-bulk-colour-world]'));
    harness.remount();
  });

  it('names the CONDITION rather than the whole selection, because the gate is ANY', async () => {
    // The gate is `some(worldDefined)`, so a blanket copy — "Colour comes from the Essence
    // Catalogue and is shared by every system" — would make a false statement about most of the
    // set and tell the GM nothing about which essence caused the axis to go.
    const root = await harness.mount(
      props([{ ...SELECTION[0], worldDefined: true }, SELECTION[1]])
    );

    const note = root.querySelector('[data-essence-bulk-colour-world]').textContent;
    assert.equal(
      note.trim(),
      localized(`${BULK}.ColourWorldNote`),
      'the condition-worded note, which still names where colour IS edited'
    );
    harness.remount();
  });

  it('CLEARS a colour staged before the selection grew, so Apply and the write agree with the screen', async () => {
    // Withholding the control disarms the staged instruction.
    const drafts = [];
    let live = createEssenceBulkDraft();
    const root = await harness.mount({
      ...props([SELECTION[0]]),
      draft: live,
      onDraftChange: (next) => {
        drafts.push(next);
        live = next;
      },
    });

    root.querySelector('[data-essence-bulk-colour] [data-manager-color-token="rose"]').click();
    flushSync();
    await harness.setProps({ draft: live });
    assert.equal(live.colorTokenStaged, true, 'the colour is staged while the axis is offered');
    assert.equal(toBulkEssenceEdit(live).colorToken, 'rose', 'and the write would carry it');
    assert.ok(applyButton(root) && !applyButton(root).disabled, 'Apply is armed');

    // The GM extends the selection to a world-known essence.
    await harness.setProps({
      selectedRows: [SELECTION[0], { ...SELECTION[1], worldDefined: true }],
      count: 2,
    });
    await harness.setProps({ draft: live });

    assert.ok(!root.querySelector('[data-essence-bulk-colour]'), 'the axis is withheld');
    assert.equal(live.colorTokenStaged, false, 'and the staged instruction went with the control');
    assert.equal(
      Object.hasOwn(toBulkEssenceEdit(live), 'colorToken'),
      false,
      'so the write carries no colour at all — the key is ABSENT, not null'
    );
    assert.ok(applyButton(root).disabled, 'and Apply is no longer armed by an invisible axis');
    harness.remount();
  });
});
