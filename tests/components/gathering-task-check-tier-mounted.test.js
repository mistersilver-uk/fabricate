/**
 * The gathering task's difficulty tier, mounted in the task editor: the Overview tab's tier
 * select in the check override card for a Routed task and a Simple task whose check is on, a
 * deleted tier kept selected with its warning, and the Validation row that sends its View there.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { fixedOver } from '../helpers/gatheringTaskOverrideCopy.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  chooseSelectOption,
  closeSelectPanel,
  selectOptionLabels,
  selectOptionValues,
} from '../helpers/select-control.js';

const GATHERING = 'FABRICATE.Admin.Manager.Gathering';
const VALIDATION = 'FABRICATE.Admin.Manager.Environment.Tasks.Validation';
const TRIGGER = '[data-gathering-task-check-tier]';
const HARD = { id: 'tier-hard', name: 'Hard', dc: 19, adjustment: null, successes: null };
const EASY = { id: 'tier-easy', name: 'Easy', dc: 10, adjustment: null, successes: null };
const TIERED = { dc: 15, thresholdMode: 'meet', tiers: [EASY, HARD] };

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-check-tier-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

/** Mount one task on `activeTab`, recording its patches and tab changes; a `host` writes them back. */
async function mountTask(task, { mode = 'routed', checkConfig, gatheringCheck, tab, host } = {}) {
  const updates = [];
  const tabs = [];
  let current = { id: 'task-1', name: 'Mine', dropRows: [], ...task };
  const root = await harness.mount({
    task: current,
    activeTab: tab ?? 'overview',
    resolutionMode: mode,
    ...(checkConfig && { checkConfig }),
    ...(gatheringCheck && { gatheringCheck }),
    onTabChange: (next) => {
      tabs.push(next);
      if (host) void harness.setProps({ activeTab: next });
    },
    onUpdateTask: (patch) => {
      updates.push(patch);
      current = { ...current, ...patch };
    },
  });
  const field = () => root.querySelector('[data-gathering-task-check-tier-field]');
  return {
    root,
    updates,
    tabs,
    field,
    state: () => field()?.dataset.gatheringTaskCheckTierField ?? null,
    hint: () =>
      root.querySelector('[data-gathering-task-check-tier-hint]')?.textContent.trim() ?? '',
    missing: () =>
      root.querySelector('[data-gathering-task-check-tier-missing]')?.textContent.trim() ?? '',
    ownDc: () => root.querySelector('[data-gathering-task-dc-override]'),
    card: (selector) =>
      root.querySelector(`[data-gathering-task-dc] ${selector}`)?.textContent.trim() ?? '',
    trigger: () => root.querySelector(TRIGGER),
    sync: () => harness.setProps({ task: current }),
  };
}

describe('the task’s difficulty tier select', () => {
  it('offers the check’s tiers after the default row and stores the pick by id', async () => {
    const view = await mountTask({}, { checkConfig: TIERED });
    assert.equal(view.state(), 'none');
    assert.deepEqual(selectOptionValues(view.root, TRIGGER).slice(1), [EASY.id, HARD.id]);
    closeSelectPanel(view.root, TRIGGER);
    const labels = selectOptionLabels(view.root, TRIGGER).slice(1);
    closeSelectPanel(view.root, TRIGGER);
    assert.deepEqual(
      labels.map((label) => label.split(' · ', 1)[0]),
      [EASY.name, HARD.name],
      'each tier reads `name · number`'
    );
    assert.ok(!view.ownDc(), 'the tier is read, so no own DC is drawn');
    chooseSelectOption(view.root, TRIGGER, HARD.id);
    assert.deepEqual(view.updates.at(-1), { checkTierId: HARD.id });
    await view.sync();
    assert.equal(view.state(), 'chosen');
    assert.equal(view.hint(), localized(`${GATHERING}.TaskCheckTierTracks`));
    const hintId = view.root.querySelector('[data-gathering-task-check-tier-hint]').id;
    const describedBy = view.trigger().getAttribute('aria-describedby').split(' ');
    assert.ok(describedBy.includes(hintId), 'the select is described by the hint beneath the row');
  });

  it('draws the task’s own DC in place of the select while it is read', async () => {
    const view = await mountTask({ checkTierId: HARD.id, dcOverride: 12 }, { checkConfig: TIERED });
    assert.ok(!view.trigger(), 'the select is hidden');
    assert.equal(view.ownDc().value, '12');
    assert.equal(
      view.card('[data-gathering-task-dc-override-hint]'),
      localized(`${GATHERING}.TaskDcOverrideFixed`)
    );
  });

  it('titles the card Task DC and names the field its own DC only beside the tiers', async () => {
    const card = (view) => [
      view.card('h3'),
      view.card('.fab-card-note'),
      view.card('.manager-task-dc-field > span'),
    ];
    const routed = await mountTask({ dcOverride: 12 }, { checkConfig: TIERED });
    assert.deepEqual(card(routed), [
      localized(`${GATHERING}.TaskDcOverrideTitle`),
      localized(`${GATHERING}.TaskDcRelativeHint`),
      localized(`${GATHERING}.TaskDcOverrideOwnLabel`),
    ]);
    harness.remount();
    const simple = (tiers) => ({
      mode: 'simple',
      gatheringCheck: { enabled: true, simple: { dc: 15, tiers }, routed: TIERED },
    });
    const tiered = await mountTask({ dcOverride: 12 }, simple([HARD]));
    assert.deepEqual(card(tiered), [
      localized(`${GATHERING}.TaskDcOverrideTitle`),
      localized(`${GATHERING}.TaskDcOverrideHintTiered`),
      localized(`${GATHERING}.TaskDcOverrideOwnLabel`),
    ]);
    harness.remount();
    const bare = await mountTask({}, simple([]));
    assert.deepEqual(card(bare), [
      localized(`${GATHERING}.TaskDcOverrideTitle`),
      localized(`${GATHERING}.TaskDcOverrideHint`),
      localized(`${GATHERING}.TaskDcOverride`),
    ]);
  });

  it('shows the player the tier’s DC while the task has none of its own', async () => {
    const sees = '[data-override-player-sees-line]';
    const view = await mountTask({ checkTierId: HARD.id }, { checkConfig: TIERED });
    assert.equal(view.card(sees), fixedOver('Mine', HARD.dc));
    harness.remount();
    const own = await mountTask({ checkTierId: HARD.id, dcOverride: 12 }, { checkConfig: TIERED });
    assert.equal(own.card(sees), fixedOver('Mine', 12));
  });

  it('clears the tier through the default row', async () => {
    const view = await mountTask({ checkTierId: HARD.id }, { checkConfig: TIERED });
    const [defaultRow] = selectOptionValues(view.root, TRIGGER);
    closeSelectPanel(view.root, TRIGGER);
    chooseSelectOption(view.root, TRIGGER, defaultRow);
    assert.deepEqual(view.updates.at(-1), { checkTierId: null });
  });

  it('keeps a deleted tier selected, marked invalid and described by its warning', async () => {
    const view = await mountTask({ checkTierId: 'tier-gone' }, { checkConfig: TIERED });
    assert.equal(view.state(), 'missing');
    assert.ok(selectOptionValues(view.root, TRIGGER).includes('tier-gone'));
    closeSelectPanel(view.root, TRIGGER);
    assert.equal(view.missing(), localized(`${GATHERING}.TaskCheckTierMissing`));
    assert.ok(!view.ownDc(), 'the tier is read, so no own DC is drawn');
    const callout = view.root.querySelector('[data-gathering-task-check-tier-missing]');
    assert.equal(view.trigger().getAttribute('aria-describedby'), callout.id);
    assert.equal(view.trigger().getAttribute('aria-invalid'), 'true');
  });

  it('still draws the select and its warning when the check holds no tiers at all', async () => {
    const view = await mountTask(
      { checkTierId: 'tier-gone' },
      { checkConfig: { dc: 15, tiers: [] } }
    );
    assert.equal(view.state(), 'missing');
    assert.equal(view.missing(), localized(`${GATHERING}.TaskCheckTierMissing`));
  });

  it('claims no system DC for a deleted tier while the task’s own DC is read', async () => {
    const view = await mountTask(
      { checkTierId: 'tier-gone', dcOverride: 12 },
      { checkConfig: TIERED }
    );
    assert.equal(view.missing(), localized(`${GATHERING}.TaskCheckTierMissingOwn`));
    assert.ok(!view.trigger(), 'the warning stays while the own DC hides the select');
  });

  it('draws no select for a check without tiers and a task without one', async () => {
    const bare = await mountTask({}, { checkConfig: { dc: 15, tiers: [] } });
    assert.ok(!bare.field(), 'a check without tiers offers none');
  });

  it('keeps the tier editable under one DC for every attempt, described by the card’s notice', async () => {
    const system = { checkConfig: { ...TIERED, dcScope: 'system' } };
    const gone = await mountTask({ checkTierId: 'tier-gone' }, system);
    assert.equal(gone.state(), 'ignored');
    assert.ok(!gone.missing(), 'a deleted tier the check does not read is no warning');
    harness.remount();
    const view = await mountTask({ checkTierId: EASY.id }, system);
    assert.equal(view.state(), 'ignored');
    assert.equal(view.hint(), '', 'the card’s notice, not the tracking hint, describes it');
    const notice = view.root.querySelector('[data-gathering-task-override-ignored-note]');
    const trigger = view.root.querySelector(TRIGGER);
    assert.equal(trigger.getAttribute('aria-describedby'), notice.id);
    chooseSelectOption(view.root, TRIGGER, HARD.id);
    assert.deepEqual(view.updates.at(-1), { checkTierId: HARD.id }, 'and it is still stored');
  });

  it('draws the card for a Simple task only while Simple’s check is on', async () => {
    const simple = { dc: 15, tiers: [HARD] };
    const on = await mountTask(
      {},
      { mode: 'simple', gatheringCheck: { enabled: true, simple, routed: TIERED } }
    );
    assert.deepEqual(selectOptionValues(on.root, TRIGGER).slice(1), [HARD.id]);
    closeSelectPanel(on.root, TRIGGER);
    await harness.remount();
    const off = await mountTask(
      {},
      { mode: 'simple', gatheringCheck: { enabled: false, simple, routed: TIERED } }
    );
    assert.ok(!off.root.querySelector('[data-gathering-task-dc]'), 'no roll, no difficulty');
  });
});

describe('the deleted tier’s Validation row', () => {
  it('warns under Overview and its View opens the Overview tab', async () => {
    const view = await mountTask(
      { checkTierId: 'tier-gone' },
      { checkConfig: TIERED, tab: 'validation', host: true }
    );
    const row = view.root.querySelector('[data-gathering-task-validation-check="checkTier"]');
    assert.ok(Boolean(row), 'the row is drawn');
    assert.ok(row.className.includes('is-warn'));
    assert.ok(row.textContent.includes(localized(`${VALIDATION}.CheckTierMissing`)));
    row.querySelector('[data-gathering-task-validation-view]').click();
    await harness.setProps({});
    assert.deepEqual(view.tabs, ['overview']);
    const panel = view.root.querySelector('[data-gathering-task-panel="overview"]');
    assert.ok(Boolean(panel), 'the Overview panel is drawn');
    const tab = view.root.querySelector('[data-gathering-task-tab="overview"]');
    assert.equal(tab.getAttribute('aria-selected'), 'true');
    assert.ok(document.activeElement === view.trigger(), 'the tier select takes focus');
  });

  it('lands its View on the Override switch while the task’s own DC hides the select', async () => {
    const view = await mountTask(
      { checkTierId: 'tier-gone', dcOverride: 12 },
      { checkConfig: TIERED, tab: 'validation', host: true }
    );
    const row = view.root.querySelector('[data-gathering-task-validation-check="checkTier"]');
    row.querySelector('[data-gathering-task-validation-view]').click();
    await harness.setProps({});
    const override = view.root
      .querySelector('[data-gathering-task-dc-source="override"]')
      .querySelector('input');
    assert.ok(document.activeElement === override, 'the checked Override segment takes focus');
  });
});
