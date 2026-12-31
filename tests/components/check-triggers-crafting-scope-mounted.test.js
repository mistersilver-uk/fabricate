/**
 * The shared trigger list without gathering's props, as crafting and salvage mount it: each kind
 * offers only its own conditions, with no gathering fact, and a trigger shows no world step and no
 * Fired state.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  CHECK_TRIGGERS_HARNESS,
  expandTrigger,
  rollTotalTrigger,
  triggerBlock,
} from '../helpers/checkTriggersFixtures.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { openSelectPanel } from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-check-triggers-scope-',
  ...CHECK_TRIGGERS_HARNESS,
});

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const GATHERING_KINDS = ['margin', 'appliedModifier', 'd100Face'];

describe('the shared trigger list outside gathering', () => {
  for (const kind of ['simple', 'routed', 'progressive']) {
    it(`${kind}: offers no gathering condition, and draws no world step or Fired state`, async () => {
      const root = await harness.mount({
        value: triggerBlock([rollTotalTrigger]),
        rollFormula: '1d20',
        kind,
        showBreakTools: true,
      });
      const id = rollTotalTrigger.id;
      expandTrigger(root, id);
      assert.ok(
        root
          .querySelector('[data-recipe-section="trigger-break-tools"]')
          .textContent.includes(
            localized('FABRICATE.Admin.Manager.Checks.Breakage.BreakToolsCardDesc')
          ),
        'the break card says a failed check needs the failure policy too'
      );
      const panel = openSelectPanel(root, '[data-trigger-condition-type]');
      const offered = [...panel.querySelectorAll('[data-popover-option]')].map(
        (row) => row.dataset.popoverOption
      );
      assert.ok(offered.length > 0, 'anti-vacuity: the list is open');
      assert.ok(
        GATHERING_KINDS.every((type) => !offered.includes(type)),
        offered.join(', ')
      );
      assert.ok(root.querySelector('[data-gathering-trigger-world]') === null);
      const legends = [...root.querySelectorAll(':scope .fabricate-rule-row-legend')];
      assert.deepEqual(
        legends.map((legend) => legend.textContent),
        [localized('FABRICATE.Admin.Manager.Checks.Breakage.ConditionLegend')],
        'the condition is the only titled step'
      );
      assert.ok(root.querySelector('[data-rule-row-status]') === null);
    });
  }
});
