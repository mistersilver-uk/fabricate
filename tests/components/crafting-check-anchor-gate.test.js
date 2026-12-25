/** The anchor gate. */
import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import {
  CHECKS_TREE_COMPILED_MODULES,
  CHECKS_TREE_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-anchor-gate-',
  rawModules: [
    ...CHECKS_TREE_RAW_MODULES,
    'src/utils/rollExpressionAverage.js',
    'src/utils/rollFormulaRollability.js',
    // The DC-macro card is part of the routed tree, through its dcMode.
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/model/macroReference.js',
  ],
  compiledModules: [
    ...CHECKS_TREE_COMPILED_MODULES,
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/ItemDropZone.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/apps/manager/checks/CheckDcMacroCard.svelte',
    'src/ui/svelte/apps/manager/checks/CheckNameCard.svelte',
    'src/ui/svelte/apps/manager/checks/CheckDifficultyCard.svelte',
    'src/ui/svelte/apps/manager/checks/CheckFormulaFields.svelte',
    'src/ui/svelte/apps/manager/checks/CheckRecipeTiers.svelte',
    'src/ui/svelte/apps/manager/checks/CheckTriggers.svelte',
    'src/ui/svelte/apps/manager/checks/CraftingCheckEditor.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/CraftingCheckEditor.svelte',
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

/** A check carrying BOTH tier lists and one recipe difficulty tier, so nothing is hidden by
 *  emptiness rather than by the gate under test. */
function check(type) {
  return {
    type,
    rollFormula: '1d20',
    dc: 12,
    thresholdMode: 'meet',
    tiers: [{ id: 'tier-a', name: 'Apprentice work', dc: 10 }],
    relativeOutcomes: [
      { id: 'o1', name: 'Ruined', dc: -5, success: false },
      { id: 'o2', name: 'Fine', dc: 0, success: true },
    ],
    fixedOutcomes: [
      { id: 'f1', name: 'Ruined', start: 1, end: 10, success: false },
      { id: 'f2', name: 'Fine', start: 11, end: 20, success: true },
    ],
  };
}

async function render({ type, resolutionMode }) {
  return harness.mount({
    value: check(type),
    resolutionMode,
    showTiers: true,
    section: '',
  });
}

function anchoredSurfaces(target) {
  return {
    // The DC-source chooser is part of the anchored set.
    dcSource: target.querySelector('[data-dc-mode-option="dynamic"]') !== null,
    difficulty: target.querySelector('[data-check-difficulty-card]') !== null,
    tiers: target.querySelector('[data-routed-tiers]') !== null,
    previewAgainst: target.querySelector('[data-preview-against]') !== null,
  };
}

const ALL_SHOWN = { dcSource: true, difficulty: true, tiers: true, previewAgainst: true };
const ALL_WITHHELD = { dcSource: false, difficulty: false, tiers: false, previewAgainst: false };

describe('the anchor gate is exactly a routed-check mode AND fixed', () => {
  it('withholds all three anchored surfaces on routedByCheck + fixed', async () => {
    const target = await render({ type: 'fixed', resolutionMode: 'routedByCheck' });
    assert.deepEqual(
      anchoredSurfaces(target),
      ALL_WITHHELD,
      'a fixed routed check matches absolute values, so it has nothing to anchor against'
    );
  });

  it('shows all three on routedByCheck + relative, which is defined by its DC', async () => {
    const target = await render({ type: 'relative', resolutionMode: 'routedByCheck' });
    assert.deepEqual(
      anchoredSurfaces(target),
      ALL_SHOWN,
      'every relative tier threshold is an offset from the DC, so the gate must not fire'
    );
  });

  it('withholds all three anchored surfaces on iterative + fixed, which rolls the same routed check', async () => {
    const target = await render({ type: 'fixed', resolutionMode: 'iterative' });
    assert.deepEqual(anchoredSurfaces(target), ALL_WITHHELD);
  });

  it('shows all three on iterative + relative', async () => {
    const target = await render({ type: 'relative', resolutionMode: 'iterative' });
    assert.deepEqual(anchoredSurfaces(target), ALL_SHOWN);
  });

  it('does not WIDEN to any fixed check: a fixed salvage check keeps its anchor', async () => {
    // Salvage reuses this editor with no system resolution mode; gathering passes routedByCheck.
    for (const resolutionMode of [null, undefined, 'routedByIngredients', 'simple']) {
      harness.remount();
      const target = await render({ type: 'fixed', resolutionMode });
      assert.deepEqual(
        anchoredSurfaces(target),
        ALL_SHOWN,
        `fixed under resolutionMode=${String(resolutionMode)} still has a DC, so nothing is withheld`
      );
    }
  });

  it('does not NARROW to the check type alone: relative under any mode shows all three', async () => {
    for (const resolutionMode of [null, 'routedByCheck', 'iterative', 'simple']) {
      harness.remount();
      const target = await render({ type: 'relative', resolutionMode });
      assert.deepEqual(anchoredSurfaces(target), ALL_SHOWN);
    }
  });

  it('withholds PREVIEW AGAINST when there is no tier to preview, which is a different reason', async () => {
    const target = await harness.mount({
      value: { ...check('relative'), tiers: [] },
      resolutionMode: 'routedByCheck',
      showTiers: true,
      section: '',
    });
    assert.ok(
      target.querySelector('[data-preview-against]') === null,
      'a selector with one option is not a choice'
    );
    assert.ok(
      target.querySelector('[data-check-difficulty-card]'),
      'the emptiness of the tier list must not be confused with the anchor gate'
    );
    assert.ok(
      target.querySelector('[data-dc-mode-option="dynamic"]'),
      'nor with the DC-source chooser, which the same gate governs'
    );
  });
});

describe('CraftingCheckEditor names its record by the localized crafting noun', () => {
  let restore;
  before(() => {
    restore = installKeyedI18n({ fillSlots: true });
  });
  after(() => restore());

  it('fills the difficulty copy with the crafting noun when none is passed', async () => {
    const target = await render({ type: 'relative', resolutionMode: 'routedByCheck' });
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
    const record = rendered('FABRICATE.Admin.Manager.Checks.RecordNoun.Gathering');
    const target = await harness.mount({
      value: check('relative'),
      resolutionMode: 'routedByCheck',
      showTiers: false,
      recordNoun: record,
      section: '',
    });
    const key = 'FABRICATE.Admin.Manager.Checks.Evaluation';
    assert.ok(target.textContent.includes(rendered(`${key}.SourceFixedDescOverride`, { record })));
    assert.ok(!mentions(target.textContent, `${key}.SourceFixedDesc`));
  });
});
