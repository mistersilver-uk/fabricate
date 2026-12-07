/** The complications section's dice-condition comparator: each option is its symbol and a lang key's words. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  closeSelectPanel,
  selectOptionLabels,
  selectOptionValues,
} from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const COMPARATOR = '[data-complication-roll-condition-cmp]';
const repoRoot = resolve(import.meta.dirname, '../..');
const sectionPath = 'src/ui/svelte/apps/manager/component/ComponentComplicationsSection.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-complications-comparators-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/utils/componentComplications.js',
    'src/ui/model/complicationSummary.js',
    'src/ui/model/macroReference.js',
    'src/systems/characterPrerequisites.js',
    // The one derivation of a `<Stepper>`'s three accessible names from its field label;
    // the roll condition's comparand reaches it.
    'src/ui/svelte/components/stepperLabels.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/ItemDropZone.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    // The trigger clause and the dice-condition comparator render `Select.svelte`; an
    // unregistered rendered component hangs its harness rather than failing it.
    'src/ui/svelte/components/Select.svelte',
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/apps/manager/ComplicationEffectRow.svelte',
    'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    'src/ui/svelte/components/RowDisclosure.svelte',
    // The roll condition's comparand is the shared signed-integer stepper.
    'src/ui/svelte/components/Stepper.svelte',
    sectionPath,
  ],
  componentPath: sectionPath,
});

const COMPLICATION = {
  id: 'cx-1',
  name: 'Slag inclusion',
  description: '',
  severity: 'major',
  visibility: 'gmOnly',
  activities: { crafting: true, salvage: false, gathering: false },
  match: 'any',
  when: { stageAwarded: false, stagePartial: false, stageMissed: true, checkTrigger: null },
  rollCondition: { enabled: true, expr: '1d20', cmp: 'eq', value: '1' },
  effectRoll: { enabled: false, expr: '1d6', label: '' },
};

let restoreI18n = () => {};
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  return harness.teardown();
});

describe('ComponentComplicationsSection comparator labels (mounted)', () => {
  it('offers each numeric operator as its symbol and the words its lang key carries', async () => {
    const target = await harness.mount({
      activityProgressive: { crafting: true, salvage: true, gathering: true },
      onChange: () => {},
      complications: [COMPLICATION],
    });
    target.querySelector('[data-complication-disclosure]').click();
    await new Promise((done) => setTimeout(done, 0));
    const operatorKey = 'FABRICATE.Admin.Manager.CharacterPrerequisites.Operators';
    const expected = [
      ['eq', '=', 'Equals'],
      ['neq', '≠', 'NotEquals'],
      ['gt', '>', 'GreaterThan'],
      ['gte', '≥', 'AtLeast'],
      ['lt', '<', 'LessThan'],
      ['lte', '≤', 'AtMost'],
    ];
    assert.deepEqual(
      selectOptionValues(target, COMPARATOR),
      expected.map(([id]) => id)
    );
    assert.deepEqual(
      selectOptionLabels(target, COMPARATOR),
      expected.map(([, symbol, name]) => `${symbol} · ${localized(`${operatorKey}.${name}`)}`)
    );
    closeSelectPanel(target, COMPARATOR);
  });
});
