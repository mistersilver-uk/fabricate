/** StepDetails over a band group: the unstarted stage's Choose one band, editable, stale or locked. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { CHOICE_BAND_MODULES } from '../helpers/choiceBandModules.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const COMPONENTS = 'src/ui/svelte/components';
const STEP_DETAILS = 'src/ui/svelte/apps/journal/StepDetails.svelte';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-journal-stage-band-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/utils/scalars.js',
    'src/ui/svelte/apps/journal/historyPresentation.js',
    'src/ui/svelte/util/focusWhenEnabled.js',
    'src/ui/svelte/util/statusChipTone.js',
    'src/utils/checkAdjustmentFormat.js',
    'src/ui/svelte/apps/journal/runDetailPresentation.js',
    'src/ui/svelte/util/toolAlternativeChip.js',
    'src/ui/presenters/resultKindGlyphs.js',
  ],
  compiledModules: [
    ...CHOICE_BAND_MODULES,
    ...['EssencePool', 'SlotRow', 'ChoiceOptionList', 'RadioCardGroup', 'ListRow', 'Chip'].map(
      (name) => `${COMPONENTS}/${name}.svelte`
    ),
    'src/ui/svelte/apps/journal/JournalFactRow.svelte',
    'src/ui/svelte/components/FillBar.svelte',
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/Meter.svelte',
    'src/ui/svelte/components/Field.svelte',
    STEP_DETAILS,
  ],
  componentPath: STEP_DETAILS,
  rootClass: 'fabricate-app',
});

const option = (index, name, available, held) => ({
  index,
  id: `opt-${index}`,
  kind: 'component',
  name,
  img: null,
  icon: null,
  colorToken: null,
  need: 1,
  available,
  candidates: held > 0 ? [{ itemId: `item-${index}`, name, img: null, held, available }] : [],
  held,
});
const QUENCH = option(0, 'Quench Oil', true, 2);
const BRINE = option(1, 'Brine', false, 0);

function availability({ selectedOptionIndex = 0, chosen = QUENCH } = {}) {
  return {
    routes: [],
    choices: [
      {
        groupId: 'g-quench',
        selectedOptionIndex,
        options: [QUENCH, BRINE],
        band: true,
        report: [[{ have: 2, need: 1, claimedAbove: 0 }], [{ have: 0, need: 1, claimedAbove: 0 }]],
      },
    ],
    requirements: [{ groupId: 'g-quench', name: 'Quench', selectedOptionIndex, option: chosen }],
  };
}

function mountStage({ editable = true, ...shape } = {}) {
  const writes = [];
  const journal = {
    setSelection: (_run, plan) => {
      writes.push(plan.ingredientOptionOverrides);
    },
  };
  const step = { stepId: 's1', selectionAvailability: availability(shape), selectionPlan: {} };
  return harness
    .mount({ step, run: { id: 'run-1' }, journal, editable })
    .then((target) => ({ target, writes }));
}

const bandIn = (target) => target.querySelector('[data-journal-stage-band="g-quench"]');
const frame = (target, id) => target.querySelector(`[data-choice-band-frame="${id}"]`);

describe('StepDetails with a Choose one band', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  after(async () => {
    restoreI18n?.();
    await harness.teardown();
  });
  afterEach(harness.remount);

  it('draws the band, not a slot, opened on the selected option', async () => {
    const { target } = await mountStage();

    assert.equal(bandIn(target).getAttribute('role'), 'radiogroup');
    assert.ok(!target.querySelector('[data-slot-id="g-quench"]'), 'the band group draws no slot');
    assert.equal(frame(target, '0').getAttribute('aria-checked'), 'true');
    assert.ok(
      frame(target, '1').textContent.includes(
        localized('FABRICATE.App.Crafting.Band.NeedMore', { count: 1, name: 'Brine' })
      )
    );
  });

  it('writes the option override when an unstarted stage chooses a short frame', async () => {
    const { target, writes } = await mountStage();
    frame(target, '1').click();
    assert.deepEqual(writes, [{ 'g-quench': { optionIndex: 1 } }]);
  });

  it('keeps a stale pick chosen and short, and says the selection went stale', async () => {
    const { target } = await mountStage({ selectedOptionIndex: 1, chosen: null });

    assert.equal(frame(target, '1').getAttribute('aria-checked'), 'true');
    assert.equal(frame(target, '1').dataset.frameState, 'short');
    assert.ok(target.textContent.includes(localized('FABRICATE.App.Journal.Stage.StaleSelection')));
  });

  it('draws a locked stage band inert, writing nothing', async () => {
    const { target, writes } = await mountStage({ editable: false });

    assert.equal(bandIn(target).getAttribute('role'), 'group');
    assert.equal(target.querySelectorAll('[data-choice-band-frame][role="img"]').length, 2);
    frame(target, '1').click();
    assert.deepEqual(writes, []);
  });
});
