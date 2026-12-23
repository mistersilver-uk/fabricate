/**
 * Characterization suite for `SimpleCraftingCheckEditor`'s dynamic-DC macro drop zone.
 */

import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { CHECKS_TREE_RAW_MODULES } from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { installMacroHooks } from '../helpers/macroHooksFake.js';
import {
  createMountedComponentHarness,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-simple-check-characterization-',
  rawModules: [
    // The popover closure the shared picker composes, which spreads the Foundry bridge.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/ui/svelte/apps/manager/checks/checksSelectOptions.js',
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/components/stepperLabels.js',
    'src/utils/craftingCheckExpression.js',
    // The macro reference and drop helpers.
    'src/ui/model/macroReference.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/svelte/actions/dragDrop.js',
    // The formula field's quick-add chips are derived from the active world rather than
    // hard-coded, so the tree imports the derivation and its preset bundles.
    'src/config/modifierExpressionSuggestions.js',
    'src/config/gatheringCharacterModifierPresets.js',
    // The shared copy helpers. `CheckDifficultyCard` interpolates the activity's record
    // noun into its two DC-source sentences through `interpolate`.
    'src/ui/svelte/apps/manager/checks/checksCopy.js',
    // The deterministic roll-expression reducer. The formula card reads the `avg` of the
    // authored formula from it.
    'src/utils/rollExpressionAverage.js',
    'src/utils/rollFormulaRollability.js',
    // A trigger's own summary and the common-trigger presets.
    'src/ui/svelte/apps/manager/checks/checkTriggerSummary.js',
    'src/ui/svelte/apps/manager/checks/checkTriggerPresets.js',
    // The evaluation controls and read-only band model, whose closure reaches the
    // engine's routing.
    ...CHECKS_TREE_RAW_MODULES,
  ],
  compiledModules: [
    'src/ui/svelte/components/ItemDropZone.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/RadioCardGroup.svelte',
    // The shared numeric stepper the DC.
    'src/ui/svelte/components/Stepper.svelte',
    // The shared icon fact row, used by the simple check's Outcomes section (the two-outcome
    // pass/fail statement). `tests/components/mounted-harness-primitive-allowlist.test.js` turns
    // the omission of a dependency here into a failure rather than a hung suite.
    'src/ui/svelte/apps/manager/IconFactRow.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Field.svelte',
    // The shared button primitive: the recipe-tier list and the trigger list are both
    // extended by its `dashed` role.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/apps/manager/checks/CheckDcMacroCard.svelte',
    'src/ui/svelte/components/RollDataExpressionInput.svelte',
    'src/ui/svelte/apps/manager/checks/CheckPromptOptions.svelte',
    'src/ui/svelte/apps/manager/checks/CheckDifficultyCard.svelte',
    // The Difficulty card's count callouts.
    'src/ui/svelte/components/Callout.svelte',
    // The threshold band strip.
    'src/ui/svelte/components/ThresholdBandStrip.svelte',
    // The range bar's marker.
    'src/ui/svelte/components/RangeBarMarker.svelte',
    'src/ui/svelte/apps/manager/checks/CheckFormulaFields.svelte',
    // The counting pool and the shared character-value field.
    'src/ui/svelte/components/Select.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/apps/manager/checks/CheckCharacterValueField.svelte',
    'src/ui/svelte/apps/manager/checks/CheckCountInputField.svelte',
    'src/ui/svelte/apps/manager/checks/CheckCountInset.svelte',
    'src/ui/svelte/apps/manager/checks/CheckCountPoolFields.svelte',
    // The additional-dice group and its option well.
    'src/ui/svelte/apps/manager/checks/CheckAdditionalDiceFields.svelte',
    'src/ui/svelte/apps/manager/checks/CheckOptionGroup.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    // The tier card renders the product's one ordered list, which draws its controls
    // through the icon button and its opener through the row disclosure.
    'src/ui/svelte/components/SortableList.svelte',
    'src/ui/svelte/components/RowDisclosure.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/apps/manager/checks/CheckRecipeTiers.svelte',
    // The shared status card: a trigger's break-tools effect is its own bordered card.
    'src/ui/svelte/components/ToggleCard.svelte',
    'src/ui/svelte/components/RuleSentence.svelte',
    'src/ui/svelte/components/RuleRow.svelte',
    'src/ui/svelte/apps/manager/checks/CheckTriggers.svelte',
    // The shared one-of-n picker and its compiled graph, rendered by this editor's
    // Preview-against control and by the trigger editor's five.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/apps/manager/checks/SimpleCraftingCheckEditor.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/SimpleCraftingCheckEditor.svelte',
});

/** A dynamic-DC check value, which is the only mode that renders the macro zone. */
function dynamicValue(overrides = {}) {
  return {
    rollFormula: '1d20',
    dc: 15,
    thresholdMode: 'meet',
    dcMode: 'dynamic',
    tiers: [],
    macroUuid: null,
    diceCrits: [],
    ...overrides,
  };
}

/**
 * Dispatch a real `drop` carrying a Foundry drag payload. The `dragDrop` action reads it
 * through `getDragEventData`, so this exercises the whole shipped path rather than calling
 * the handler directly.
 */
function dropPayload(node, payload) {
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', {
    value: { getData: () => JSON.stringify(payload) },
  });
  node.dispatchEvent(event);
}

const MACRO_MISSING = 'FABRICATE.Admin.Manager.Checks.Crafting.MacroMissing';

describe('SimpleCraftingCheckEditor macro drop — characterization', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  after(() => {
    restoreI18n();
    harness.teardown();
    delete globalThis.fromUuid;
  });

  it('renders the macro drop zone in dynamic mode and not in static mode', async () => {
    const target = await harness.mount({ value: dynamicValue(), onChange: () => {} });
    assert.ok(
      Boolean(target.querySelector('[data-check-macro-dropzone]')),
      'the dynamic-DC section carries the macro drop zone'
    );

    await harness.setProps({ value: dynamicValue({ dcMode: 'static' }) });
    assert.ok(
      !target.querySelector('[data-check-macro-dropzone]'),
      'the static-DC section has no macro drop zone'
    );
    harness.remount();
  });

  it('accepts a world Macro payload and emits its uuid', async () => {
    const emitted = [];
    const target = await harness.mount({
      value: dynamicValue(),
      onChange: (next) => emitted.push(next),
    });

    dropPayload(target.querySelector('[data-check-macro-dropzone]'), {
      type: 'Macro',
      uuid: 'Macro.world-dc',
    });

    assert.equal(emitted.length, 1, 'exactly one change is emitted');
    assert.equal(emitted[0].macroUuid, 'Macro.world-dc');
    assert.equal(emitted[0].rollFormula, '1d20', 'every other authored field survives');
    harness.remount();
  });

  it('accepts a COMPENDIUM Macro payload, which carries pack+id and no uuid', async () => {
    const emitted = [];
    const target = await harness.mount({
      value: dynamicValue(),
      onChange: (next) => emitted.push(next),
    });

    dropPayload(target.querySelector('[data-check-macro-dropzone]'), {
      type: 'Macro',
      pack: 'my-module.macros',
      id: 'dc-macro',
    });

    assert.equal(emitted.length, 1, 'a module-shipped macro is the common case, not an edge');
    assert.equal(emitted[0].macroUuid, 'Compendium.my-module.macros.dc-macro');
    harness.remount();
  });

  it('rejects a payload that is not a Macro, and one with no resolvable uuid', async () => {
    const emitted = [];
    const target = await harness.mount({
      value: dynamicValue(),
      onChange: (next) => emitted.push(next),
    });
    const zone = target.querySelector('[data-check-macro-dropzone]');

    for (const payload of [
      { type: 'Item', uuid: 'Item.not-a-macro' },
      { type: 'Actor', uuid: 'Actor.hero' },
      { type: 'Macro' },
      { type: 'Macro', pack: 'my-module.macros' },
    ]) {
      dropPayload(zone, payload);
    }

    assert.equal(emitted.length, 0, 'none of the four payloads emits a change');
    harness.remount();
  });

  it('renders the resolved macro NAME when `fromUuid` resolves the document', async () => {
    globalThis.fromUuid = async (uuid) =>
      uuid === 'Macro.world-dc' ? { name: 'Scaling DC', type: 'script' } : null;

    const target = await harness.mount({
      value: dynamicValue({ macroUuid: 'Macro.world-dc' }),
      onChange: () => {},
    });
    await new Promise((done) => setTimeout(done, 0));
    await harness.setProps({ value: dynamicValue({ macroUuid: 'Macro.world-dc' }) });

    assert.match(
      target.querySelector('[data-check-macro-dropzone]').textContent,
      /Scaling DC/,
      'the linked card names the macro rather than echoing its uuid'
    );
    harness.remount();
  });

  it('renders a MISSING state when `fromUuid` resolves nothing', async () => {
    globalThis.fromUuid = async () => null;

    const target = await harness.mount({
      value: dynamicValue({ macroUuid: 'Macro.deleted' }),
      onChange: () => {},
    });
    await new Promise((done) => setTimeout(done, 0));
    await harness.setProps({ value: dynamicValue({ macroUuid: 'Macro.deleted' }) });

    const zone = target.querySelector('[data-check-macro-dropzone]');
    assert.equal(zone.getAttribute('data-item-drop-state'), 'missing');
    assert.equal(
      zone.querySelector('strong').textContent.trim(),
      localized(MACRO_MISSING),
      'an unresolvable link is SHOWN as broken rather than silently rendering the uuid'
    );
    harness.remount();
  });

  it('falls back to the raw uuid when `fromUuid` is not installed at all', async () => {
    delete globalThis.fromUuid;

    const target = await harness.mount({
      value: dynamicValue({ macroUuid: 'Macro.no-bridge' }),
      onChange: () => {},
    });

    assert.match(
      target.querySelector('[data-check-macro-dropzone]').textContent,
      /Macro\.no-bridge/,
      'outside Foundry the uuid itself is the best available label'
    );
    harness.remount();
  });

  it('unlinks the macro to null through the `data-unlink-macro` control', async () => {
    globalThis.fromUuid = async () => ({ name: 'Scaling DC', type: 'script' });
    const emitted = [];
    const target = await harness.mount({
      value: dynamicValue({ macroUuid: 'Macro.world-dc' }),
      onChange: (next) => emitted.push(next),
    });

    const unlink = target.querySelector('[data-unlink-macro]');
    assert.ok(Boolean(unlink), 'a linked macro offers an unlink control');
    unlink.click();

    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].macroUuid, null, 'unlink CLEARS rather than deleting the key');
    harness.remount();
  });

  it('offers no unlink control while nothing is linked', async () => {
    const target = await harness.mount({ value: dynamicValue(), onChange: () => {} });
    assert.ok(
      !target.querySelector('[data-unlink-macro]'),
      'the empty state is a drop prompt, not an unlink affordance'
    );
    harness.remount();
  });
});

describe('SimpleCraftingCheckEditor DC macro zone follows a renamed macro', () => {
  const UUID = 'Macro.world-dc';
  let hooks;
  let docs;

  const settle = async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    await new Promise((done) => setTimeout(done, 0));
  };
  const zoneOf = (target) => target.querySelector('[data-check-macro-dropzone]');
  const fire = async (name, doc, changes = null) => {
    globalThis.Hooks.callAll(name, doc, changes);
    await settle();
  };
  async function mountLinked(macroUuid = UUID) {
    const emitted = [];
    const target = await harness.mount({
      value: dynamicValue({ macroUuid }),
      onChange: (next) => {
        emitted.push(next);
      },
    });
    await settle();
    return { target, emitted };
  }

  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
    delete globalThis.fromUuid;
  });
  beforeEach(() => {
    hooks = installMacroHooks();
    docs = new Map([[UUID, { uuid: UUID, name: 'Scaling DC', type: 'script' }]]);
    Object.assign(globalThis, { fromUuid: async (uuid) => docs.get(uuid) ?? null });
  });
  afterEach(() => {
    hooks.restore();
    harness.remount();
  });

  it('shows the renamed macro and writes nothing', async () => {
    const { target, emitted } = await mountLinked();
    assert.match(zoneOf(target).textContent, /Scaling DC/);
    docs.set(UUID, { uuid: UUID, name: 'Scaling DC 2', type: 'script' });
    await fire('updateMacro', docs.get(UUID), { name: 'Scaling DC 2' });
    assert.match(zoneOf(target).textContent, /Scaling DC 2/);
    assert.deepEqual(emitted, []);
  });

  it('reads a deleted macro as not found, and a late rename does not revive it', async () => {
    const { target, emitted } = await mountLinked();
    const gone = docs.get(UUID);
    docs.delete(UUID);
    await fire('deleteMacro', gone);
    const title = () => zoneOf(target).querySelector('strong').textContent.trim();
    assert.equal(title(), localized(MACRO_MISSING));
    const late = 'Late';
    await fire('updateMacro', { ...gone, name: late }, { name: late });
    assert.equal(title(), localized(MACRO_MISSING), 'a late rename does not revive it');
    assert.ok(
      !zoneOf(target).textContent.includes(late) && !zoneOf(target).textContent.includes(gone.name)
    );
    assert.deepEqual(emitted, []);
  });

  it('drops its subscriptions on unmount, so a later rename changes nothing', async () => {
    const { target, emitted } = await mountLinked();
    assert.equal(hooks.live(), 2);
    harness.remount();
    assert.equal(hooks.live(), 0);
    await fire('updateMacro', docs.get(UUID), { name: 'Gone' });
    assert.ok(!target.textContent.includes('Gone'));
    assert.deepEqual(emitted, []);
  });

  it('ignores the old uuid answer when the link changes mid-read', async () => {
    const held = new Map();
    Object.assign(globalThis, { fromUuid: (uuid) => new Promise((done) => held.set(uuid, done)) });
    const { target } = await mountLinked();
    await harness.setProps({ value: dynamicValue({ macroUuid: 'Macro.other' }) });
    held.get('Macro.other')({ uuid: 'Macro.other', name: 'Fresh', type: 'script' });
    await settle();
    held.get(UUID)({ uuid: UUID, name: 'Stale', type: 'script' });
    await settle();
    assert.match(zoneOf(target).textContent, /Fresh/);
    assert.ok(!zoneOf(target).textContent.includes('Stale'));
  });
});

describe('SimpleCraftingCheckEditor names its record by the localized crafting noun', () => {
  let restore;
  before(async () => {
    await harness.setup();
    restore = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restore();
    harness.teardown();
  });

  it('fills the difficulty copy with the crafting noun when none is passed', async () => {
    const target = await harness.mount({
      value: dynamicValue({ dcMode: 'static' }),
      onChange: () => {},
    });
    const record = rendered('FABRICATE.Admin.Manager.Checks.RecordNoun.Crafting');
    assert.ok(
      target.textContent.includes(
        rendered('FABRICATE.Admin.Manager.Checks.Crafting.DcStaticDesc', { record })
      )
    );
    assert.ok(
      target.textContent.includes(
        rendered('FABRICATE.Admin.Manager.Checks.Evaluation.SourceFixedDesc', { owner: record })
      )
    );
  });

  it('names the record, not a tier, in the fixed source of a screen with no tier table', async () => {
    const record = rendered('FABRICATE.Admin.Manager.Checks.RecordNoun.Salvage');
    const target = await harness.mount({
      value: dynamicValue({ dcMode: 'static' }),
      showDcSource: false,
      recordNoun: record,
      onChange: () => {},
    });
    const key = 'FABRICATE.Admin.Manager.Checks.Evaluation';
    assert.ok(target.textContent.includes(rendered(`${key}.SourceFixedDescOverride`, { record })));
    assert.ok(!mentions(target.textContent, `${key}.SourceFixedDesc`));
  });
});
