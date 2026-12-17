/** Wiring `component.salvage.enabled` to a GM control. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import {
  COMPONENT_EDIT_VIEW_COMPILED_MODULES,
  COMPONENT_EDIT_VIEW_RAW_MODULES,
  COMPONENT_EDIT_VIEW_RUNE_MODULES,
} from '../helpers/componentEditViewModules.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
// The DC preset control is the shared `<Select>`: choosing a value is an
// open-then-click on a panel portaled onto the mount target, and the chosen value is read back off
// its own option list rather than off a `value` property a button does not have.
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  closeSelectPanel,
  selectOptionLabels,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';
import { chooseSetCardAction } from '../helpers/setCardActions.js';

const PRESET_TRIGGER = '[data-salvage-dc-preset]';

function flushRender() {
  return new Promise((done) => setTimeout(done, 0));
}

/** The preset the control currently shows, as its own option value. */
function chosenPreset(target) {
  const shown = selectTriggerText(target, PRESET_TRIGGER);
  const labels = selectOptionLabels(target, PRESET_TRIGGER);
  const values = selectOptionValues(target, PRESET_TRIGGER);
  closeSelectPanel(target, PRESET_TRIGGER);
  const index = labels.indexOf(shown);
  assert.ok(index >= 0, `the trigger shows "${shown}", which is no preset this control offers`);
  return values[index];
}

/** Pick a preset the way a GM does, then let the reveal below it settle. */
async function choosePreset(target, value) {
  chooseSelectOption(target, PRESET_TRIGGER, value);
  await flushRender();
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-component-salvage-enable-',
  rawModules: COMPONENT_EDIT_VIEW_RAW_MODULES,
  runeModules: COMPONENT_EDIT_VIEW_RUNE_MODULES,
  compiledModules: COMPONENT_EDIT_VIEW_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/manager/ComponentEditView.svelte',
});

const RESULT_GROUPS = [
  { id: 'grp-1', name: 'Scraps', results: [{ id: 'res-1', componentId: 'cmp-scrap', quantity: 1 }] },
];

const TIERS = [
  { id: 't1', name: 'Standard', dc: 12 },
  { id: 't2', name: 'Hard', dc: 17 },
];

function props(overrides = {}) {
  const { component, ...rest } = overrides;
  return {
    component: {
      id: 'comp-1',
      name: 'Dragon Scale',
      img: 'icons/svg/item-bag.svg',
      salvage: { enabled: true, resultGroups: RESULT_GROUPS },
      ...component,
    },
    componentOptions: [{ id: 'cmp-scrap', name: 'Scrap Metal', img: 'icons/svg/item-bag.svg' }],
    showSalvage: true,
    salvageResolutionMode: 'simple',
    salvageCheckEnabled: true,
    salvageCheckTiers: TIERS,
    salvageCheckDc: 15,
    ...rest,
  };
}

const enableCard = (target) => target.querySelector('[data-recipe-section="salvage-enabled"]');
const enableToggle = (target) => target.querySelector('[data-recipe-field="salvageEnabled"]');
const addGroup = (target) => target.querySelector('[data-add-salvage-group]');
/** Remove the first result set through its card's kebab. */
const removeGroup = (target) =>
  chooseSetCardAction(target.querySelector('[data-salvage-group]'), '[data-menu-item="remove-salvage-group"]');

function track(overrides = {}) {
  const dirtyEvents = [];
  const drafts = [];
  return {
    dirtyEvents,
    drafts,
    props: props({
      onDirtyChange: (dirty) => dirtyEvents.push(dirty),
      onDraftChange: (summary) => drafts.push(summary),
      ...overrides,
    }),
  };
}

let restoreI18n;
const EDITOR = 'FABRICATE.Admin.Manager.Component.SalvageEditor';
const ROUTED = 'FABRICATE.Admin.SystemSettings.SalvageResolutionRouted';

describe('ComponentEditView — salvage enablement', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  // ── Enablement ships accurate ───────────────────────────────────────

  it('an enabled-ABSENT component with authored results renders the toggle OFF', async () => {
    // THE MUTATION THIS EXISTS TO CATCH.
    const { dirtyEvents, props: mountProps } = track({
      component: { salvage: { resultGroups: RESULT_GROUPS } },
    });
    const target = await harness.mount(mountProps);

    // The `is-on`/`is-off` pair now rides the SWITCH rather than a wrapping card.
    assert.ok(enableToggle(target).classList.contains('is-off'), 'absent reads disabled');
    assert.equal(enableToggle(target).getAttribute('aria-pressed'), 'false');
    // ...and rendering it must not re-save. Rendering is not a migration.
    assert.ok(!dirtyEvents.includes(true), 'merely rendering never marks the editor dirty');
    harness.remount();
  });

  it('an explicit enabled:false renders the toggle OFF and stays clean', async () => {
    const { dirtyEvents, props: mountProps } = track({
      component: { salvage: { enabled: false, resultGroups: RESULT_GROUPS } },
    });
    const target = await harness.mount(mountProps);
    assert.ok(enableToggle(target).classList.contains('is-off'));
    assert.ok(!dirtyEvents.includes(true));
    harness.remount();
  });

  // ── Round-trip, and the allowlist trap ───────────────────────────────────

  it('toggling salvage enablement makes the editor dirty (which is what enables Save)', async () => {
    // The allowlist trap: `salvageSignatureOf` is an allowlist. Drop `enabled` from it and
    // persistence still works and the switch still flips — but nothing is ever dirty,
    // Save never enables, and the GM's toggle is silently discarded on exit.
    const { dirtyEvents, props: mountProps } = track({
      component: { salvage: { enabled: false, resultGroups: RESULT_GROUPS } },
    });
    const target = await harness.mount(mountProps);
    assert.ok(!dirtyEvents.includes(true), 'not dirty before any edit');

    enableToggle(target).click();
    await flushRender();

    assert.equal(enableToggle(target).getAttribute('aria-pressed'), 'true', 'the switch flipped');
    assert.equal(dirtyEvents.at(-1), true, 'toggling marks the editor dirty');
    harness.remount();
  });

  it('off→on→off returns the editor to CLEAN (the undefined-baseline trap)', async () => {
    // `isDirty()` compares against `cloneSalvage(component.salvage)`. With `enabled` in
    // the signature but NOT defaulted in cloneSalvage, an absent key leaves an
    // `undefined` baseline — so `false` never re-equals it and the editor sticks dirty
    // forever, nagging the exit guard over a no-op edit.
    const { dirtyEvents, props: mountProps } = track({
      component: { salvage: { resultGroups: RESULT_GROUPS } },
    });
    const target = await harness.mount(mountProps);

    enableToggle(target).click();
    await flushRender();
    assert.equal(dirtyEvents.at(-1), true);

    enableToggle(target).click();
    await flushRender();
    assert.equal(dirtyEvents.at(-1), false, 'back to the persisted value is not an edit');
    harness.remount();
  });

  it('updates.salvage stays a FULL spread — a partial patch would wipe resultGroups', async () => {
    // `CraftingSystemManager.updateItem` does `{...existing, ...updates}`.
    const { drafts, props: mountProps } = track({
      component: {
        salvage: { enabled: false, resultGroups: RESULT_GROUPS, ingredientQuantity: 3, toolIds: ['tool-a'] },
      },
    });
    const target = await harness.mount(mountProps);

    enableToggle(target).click();
    await flushRender();

    const { salvage } = drafts.at(-1).updates;
    assert.equal(salvage.enabled, true, 'the toggled value reaches the payload');
    assert.deepEqual(salvage.resultGroups, RESULT_GROUPS, 'result groups survive');
    assert.equal(salvage.ingredientQuantity, 3, 'unedited fields survive');
    assert.deepEqual(salvage.toolIds, ['tool-a'], 'and so do the non-authored ones');
    harness.remount();
  });

  // ── What collapses, and what must not ─────────────

  it('with salvage OFF the chrome collapses but the group editor stays usable', async () => {
    const target = await harness.mount(
      props({
        component: { salvage: { enabled: false, resultGroups: RESULT_GROUPS } },
        salvageResolutionMode: 'routed',
      })
    );
    // Chrome — meaningful only once salvage RUNS.
    assert.ok(target.querySelector('[data-salvage-routing]') === null, 'routing collapses');
    assert.ok(
      target.querySelector('[data-salvage-dc-override]') === null,
      'the DC control collapses'
    );
    // ...but the result-group editor does NOT.
    assert.ok(target.querySelector('[data-salvage-result-groups]'), 'the group editor stays');
    assert.ok(addGroup(target), 'the add-group control stays reachable');
    harness.remount();
  });

  it('with salvage ON the chrome renders', async () => {
    const target = await harness.mount(props({ salvageResolutionMode: 'routed' }));
    assert.ok(target.querySelector('[data-salvage-routing]'), 'routing renders');
    assert.ok(target.querySelector('[data-salvage-dc-override]'), 'the DC control renders');
    harness.remount();
  });

  it('THE DEADLOCK — a zero-group component can be taken to one group and then enabled', async () => {
    // The circle: a toggle that needs a group, and a group editor that needs the toggle on.
    const target = await harness.mount(props({ component: { salvage: null } }));

    assert.equal(enableToggle(target).disabled, true, 'disabled at zero groups');
    assert.ok(addGroup(target), 'but the add-group control is reachable while off');

    addGroup(target).click();
    await flushRender();

    assert.equal(enableToggle(target).disabled, false, 'one group enables the toggle');
    enableToggle(target).click();
    await flushRender();
    assert.equal(enableToggle(target).getAttribute('aria-pressed'), 'true', 'and salvage enables');
    harness.remount();
  });

  // ── The enable switch needs a group — test the requirement, not the control

  it('the toggle is disabled at zero groups, with a VISIBLE sub-line hint', async () => {
    const target = await harness.mount(props({ component: { salvage: null } }));
    assert.equal(enableToggle(target).disabled, true);

    // The hint must be VISIBLE TEXT — not a `title`.
    const hint = target.querySelector('[data-salvage-disabled-notice]');
    assert.ok(hint, 'the zero-group explanation renders as visible body copy');
    assert.equal(hint.textContent.trim(), localized(`${EDITOR}.DisabledNoGroups`));
    assert.equal(
      enableToggle(target).getAttribute('title'),
      null,
      'the explanation is NOT routed through a title on a disabled button'
    );
    harness.remount();
  });

  it('the toggle enables at one result group', async () => {
    const target = await harness.mount(
      props({ component: { salvage: { enabled: false, resultGroups: RESULT_GROUPS } } })
    );
    assert.equal(enableToggle(target).disabled, false);
    harness.remount();
  });

  it('deleting the LAST group drives the draft to enabled:false and saves it', async () => {
    // THE MUTATION: drop the removal-path coupling in `removeSalvageGroup`. That path
    // must be floored, because `buildUpdates()` full-spreads — otherwise
    // enable-at-one-group → delete-that-group → Save persists
    // `{enabled: true, resultGroups: []}`, violating Component Requirement 5 through
    // the sanctioned flow's exact reverse, and THEN disabling the control that would
    // undo it. Stuck ON: the defect the enable switch exists to prevent, inverted.
    const { drafts, props: mountProps } = track({
      component: { salvage: { enabled: true, resultGroups: RESULT_GROUPS } },
    });
    const target = await harness.mount(mountProps);

    await removeGroup(target);

    const { salvage } = drafts.at(-1).updates;
    assert.deepEqual(salvage.resultGroups, [], 'the last group is gone');
    assert.equal(salvage.enabled, false, 'and the draft auto-disabled with it');
    assert.equal(enableToggle(target).getAttribute('aria-pressed'), 'false');
    harness.remount();
  });

  it('deleting a NON-last group leaves enablement alone', async () => {
    const twoGroups = [...RESULT_GROUPS, { id: 'grp-2', name: 'Dust', results: [] }];
    const { drafts, props: mountProps } = track({
      component: { salvage: { enabled: true, resultGroups: twoGroups } },
    });
    const target = await harness.mount(mountProps);

    await removeGroup(target);

    const { salvage } = drafts.at(-1).updates;
    assert.equal(salvage.resultGroups.length, 1);
    assert.equal(salvage.enabled, true, 'still one group left, so salvage stays enabled');
    harness.remount();
  });

  it('the off-body copy BRANCHES on zero-groups vs has-groups', async () => {
    // "Enable it above to define what it yields" is only TRUE once groups exist. At zero
    // it points at a toggle that is (correctly) disabled — actively misleading.
    const zero = await harness.mount(props({ component: { salvage: null } }));
    const zeroNote = zero.querySelector('[data-salvage-disabled-notice]').textContent;
    assert.ok(mentions(zeroNote, `${EDITOR}.DisabledNoGroups`));
    assert.ok(!mentions(zeroNote, `${EDITOR}.DisabledHasGroups`));
    harness.remount();

    const authored = await harness.mount(
      props({ component: { salvage: { enabled: false, resultGroups: RESULT_GROUPS } } })
    );
    const authoredNote = authored.querySelector('[data-salvage-disabled-notice]').textContent;
    assert.ok(mentions(authoredNote, `${EDITOR}.DisabledHasGroups`));
    assert.ok(!mentions(authoredNote, `${EDITOR}.DisabledNoGroups`));
    harness.remount();
  });

  it('no disabled-body notice renders when salvage is on', async () => {
    const target = await harness.mount(props());
    assert.ok(target.querySelector('[data-salvage-disabled-notice]') === null);
    harness.remount();
  });

  // ── An off-tier dcOverride round-trips untouched ────────────────────

  it('mounting an off-tier dcOverride selects Custom… and never marks dirty', async () => {
    // The mutation this catches: an `$effect` that "helpfully" snaps dcOverride to the
    // nearest authored tier. That would silently rewrite the GM's DC — and because the
    // editor would then be dirty, the exit guard would nag about an edit nobody made.
    const { dirtyEvents, props: mountProps } = track({
      component: { salvage: { enabled: true, resultGroups: RESULT_GROUPS, dcOverride: 14 } },
    });
    const target = await harness.mount(mountProps);

    assert.equal(chosenPreset(target), 'custom', 'an override matching no tier selects Custom…');
    assert.equal(
      assertSelectHasResolvedName(target, PRESET_TRIGGER),
      localized(`${EDITOR}.DcOverride`),
      'and it still announces the name the native control did'
    );
    assert.equal(
      target.querySelector('[data-salvage-dc-custom]').value,
      '14',
      'and displays the persisted value verbatim — never snapped to 12 or 17'
    );
    assert.ok(!dirtyEvents.includes(true), 'rendering it is not an edit');
    harness.remount();
  });

  it('after an UNRELATED edit and save, dcOverride is still 14', async () => {
    const { drafts, props: mountProps } = track({
      component: { salvage: { enabled: true, resultGroups: RESULT_GROUPS, dcOverride: 14 } },
    });
    const target = await harness.mount(mountProps);

    // An edit somewhere else entirely: rename the result group, which writes on input.
    const groupName = target.querySelector('[data-salvage-group-name]');
    const before = drafts.length;
    groupName.value = 'Renamed';
    groupName.dispatchEvent(new target.ownerDocument.defaultView.Event('input', { bubbles: true }));
    await flushRender();

    assert.ok(drafts.length > before, 'the rename is a draft edit');
    assert.equal(drafts.at(-1).updates.salvage.resultGroups.at(-1).name, 'Renamed');
    assert.equal(drafts.at(-1).updates.salvage.dcOverride, 14, 'the off-tier DC rode through untouched');
    harness.remount();
  });

  it('clearing the custom DC persists null, not 0', async () => {
    // The genuine-absence half of clearing the DC.
    const { drafts, props: mountProps } = track({
      component: { salvage: { enabled: true, resultGroups: RESULT_GROUPS, dcOverride: 14 } },
    });
    const target = await harness.mount(mountProps);

    const custom = target.querySelector('[data-salvage-dc-custom]');
    assert.equal(custom.value, '14', 'the custom field starts at the persisted override');
    custom.value = '';
    custom.dispatchEvent(new target.ownerDocument.defaultView.Event('input', { bubbles: true }));
    await flushRender();

    const { dcOverride } = drafts.at(-1).updates.salvage;
    assert.equal(dcOverride, null, 'a cleared override persists absence');
    assert.notEqual(dcOverride, 0, 'and absence is not zero — a DC of 0 is a check nobody fails');
    harness.remount();
  });

  it('a persisted dcOverride matching a tier selects that tier, not Custom…', async () => {
    const target = await harness.mount(
      props({ component: { salvage: { enabled: true, resultGroups: RESULT_GROUPS, dcOverride: 17 } } })
    );
    assert.equal(chosenPreset(target), 'dc:17');
    assert.ok(
      !target.querySelector('[data-salvage-dc-custom]'),
      'no custom input for a tier match'
    );
    harness.remount();
  });

  it('a null dcOverride selects the system default', async () => {
    const target = await harness.mount(props());
    assert.equal(chosenPreset(target), 'system');
    harness.remount();
  });

  it('selecting Custom… from the SYSTEM DEFAULT reveals an authorable input', async () => {
    // THE REGRESSION THIS EXISTS TO CATCH. `dcOverride: null` is the state EVERY
    // component starts in — nothing seeds it. Custom… and System default BOTH persist
    // `null`, so deriving the input's visibility purely from the persisted value made
    // Custom… dead on arrival: pick it -> stages null -> selection derives back to
    // `system` -> the input never renders -> an arbitrary DC is unauthorable.
    const { dirtyEvents, props: mountProps } = track();
    const target = await harness.mount(mountProps);

    assert.equal(chosenPreset(target), 'system', 'every component starts at the system default');
    assert.ok(!target.querySelector('[data-salvage-dc-custom]'), 'no custom input yet');

    await choosePreset(target, 'custom');

    const custom = target.querySelector('[data-salvage-dc-custom]');
    assert.ok(custom, 'Custom… reveals its input');
    assert.equal(custom.value, '', 'and it opens empty rather than inventing a DC');
    // Choosing Custom… persists nothing until a number is typed, so it is not an edit.
    assert.ok(!dirtyEvents.includes(true), 'merely choosing Custom… does not dirty the editor');
    harness.remount();
  });

  it('typing into the revealed Custom… input stages an arbitrary DC', async () => {
    const { drafts, props: mountProps } = track();
    const target = await harness.mount(mountProps);

    await choosePreset(target, 'custom');

    // 14 is deliberately OFF-tier (the tiers are 12 and 17) — an arbitrary integer.
    const custom = target.querySelector('[data-salvage-dc-custom]');
    custom.value = '14';
    custom.dispatchEvent(new target.ownerDocument.defaultView.Event('input', { bubbles: true }));
    await flushRender();

    assert.equal(drafts.at(-1).updates.salvage.dcOverride, 14, 'the arbitrary DC reaches the payload');
    assert.equal(chosenPreset(target), 'custom', 'and the control stays on Custom…');
    harness.remount();
  });

  it('Custom… stays open while its input is cleared, and hands back on picking a tier', async () => {
    const target = await harness.mount(props());
    await choosePreset(target, 'custom');
    const custom = target.querySelector('[data-salvage-dc-custom]');
    custom.value = '';
    custom.dispatchEvent(new target.ownerDocument.defaultView.Event('input', { bubbles: true }));
    await flushRender();
    assert.ok(
      target.querySelector('[data-salvage-dc-custom]'),
      'clearing the input must not yank the control back to the system default mid-edit'
    );

    // Picking a real option hands control back to the persisted value.
    await choosePreset(target, 'dc:12');
    assert.ok(!target.querySelector('[data-salvage-dc-custom]'), 'the custom input closes');
    assert.equal(chosenPreset(target), 'dc:12');
    harness.remount();
  });

  it('the Custom… choice does not leak across components', async () => {
    // It is transient UI state, not draft data.
    const target = await harness.mount(props());
    await choosePreset(target, 'custom');
    assert.ok(target.querySelector('[data-salvage-dc-custom]'));
    harness.remount();

    const next = await harness.mount(props({ component: { id: 'comp-2', name: 'Other' } }));
    assert.equal(chosenPreset(next), 'system');
    assert.ok(!next.querySelector('[data-salvage-dc-custom]'));
    harness.remount();
  });

  it('"Manage presets" is reachable in the zero-tier case (the preset manager stays reachable)', async () => {
    const calls = [];
    const target = await harness.mount(
      props({ salvageCheckTiers: [], onManageCheckPresets: () => calls.push(true) })
    );
    assert.deepEqual(
      selectOptionValues(target, PRESET_TRIGGER),
      ['system', 'custom'],
      'no presets to offer'
    );
    closeSelectPanel(target, PRESET_TRIGGER);

    target.querySelector('[data-salvage-manage-presets]').click();
    assert.deepEqual(calls, [true], 'the deep link fires');
    harness.remount();
  });

  it('the persisted `routed` token is DISPLAYED as "Routed by check", never raw', async () => {
    // `ui-entity-editors` -> Component Studio req 4.
    const target = await harness.mount(props({ salvageResolutionMode: 'routed' }));
    const pill = target.querySelector('[data-salvage-mode]');
    assert.ok(pill, 'the salvage card names its mode');
    assert.equal(pill.dataset.salvageMode, 'routed', 'the PERSISTED token is unchanged');
    assert.equal(pill.textContent.trim(), localized(ROUTED), 'and is displayed by its label');
    harness.remount();
  });

  it('and the mode pill is the reference MICRO pill, not the default chip', async () => {
    // The reference builds it from the prototype's own `pill()` helper.
    const target = await harness.mount(props({ salvageResolutionMode: 'progressive' }));
    const pill = target.querySelector('[data-salvage-mode]');
    assert.ok(
      pill.classList.contains('is-list'),
      `the mode pill takes the micro scale; it carried "${pill.className}"`
    );
    assert.ok(
      !pill.classList.contains('is-tag-run'),
      'and not the tag run, which is the scale of a chip a GM CLICKS — this one is read-only'
    );
    harness.remount();
  });

  it('and it is the SECONDARY tone — a quiet fact, not a state to act on', async () => {
    // The reference builds the pill from the prototype's own `pill()` helper with
    // three arguments: the subtle surface, the plain `--fab-border` hairline and the SECONDARY
    // ink. `tone="neutral"` is genuinely a different
    // statement: it inks `--fab-text-muted`, declares no fill at all, and reads as "a fact that
    // is merely present". The mode is a step louder than that. It names the rule that decides
    // this whole panel's shape, on a surface of its own, and it is a step quieter than any
    // semantic family, because it is not a state the GM has to act on.
    const target = await harness.mount(props({ salvageResolutionMode: 'progressive' }));
    const pill = target.querySelector('[data-salvage-mode]');
    assert.ok(
      pill.classList.contains('is-secondary'),
      `the mode pill takes the secondary tone; it carried "${pill.className}"`
    );
    assert.ok(
      !pill.classList.contains('is-neutral'),
      'and not neutral, which paints no fill and would leave the pill on the card behind it'
    );
    harness.remount();
  });

  it('each mode names itself', async () => {
    for (const [mode, key] of [
      ['simple', 'SalvageResolutionSimple'],
      ['progressive', 'SalvageResolutionProgressive'],
    ]) {
      const target = await harness.mount(props({ salvageResolutionMode: mode }));
      assert.equal(
        target.querySelector('[data-salvage-mode]').textContent.trim(),
        localized(`FABRICATE.Admin.SystemSettings.${key}`)
      );
      harness.remount();
    }
  });

  it('the mode pill is EXEMPT from the collapse — it survives salvage being off', async () => {
    // The pill stays when salvage is off.
    const off = await harness.mount(
      props({ component: { salvage: { enabled: false, resultGroups: RESULT_GROUPS } }, salvageResolutionMode: 'routed' })
    );
    const pill = off.querySelector('[data-salvage-mode]');
    assert.ok(pill, 'the mode pill still names the mode while salvage is off');
    assert.equal(pill.textContent.trim(), localized(ROUTED));
    assert.ok(off.querySelector('[data-add-salvage-group]'), 'and the group editor stays');
    // The rest of the chrome still collapses — the exemption is the pill alone.
    assert.ok(off.querySelector('[data-salvage-routing]') === null, 'routing still collapses');
    assert.ok(
      off.querySelector('[data-salvage-dc-override]') === null,
      'the DC control still collapses'
    );
    harness.remount();
  });

  it('the DC control is absent when the system salvage check is off', async () => {
    // The presentation is DERIVED from the two axes: mode × check-enablement.
    const target = await harness.mount(props({ salvageCheckEnabled: false }));
    assert.ok(target.querySelector('[data-salvage-dc-override]') === null);
    // ...but the yield groups still render.
    assert.ok(target.querySelector('[data-salvage-result-groups]'));
    harness.remount();
  });

  it('progressive salvage shows no DC control (it spends a roll, it does not compare one)', async () => {
    const target = await harness.mount(props({ salvageResolutionMode: 'progressive' }));
    assert.ok(target.querySelector('[data-salvage-dc-override]') === null);
    assert.ok(
      target.querySelector('[data-recipe-section="salvage-allow-player-result-reorder"]'),
      'the progressive reorder card renders instead'
    );
    harness.remount();
  });
});
