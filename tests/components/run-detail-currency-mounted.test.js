/** RunDetail's currency credits: a failed d100 run's credit stated as a reward row. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { projectGatheringRecord } from '../helpers/runDetailFixtures.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-run-detail-currency-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

describe('RunDetail: a gathering run’s currency credit', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  // A d100 run's credit comes from its Failure set, drawn as a fact row beside the drop table.
  it("states a failed d100 run's currency credit as a reward row", async () => {
    const rows = [{ id: 'drop-0', componentId: 'herb', dropped: false, threshold: 90 }];
    const credit = { resultId: 'coin', unit: 'gp', unitName: 'gp', amount: 5 };
    const run = await projectGatheringRecord(
      { checkResult: { provider: 'd100', value: 12, itemRows: rows, items: rows } },
      'failed',
      {
        status: 'committed',
        effects: [
          { effectId: 'results', kind: 'createGatheredResults', phase: 'applied', receipt: [] },
          {
            effectId: 'rewards',
            kind: 'awardRewards',
            phase: 'applied',
            receipt: { currencyCredits: [credit] },
          },
        ],
      }
    );
    assert.equal(run.gatheringYield?.mode, 'd100', 'the run reads as a d100 run');
    const target = await harness.mount({ run });
    const coin = target.querySelector('[data-fact-row]:has(i.fa-coins)');
    assert.ok(coin, target.innerHTML);
    assert.match(coin.textContent.replaceAll(/\s+/g, ' '), /5 gp/);
  });
});
