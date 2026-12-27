/**
 * The task row's bottom strip in each resolution mode: d100 draws its success chance, a Simple
 * task names whether it rolls a pass-or-fail check and claims no chance, a Routed task names the
 * DC its outcomes are graded against and Progressive its thresholds, neither with a chance.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { GATHERING_TASK_ROW_HARNESS } from '../helpers/gatheringTaskRowHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...GATHERING_TASK_ROW_HARNESS,
  tmpPrefix: 'fabricate-task-row-modes-',
});

const DETAIL = 'FABRICATE.App.Gathering.Detail.';
const task = (overrides) => ({
  id: 'task-1',
  name: 'Vein',
  attemptable: true,
  blockedReasons: [],
  successChance: null,
  ...overrides,
});

const stripOf = (root) => root.querySelector(':scope .fabricate-list-row-aside');
const checkOf = (root) => root.querySelector(':scope [data-gathering-check]');
const nameOf = (root) =>
  root.querySelector(':scope .gathering-task-summary').getAttribute('aria-label');

describe('GatheringTaskRow in each resolution mode', () => {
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

  for (const [rolls, valueKey] of [
    [true, 'CheckPassFail'],
    [false, 'CheckNoRoll'],
  ]) {
    it(`names a Simple task that ${rolls ? 'rolls' : 'does not roll'} in the strip, with no chance`, async () => {
      const root = await harness.mount({
        task: task({ resolutionMode: 'simple', check: { rolls } }),
      });
      const check = checkOf(root);
      assert.ok(Boolean(check), 'the strip names the check');
      assert.equal(check.dataset.gatheringCheckRolls, String(rolls));
      assert.ok(check.textContent.includes(localized(`${DETAIL}CheckLabel`)), 'the kicker');
      const value = check.querySelector(':scope [data-gathering-check-value]');
      assert.equal(value.textContent.trim(), localized(`${DETAIL}${valueKey}`));
      assert.ok(!root.querySelector(':scope [data-gathering-success]'), 'no chance bar');
      assert.ok(!root.querySelector(':scope [role="meter"]'), 'no meter of any kind');
      assert.ok(
        nameOf(root).includes(
          localized(`${DETAIL}CheckSummary`, { value: localized(`${DETAIL}${valueKey}`) })
        ),
        'the strip is part of the row’s name'
      );
    });
  }

  it('keeps the d100 success chance and names no check', async () => {
    const root = await harness.mount({
      task: task({ resolutionMode: 'd100', successChance: 0.55 }),
    });
    assert.ok(Boolean(root.querySelector(':scope [data-gathering-success]')), 'the chance');
    assert.ok(!checkOf(root), 'no check strip');
  });

  for (const [resolutionMode, check, value] of [
    ['routed', { rolls: true, ladder: 'outcomes', dc: 13 }, ['RowCheck.Dc', { dc: 13 }]],
    ['progressive', { rolls: true, ladder: 'steps', dc: null }, ['RowCheck.Thresholds']],
  ]) {
    it(`names what a ${resolutionMode} roll is graded against in the strip, with no chance`, async () => {
      const root = await harness.mount({ task: task({ resolutionMode, check }) });
      const strip = checkOf(root);
      assert.ok(Boolean(strip), `${resolutionMode} draws the check strip`);
      const words = localized(`FABRICATE.App.Gathering.${value[0]}`, value[1]);
      const shown = strip.querySelector(':scope [data-gathering-check-value]');
      assert.equal(shown.textContent.trim(), words);
      assert.ok(!shown.textContent.includes(localized(`${DETAIL}CheckPassFail`)), 'no pass / fail');
      assert.ok(!root.querySelector(':scope [role="meter"]'), 'no meter of any kind');
      assert.ok(
        nameOf(root).includes(localized(`${DETAIL}CheckSummary`, { value: words })),
        'the strip is part of the row’s name'
      );
    });
  }

  it('draws no strip for a Simple row that carries no check, as an opaque row does', async () => {
    const root = await harness.mount({ task: task({ resolutionMode: 'simple' }) });
    assert.ok(!stripOf(root));
  });
});
