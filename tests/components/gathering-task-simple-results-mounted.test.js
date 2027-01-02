/**
 * A Simple task's Results tab, mounted. While the system's gathering check is on, the tab draws
 * the reserved Success set, and the reserved Failure set while results on failure are on or the
 * task holds one; each
 * edit writes back every set the task holds, and an emptied Failure set is removed. With the check
 * off it lists the success set, and a held Failure set is a notice that removes it. A
 * Routed task's tiers match its success sets only, so a Failure set named like a tier never counts.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { chooseSetCardAction } from '../helpers/setCardActions.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-simple-results-');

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

const RESULTS = 'FABRICATE.Admin.Manager.Environment.Tasks.Results';
const COMPONENTS = Object.freeze([
  { id: 'cmp-bloom', name: 'Slow Bloom', img: 'icons/bloom.webp' },
  { id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' },
]);
const SUCCESS = {
  id: 'set-success',
  name: '',
  results: [{ id: 'r1', componentId: 'cmp-bloom', quantity: 2 }],
};
const FAILURE = {
  id: 'set-failure',
  name: '',
  role: 'failure',
  results: [{ id: 'r2', componentId: 'cmp-ash', quantity: 1 }],
};

/** Mount a Simple task's Results tab under a check `enabled` with failure result `policy`. */
async function mountSimple({
  enabled = true,
  policy = 'perRecord',
  resultGroups = [SUCCESS],
} = {}) {
  const patches = [];
  const root = await harness.mount({
    task: { id: 'task-bloom', name: 'Tend', dropRows: [], resultGroups },
    activeTab: 'results',
    resolutionMode: 'simple',
    gatheringCheck: { enabled, failureResultPolicy: policy },
    managedItemOptions: COMPONENTS,
    onUpdateTask: (patch) => {
      patches.push(patch);
    },
  });
  const panel = root.querySelector(':scope [role="tabpanel"]');
  const role = (name) => panel.querySelector(`[data-recipe-set-role="${name}"]`);
  return { root, panel, role, patches };
}

const settle = () => new Promise((done) => setTimeout(done, 0));

/** Roll a row's amount as `1d4`, an edit that writes its set back whole. */
async function rollRow(card) {
  const rolled = card.querySelector(':scope [data-recipe-option-amount-mode="rolled"] input');
  rolled.checked = true;
  rolled.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
  await settle();
  const field = card.querySelector('[data-recipe-option-formula]');
  field.value = '1d4';
  field.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
  await settle();
}

describe('a Simple task’s Results tab', () => {
  it('draws the Success and Failure sets while the check is on and results on failure are on', async () => {
    for (const policy of ['perRecord', 'always']) {
      const { panel, role, patches } = await mountSimple({
        policy,
        resultGroups: [SUCCESS, FAILURE],
      });
      assert.equal(patches.length, 0, `${policy}: mounting writes nothing`);
      const card = panel.querySelector('[data-gathering-task-results="simple"]');
      assert.equal(card?.dataset.gatheringSimpleAward, 'failure', policy);
      assert.ok(card.textContent.includes(localized(`${RESULTS}.SimpleTitle`)), policy);
      assert.ok(card.textContent.includes(localized(`${RESULTS}.SimpleHintFailure`)), policy);
      assert.ok(role('success')?.textContent.includes(localized(`${RESULTS}.SimpleSuccess`)));
      assert.ok(role('failure')?.textContent.includes(localized(`${RESULTS}.FailureSet`)));
      harness.remount();
    }
  });

  it('draws an empty Failure set for a task that has none yet, and adds none on a success edit', async () => {
    const { role, patches } = await mountSimple();
    assert.ok(role('failure'), 'the Failure slot');
    assert.equal(role('failure').querySelectorAll('[data-recipe-result-item]').length, 0);
    await rollRow(role('success'));
    // Opening Rolled stages a blank roll, then the typed one (#3886).
    assert.equal(patches.length, 2);
    for (const patch of patches) {
      assert.deepEqual(
        patch.resultGroups.map((group) => [group.id, group.role]),
        [['set-success', undefined]],
        'only the success set is written'
      );
    }
  });

  it('adds the Failure set, named as its slot, on the first pick into the empty slot', async () => {
    const { root, role, patches } = await mountSimple();
    role('failure').querySelector('[data-recipe-add]').click();
    await settle();
    const options = [...root.ownerDocument.querySelectorAll('[role="option"]')];
    options.find((option) => option.textContent.includes('Ash')).click();
    await settle();
    const [{ resultGroups }] = patches;
    assert.deepEqual(
      resultGroups.map((group) => [group.id, group.role, group.name]),
      [
        ['set-success', undefined, ''],
        [resultGroups[1].id, 'failure', localized(`${RESULTS}.FailureSet`)],
      ]
    );
    assert.ok(resultGroups[1].id, 'the new set has an id');
    assert.deepEqual(
      resultGroups[1].results.map((result) => result.componentId),
      ['cmp-ash']
    );
  });

  it('writes a Failure set edit beside the success set, keeping its id and role', async () => {
    const { role, patches } = await mountSimple({ resultGroups: [SUCCESS, FAILURE] });
    await rollRow(role('failure'));
    const [{ resultGroups }] = patches;
    assert.deepEqual(
      resultGroups.map((group) => [group.id, group.role]),
      [
        ['set-success', undefined],
        ['set-failure', 'failure'],
      ]
    );
    assert.equal(resultGroups[1].results[0].componentId, 'cmp-ash');
  });

  it('keeps every other set, in order, when one set is edited', async () => {
    const set = (id, extra = {}) => ({ ...SUCCESS, id, ...extra });
    const failureOf = (id) => ({ ...FAILURE, id });
    for (const [label, resultGroups, slot] of [
      ['several success sets', [set('s1'), set('s2'), failureOf('f1')], 'failure'],
      ['two failure sets', [failureOf('f1'), set('s1'), failureOf('f2')], 'success'],
      [
        'two failure sets, Failure edited',
        [set('s1'), failureOf('f1'), failureOf('f2')],
        'failure',
      ],
    ]) {
      const { role, patches } = await mountSimple({ resultGroups });
      await rollRow(role(slot));
      assert.deepEqual(
        patches.at(-1).resultGroups.map((group) => [group.id, group.role]),
        resultGroups.map((group) => [group.id, group.role]),
        label
      );
      harness.remount();
    }
  });

  it('keeps a Failure set between several success sets in its place on a list edit', async () => {
    const resultGroups = [SUCCESS, FAILURE, { ...SUCCESS, id: 'set-second' }];
    const { panel, role, patches } = await mountSimple({ resultGroups });
    const list = [...panel.querySelectorAll('[data-recipe-option-amount-mode="rolled"]')]
      .map((mode) => mode.closest('[data-recipe-result-item]'))
      .find((row) => !role('failure').contains(row));
    await rollRow(list);
    assert.deepEqual(
      patches.at(-1).resultGroups.map((group) => group.id),
      ['set-success', 'set-failure', 'set-second']
    );
  });

  it('offers no Add result set over several success sets, and still removes one', async () => {
    const resultGroups = [SUCCESS, { ...SUCCESS, id: 'set-second' }, FAILURE];
    const { panel, patches } = await mountSimple({ resultGroups });
    assert.ok(!panel.querySelector('[data-recipe-add="result-set"]'), 'no Add result set');
    const second = panel.querySelector('[data-recipe-result-set-id="set-second"]');
    await chooseSetCardAction(second, '[data-menu-item="remove-result-set"]');
    assert.deepEqual(
      patches.at(-1).resultGroups.map((group) => group.id),
      ['set-success', 'set-failure']
    );
  });

  it('says several success sets block every attempt, check on or off', async () => {
    const several = [SUCCESS, { ...SUCCESS, id: 'set-second' }, FAILURE];
    const hint = localized(`${RESULTS}.SimpleHintSeveral`);
    for (const [enabled, results] of [
      [true, 'simple'],
      [false, 'straight'],
    ]) {
      const { panel } = await mountSimple({ enabled, resultGroups: several });
      const card = panel.querySelector(`[data-gathering-task-results="${results}"]`);
      assert.ok(card.textContent.includes(hint), results);
      assert.ok(!card.querySelector('[data-recipe-add="result-set"]'), `${results}, no add`);
      harness.remount();
      const one = await mountSimple({ enabled, resultGroups: [SUCCESS, FAILURE] });
      assert.ok(!one.panel.textContent.includes(hint), `${results}, one set`);
      assert.ok(!one.panel.querySelector('[data-recipe-add="result-set"]'), `${results}, no add`);
      harness.remount();
    }
  });

  it('adds a Success set before a task’s only set, its Failure set, and keeps that set', async () => {
    const { root, role, patches } = await mountSimple({ resultGroups: [FAILURE] });
    role('success').querySelector('[data-recipe-add]').click();
    await settle();
    const options = [...root.ownerDocument.querySelectorAll('[role="option"]')];
    options.find((option) => option.textContent.includes('Slow Bloom')).click();
    await settle();
    const [{ resultGroups }] = patches;
    assert.deepEqual(
      resultGroups.map((group) => [group.role, group.name]),
      [
        [undefined, localized(`${RESULTS}.SimpleSuccess`)],
        ['failure', ''],
      ]
    );
    assert.ok(resultGroups[0].id, 'the new set has an id');
    assert.deepEqual(resultGroups[1], FAILURE, 'the Failure set is untouched');
  });

  it('draws a Failure set the task holds while results on failure are off, and keeps it on an edit', async () => {
    const { panel, role, patches } = await mountSimple({
      policy: 'never',
      resultGroups: [SUCCESS, FAILURE],
    });
    const card = panel.querySelector('[data-gathering-task-results="simple"]');
    assert.equal(card?.dataset.gatheringSimpleAward, 'noFailure');
    assert.ok(card.textContent.includes(localized(`${RESULTS}.SimpleHintFailureKept`)));
    assert.ok(role('failure'), 'the held Failure set is drawn, as d100 draws it');
    assert.ok(
      role('failure').querySelector(':scope [data-recipe-failure-set-note="policy"]') !== null,
      'its card says a failed check awards nothing while those results are off'
    );
    await rollRow(role('success'));
    assert.deepEqual(
      patches[0].resultGroups.map((group) => group.id),
      ['set-success', 'set-failure'],
      'the stored Failure set is kept'
    );
  });

  it('draws no Failure slot while results on failure are off and the task holds none', async () => {
    const { panel, role } = await mountSimple({ policy: 'never' });
    const card = panel.querySelector('[data-gathering-task-results="simple"]');
    assert.ok(card.textContent.includes(localized(`${RESULTS}.SimpleHintNoFailure`)));
    assert.ok(!role('failure'), 'no Failure slot');
  });

  it('draws no Failure slot for a stored Failure set with no results while those are off', async () => {
    const { panel, role } = await mountSimple({
      policy: 'never',
      resultGroups: [SUCCESS, { ...FAILURE, results: [] }],
    });
    const card = panel.querySelector('[data-gathering-task-results="simple"]');
    assert.ok(card.textContent.includes(localized(`${RESULTS}.SimpleHintNoFailure`)));
    assert.ok(!role('failure'), 'no slot whose last row could not be removed');
  });

  it('lists the success set alone while the check is off, a held Failure set a notice', async () => {
    const { panel, role, patches } = await mountSimple({
      enabled: false,
      resultGroups: [SUCCESS, FAILURE],
    });
    const card = panel.querySelector('[data-gathering-task-results="straight"]');
    assert.ok(card && !panel.querySelector('[data-gathering-task-results="simple"]'));
    assert.ok(!role('success') && !role('failure'), 'no reserved slot');
    assert.deepEqual(
      [...card.querySelectorAll('[data-recipe-result-set-id]')].map(
        (set) => set.dataset.recipeResultSetId
      ),
      ['set-success'],
      'the Failure set is never drawn as a set the task awards'
    );
    const notice = card.querySelector(':scope [data-gathering-held-failure="checkOff"]');
    assert.ok(notice.textContent.includes(localized(`${RESULTS}.HeldFailureCheckOffOne`)));
    await rollRow(card.querySelector('[data-recipe-result-set-id="set-success"]'));
    assert.deepEqual(
      patches[0].resultGroups.map((group) => group.id),
      ['set-success', 'set-failure'],
      'an edit keeps the Failure set'
    );
    notice.querySelector(':scope [data-notice-action]').click();
    assert.deepEqual(
      patches.at(-1).resultGroups.map((group) => group.id),
      ['set-success'],
      'Remove Failure set removes it'
    );
  });

  it('draws no held-set notice while the check is off and the task holds none', async () => {
    const { panel } = await mountSimple({ enabled: false });
    assert.ok(!panel.querySelector('[data-gathering-held-failure]'));
  });

  it('removes the Failure set with its last row, under either policy', async () => {
    for (const [policy, stays] of [
      ['perRecord', true],
      ['never', false],
    ]) {
      const { root, panel, role, patches } = await mountSimple({
        policy,
        resultGroups: [SUCCESS, FAILURE],
      });
      const remove = role('failure').querySelector('[data-recipe-remove="result-item"]');
      remove.focus();
      remove.click();
      const { resultGroups } = patches.at(-1);
      assert.deepEqual(
        resultGroups.map((group) => group.id),
        ['set-success'],
        `${policy}: the emptied Failure set is removed`
      );
      await harness.setProps({
        task: { id: 'task-bloom', name: 'Tend', dropRows: [], resultGroups },
      });
      await settle();
      assert.equal(Boolean(role('failure')), stays, `${policy}: the slot stays only while on`);
      const focused = root.ownerDocument.activeElement;
      assert.ok(root.contains(focused), `${policy}: focus stays in the editor`);
      assert.equal(focused === panel, !stays, `${policy}: on the panel only when the slot goes`);
      harness.remount();
    }
  });
});

describe('a Routed task’s tier list', () => {
  it('matches a tier against the success sets only', async () => {
    const named = (id, extra = {}) => ({
      id,
      name: 'Abundant',
      checkOutcomeIds: ['tier-a'],
      results: [],
      ...extra,
    });
    const root = await harness.mount({
      task: {
        id: 'task-routed',
        name: 'Forage',
        dropRows: [],
        resultGroups: [named('set-a'), named('set-f', { role: 'failure' })],
      },
      activeTab: 'results',
      resolutionMode: 'routed',
      routedOutcomeTiers: [{ id: 'tier-a', name: 'Abundant', success: true }],
      managedItemOptions: COMPONENTS,
    });
    const tier = root.querySelector(
      ':scope [data-gathering-routed-tier-list] [data-routing-overview-row="tier-a"]'
    );
    assert.ok(tier, 'the tier is listed');
    assert.ok(
      tier.dataset.routingOverviewBlocked === undefined,
      'the Failure set listing the tier does not share it'
    );
  });
});
