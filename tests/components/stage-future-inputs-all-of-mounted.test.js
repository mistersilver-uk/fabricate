/** A future stage's input preview over an All-of option: its row states no quantity of its own. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const component = (name) => `src/ui/svelte/components/${name}.svelte`;
const STAGE_FUTURE_INPUTS = 'src/ui/svelte/apps/journal/StageFutureInputs.svelte';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-stage-future-inputs-all-of-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/apps/journal/runDetailPresentation.js',
    'src/utils/checkAdjustmentFormat.js',
    'src/utils/scalars.js',
  ],
  compiledModules: [...['Medallion', 'Kicker', 'ListRow'].map(component), STAGE_FUTURE_INPUTS],
  componentPath: STAGE_FUTURE_INPUTS,
});

const stage = {
  inputPreview: {
    routes: [
      {
        id: 'route-1',
        name: 'Hafted stock',
        groups: [
          {
            id: 'g1',
            options: [
              { id: 'g1:0', kind: 'allOf', name: 'Oak Haft + Leather Strip', need: 2 },
              { id: 'g1:1', kind: 'component', name: 'Bone Grip', need: 3 },
            ],
          },
        ],
      },
    ],
  },
};

describe('StageFutureInputs over an All-of option', () => {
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

  it('draws the All-of row with no quantity, beside a sibling that keeps its own', async () => {
    const target = await harness.mount({ stage });
    const [bundle, bone] = [...target.querySelectorAll('.fabricate-list-row')];
    const quantityOf = (row) => row.querySelector('.fabricate-list-row-quantity');

    assert.ok(bundle && bone, 'both options are drawn');
    assert.ok(!quantityOf(bundle), 'the All-of states no quantity of its own');
    assert.equal(
      quantityOf(bone).textContent.trim(),
      localized('FABRICATE.App.Journal.Quantity', { n: 3 })
    );
  });
});
