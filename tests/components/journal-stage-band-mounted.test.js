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
const SALT = option(0, 'Salt', true, 1);
const ASH = option(1, 'Ash', false, 1);
const LYE = {
  ...option(2, 'Lye', false, 0),
  kind: 'allOf',
  need: 2,
  candidates: [],
  parts: [SALT, { ...ASH, need: 3 }],
};

/** The builder's shape: an override naming a removed option leaves no index and no option. */
function availability({ selectedOptionIndex = 0, chosen = QUENCH } = {}) {
  return {
    routes: [],
    choices: [
      {
        groupId: 'g-quench',
        selectedOptionIndex,
        options: [QUENCH, BRINE, LYE],
        band: true,
        report: [
          [{ have: 2, need: 1, claimedAbove: 0, satisfied: true }],
          [{ have: 0, need: 1, claimedAbove: 0 }],
          [
            { have: 1, need: 1, claimedAbove: 0 },
            { have: 1, need: 3, claimedAbove: 0 },
          ],
        ],
      },
    ],
    requirements: [{ groupId: 'g-quench', name: 'Quench', selectedOptionIndex, option: chosen }],
  };
}

/** A currency frame the 10 gp purse cannot pay beside the 6 gp the stage claims above it. */
const COIN = {
  ...option(1, '6 gp', false, 0),
  kind: 'currency',
  need: 6,
  held: 0,
  unitLabel: 'Gold',
};
const coinAvailability = () => ({
  routes: [],
  choices: [
    {
      groupId: 'g-quench',
      selectedOptionIndex: 1,
      options: [QUENCH, COIN],
      band: true,
      report: [
        [{ have: 2, need: 1, claimedAbove: 0, satisfied: true }],
        [{ have: 10, need: 6, claimedAbove: 6 }],
      ],
    },
  ],
  requirements: [{ groupId: 'g-quench', name: 'Quench', selectedOptionIndex: 1, option: COIN }],
});

function mountStage({ editable = true, busy = false, selectionAvailability, ...shape } = {}) {
  const writes = [];
  const journal = {
    busyRunId: busy ? 'run-1' : null,
    setSelection: (_run, plan) => {
      writes.push(plan.ingredientOptionOverrides);
    },
  };
  const step = {
    stepId: 's1',
    selectionAvailability: selectionAvailability ?? availability(shape),
    selectionPlan: {},
  };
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
    assert.equal(
      bandIn(target).getAttribute('aria-label'),
      localized('FABRICATE.App.Crafting.Band.TitleNamed', { group: 'Quench' })
    );
    assert.ok(!target.querySelector('[data-slot-id="g-quench"]'), 'the band group draws no slot');
    assert.equal(frame(target, '0').getAttribute('aria-checked'), 'true');
    assert.ok(
      frame(target, '1').textContent.includes(
        localized('FABRICATE.App.Crafting.Band.NeedMore', { count: 1, name: 'Brine' })
      )
    );
  });

  it('reads a currency frame short in its unit beside the currency used above it', async () => {
    const { target } = await mountStage({ selectionAvailability: coinAvailability() });

    assert.equal(frame(target, '1').getAttribute('aria-checked'), 'true');
    assert.equal(frame(target, '1').dataset.frameState, 'short');
    const text = frame(target, '1').textContent;
    assert.ok(
      text.includes(
        localized('FABRICATE.App.Crafting.Band.NeedMoreCurrency', {
          count: 2,
          unit: 'Gold',
          name: '6 gp',
        })
      ),
      text
    );
    assert.ok(
      text.includes(
        localized('FABRICATE.App.Crafting.Band.UsedAboveCurrency', { count: 6, unit: 'Gold' })
      ),
      text
    );
  });

  it('writes the option override when an unstarted stage chooses a short frame', async () => {
    const { target, writes } = await mountStage();
    frame(target, '1').click();
    assert.deepEqual(writes, [{ 'g-quench': { optionIndex: 1 } }]);
  });

  it('draws an All-of frame one tile per part, each against its own report', async () => {
    const { target } = await mountStage();
    const tiles = [...frame(target, '2').querySelectorAll('[data-slot-state]')];

    assert.deepEqual(
      tiles.map((tile) => tile.dataset.slotState),
      ['met', 'short']
    );
    assert.equal(frame(target, '2').dataset.frameState, 'short');
  });

  it('keeps a stale pick chosen on its fallback, short, and says the selection went stale', async () => {
    const { target } = await mountStage({ selectedOptionIndex: null, chosen: null });

    assert.equal(frame(target, '0').getAttribute('aria-checked'), 'true');
    assert.equal(frame(target, '0').dataset.frameState, 'short');
    assert.ok(
      frame(target, '0').textContent.includes(localized('FABRICATE.App.Crafting.Band.Stale'))
    );
    assert.ok(target.textContent.includes(localized('FABRICATE.App.Journal.Stage.StaleSelection')));
  });

  it('keeps the band a choice while a command is pending, marked busy and writing nothing', async () => {
    const { target, writes } = await mountStage({ busy: true });

    assert.equal(bandIn(target).getAttribute('role'), 'radiogroup');
    assert.equal(bandIn(target).getAttribute('aria-busy'), 'true');
    frame(target, '1').click();
    assert.deepEqual(writes, []);
  });

  it('draws a locked stage band inert, writing nothing', async () => {
    const { target, writes } = await mountStage({ editable: false });

    assert.equal(bandIn(target).getAttribute('role'), 'group');
    assert.equal(target.querySelectorAll('[data-choice-band-frame][role="img"]').length, 3);
    frame(target, '1').click();
    assert.deepEqual(writes, []);
  });
});
