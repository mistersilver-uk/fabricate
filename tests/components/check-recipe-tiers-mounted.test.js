import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const CHECKS = 'FABRICATE.Admin.Manager.Checks';
let restoreI18n;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-recipe-tiers-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/components/stepperLabels.js',
    // The tier's adjustment labels.
    'src/systems/normalize/checkEvaluation.js',
    'src/ui/svelte/apps/manager/checks/checkAdjustmentLabel.js',
    'src/utils/checkAdjustmentFormat.js',
    'src/utils/scalars.js',
    'src/utils/randomId.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/Button.svelte',
    // The tier row is the shared ordered list's row and the list renders the
    // icon button and the row disclosure behind it.
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/RowDisclosure.svelte',
    'src/ui/svelte/components/SortableList.svelte',
    'src/ui/svelte/apps/manager/checks/CheckRecipeTiers.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/CheckRecipeTiers.svelte',
});

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const TIERS = [
  { id: 't-easy', name: 'Apprentice work', dc: 8 },
  { id: 't-mid', name: 'Journeyman work', dc: 12 },
  { id: 't-hard', name: 'Masterwork', dc: 18 },
];

function names(emitted) {
  return emitted.at(-1).map((tier) => tier.id);
}

/**
 * The grip's hook belongs to the shared list, not to this surface's `[data-tier-grip]`. The
 * five this surface owns — `data-tier-row`, `data-tier-name`, `data-tier-dc`,
 * `data-remove-tier`, `data-add-tier` — are its own.
 */
function gripFor(target, tierId) {
  return target.querySelector(`[data-sortable-grip="${tierId}"]`);
}

/** A keydown on the grip, as a real one arrives: bubbling, cancellable, and carrying the key. */
function pressGrip(target, tierId, key) {
  const grip = gripFor(target, tierId);
  assert.ok(grip, `a grip exists for ${tierId}`);
  grip.dispatchEvent(
    new globalThis.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  );
  return grip;
}

describe('the recipe difficulty tier list', () => {
  it('gives every row a grip, and the grip is a real focusable control', async () => {
    const target = await harness.mount({ tiers: TIERS });
    const grips = [...target.querySelectorAll('[data-sortable-grip]')];
    assert.equal(grips.length, 3, 'every row carries a handle');
    for (const grip of grips) {
      assert.equal(grip.tagName, 'BUTTON', 'the handle is a real button, not a bare glyph');
      assert.ok(grip.querySelector('.fa-grip-vertical'), 'it draws the prototype grip glyph');
    }
    assert.equal(
      grips[0].getAttribute('aria-label'),
      rendered('FABRICATE.Common.SortableList.Reorder', { name: TIERS[0].name }),
      'the handle names the row it moves'
    );
  });

  it('MOVES a row with the arrow keys, which is the only keyboard path there is', async () => {
    const emitted = [];
    const target = await harness.mount({ tiers: TIERS, onChange: (next) => emitted.push(next) });

    pressGrip(target, 't-hard', 'ArrowUp');
    assert.deepEqual(names(emitted), ['t-easy', 't-hard', 't-mid'], 'ArrowUp moves the row up');

    await harness.setProps({ tiers: emitted.at(-1) });
    pressGrip(target, 't-easy', 'ArrowDown');
    assert.deepEqual(names(emitted), ['t-hard', 't-easy', 't-mid'], 'ArrowDown moves it down');
  });

  it('emits nothing at the ends of the list rather than a no-op reorder', async () => {
    const emitted = [];
    const target = await harness.mount({ tiers: TIERS, onChange: (next) => emitted.push(next) });
    pressGrip(target, 't-easy', 'ArrowUp');
    pressGrip(target, 't-hard', 'ArrowDown');
    assert.equal(emitted.length, 0, 'a move that changes nothing writes nothing');
  });

  it('ignores a key that is not a move', async () => {
    const emitted = [];
    const target = await harness.mount({ tiers: TIERS, onChange: (next) => emitted.push(next) });
    pressGrip(target, 't-mid', 'Enter');
    pressGrip(target, 't-mid', 'a');
    assert.equal(emitted.length, 0);
  });

  it('reorders on a real drop, and the dragged row says it is travelling', async () => {
    const emitted = [];
    const target = await harness.mount({ tiers: TIERS, onChange: (next) => emitted.push(next) });
    const rows = [...target.querySelectorAll('[data-tier-row]')];

    rows[2]
      .querySelector('[data-sortable-grip]')
      .dispatchEvent(new globalThis.Event('dragstart', { bubbles: true }));
    flushSync();
    assert.ok(
      target.querySelector('[data-tier-row="t-hard"]').classList.contains('is-dragging'),
      'the row being dragged paints itself as travelling'
    );
    rows[0].dispatchEvent(new globalThis.Event('drop', { bubbles: true, cancelable: true }));
    assert.deepEqual(
      names(emitted),
      ['t-hard', 't-easy', 't-mid'],
      'the row lands where it was dropped'
    );
  });

  it('draws the chevron rocker as well as the grip, disabled at the ends', async () => {
    // This row draws the rocker, so its controls are
    // asserted here rather than assumed from the primitive's own suite.
    const emitted = [];
    const target = await harness.mount({ tiers: TIERS, onChange: (next) => emitted.push(next) });

    const rows = [...target.querySelectorAll('[data-tier-row]')];
    assert.equal(rows.length, 3, 'three rows, so the ends and the middle are all represented');

    const up = rows.map((row) => row.querySelector('[data-sortable-move="up"]'));
    const down = rows.map((row) => row.querySelector('[data-sortable-move="down"]'));
    assert.ok(
      up.every(Boolean) && down.every(Boolean),
      'every row draws both chevrons, in every position'
    );
    assert.ok(up[0].disabled, 'the first row cannot move up');
    assert.ok(down[2].disabled, 'the last row cannot move down');
    assert.ok(
      !up[2].disabled && !down[0].disabled,
      'the chevron that CAN move is live, so the pair reads as a range rather than as chrome'
    );
    assert.ok(
      up.every((button) => button.getAttribute('data-keyboard-focus') === 'true'),
      'or Foundry keeps its arrow bindings and the canvas pans behind the studio'
    );

    down[0].click();
    assert.deepEqual(
      names(emitted),
      ['t-mid', 't-easy', 't-hard'],
      'the rocker moves the row it belongs to'
    );
  });

  it('announces a keyboard move through the list, which this row had no region for', async () => {
    const target = await harness.mount({ tiers: TIERS, onChange: () => {} });
    pressGrip(target, 't-hard', 'ArrowUp');
    flushSync();
    const region = target.querySelector('[data-sortable-list-status]');
    assert.ok(Boolean(region), 'the list renders a polite live region');
    assert.equal(region.getAttribute('aria-live'), 'polite');
    assert.equal(
      region.textContent.trim(),
      rendered('FABRICATE.Admin.Manager.ListErgonomics.ReorderedAnnouncement', {
        name: TIERS[2].name,
        position: '2',
        total: '3',
      }),
      'it names the row that moved, read BEFORE the array was round-tripped'
    );
  });

  // The adder is the list's own footer and reachable at zero: satisfying only the
  // first ships an empty state that says "add one" with nothing to press.
  it('renders the adder as the list footer, and after the empty message at zero', async () => {
    const populated = await harness.mount({ tiers: TIERS });
    assert.equal(
      populated.querySelectorAll('[data-add-tier]').length,
      1,
      'the adder is defined ONCE: two definitions render two controls in the populated state'
    );
    assert.ok(
      Boolean(populated.querySelector('[data-add-tier]').closest('.fabricate-sortable-list')),
      'with tiers, the adder is the list`s last child rather than a sibling of the list'
    );

    harness.remount();
    const emitted = [];
    const empty = await harness.mount({
      tiers: [],
      defaultDc: 9,
      onChange: (next) => emitted.push(next),
    });
    assert.ok(Boolean(empty.querySelector('[data-tiers-empty]')), 'the empty message renders');
    const emptyAdd = empty.querySelector('[data-add-tier]');
    assert.ok(Boolean(emptyAdd), 'and the adder is still reachable with no tiers at all');
    assert.ok(
      !emptyAdd.closest('.fabricate-sortable-list'),
      'following the message it now sits under, because there is no list to be a footer of'
    );
    emptyAdd.click();
    assert.equal(emitted.at(-1).length, 1, 'and pressing it adds the first tier');
    assert.equal(emitted.at(-1)[0].dc, 9, 'seeded from the base DC');
  });

  it("states the prototype's title and the sentence for the screen it is on", async () => {
    const banded = await harness.mount({ tiers: TIERS, anchorsBands: true });
    assert.equal(
      banded.querySelector('.manager-checks-card-title').textContent.trim(),
      localized('FABRICATE.Admin.Manager.Checks.Crafting.TiersTitle')
    );
    assert.equal(
      banded.querySelector('.manager-checks-card-description').textContent.trim(),
      localized('FABRICATE.Admin.Manager.Checks.Crafting.TiersLeadBands')
    );

    harness.remount();
    const plain = await harness.mount({ tiers: TIERS });
    assert.equal(
      plain.querySelector('.manager-checks-card-description').textContent.trim(),
      localized('FABRICATE.Admin.Manager.Checks.Crafting.TiersLead'),
      'a simple check has no outcome bands, so it must not claim its tiers anchor any'
    );
  });

  it('extends the list with the dashed control the prototype puts under it', async () => {
    const emitted = [];
    const target = await harness.mount({
      tiers: TIERS,
      defaultDc: 14,
      onChange: (next) => emitted.push(next),
    });
    const add = target.querySelector('[data-add-tier]');
    assert.ok(add.classList.contains('is-dashed'), 'it is the dashed add role');
    assert.equal(
      add.textContent.trim(),
      localized('FABRICATE.Admin.Manager.Checks.Crafting.AddTier')
    );
    add.click();
    assert.equal(emitted.at(-1).length, 4);
    assert.equal(emitted.at(-1).at(-1).dc, 14, 'a new tier is seeded from the base DC');
  });
});

describe("a counting check's tiers name the successes they need", () => {
  const COUNTING = Object.freeze({ product: 'count', pool: { required: 3 } });
  const COUNT_TIERS = [
    { id: 't-plain', name: 'Plain work', dc: 12 },
    { id: 't-fine', name: 'Fine work', dc: 16, successes: 2 },
  ];
  const stepperOf = (input) =>
    input.closest('.fab-stepper').querySelectorAll('.fab-stepper-adjunct');

  it('never reads a tier DC as its successes, and names a tier that sets none', async () => {
    const target = await harness.mount({ tiers: COUNT_TIERS, evaluation: COUNTING });
    const inputs = [...target.querySelectorAll('[data-tier-successes]')];
    assert.deepEqual(
      inputs.map((input) => input.value),
      ['', '2'],
      'a tier with no successes reads blank, never its DC of 12'
    );
    assert.ok(!target.querySelector('[data-tier-dc]'), 'the DC column is not the count column');
    assert.equal(inputs[0].getAttribute('placeholder'), '—');
    const missing = target.querySelectorAll('[data-tier-successes-missing]');
    assert.equal(missing.length, 1, 'only the tier without successes is flagged');
    assert.equal(missing[0].textContent.trim(), localized(`${CHECKS}.Count.Tiers.Missing`));
    assert.equal(inputs[0].getAttribute('aria-describedby'), missing[0].id);
    assert.ok(target.querySelector('[data-tier-row="t-plain"]').classList.contains('is-invalid'));
    assert.ok(!target.querySelector('[data-tier-row="t-fine"]').classList.contains('is-invalid'));
    assert.equal(inputs[0].getAttribute('aria-label'), localized(`${CHECKS}.Count.Tiers.Unit`));
    assert.equal(inputs[0].getAttribute('data-validation-target'), 'checks-count-tier-successes');
    assert.ok(
      !inputs[1].hasAttribute('data-validation-target'),
      'Validation focuses the first unset tier'
    );
    assert.equal(
      target.querySelector('.manager-checks-card-description').textContent.trim(),
      localized(`${CHECKS}.Count.Tiers.Lead`)
    );
  });

  it('stepping writes the tier successes and keeps its DC for a switch back', async () => {
    const emitted = [];
    const target = await harness.mount({
      tiers: COUNT_TIERS,
      evaluation: COUNTING,
      onChange: (next) => emitted.push(next),
    });
    stepperOf(target.querySelector('[data-tier-successes]'))[1].click();
    assert.deepEqual(emitted.at(-1), [{ ...COUNT_TIERS[0], successes: 1 }, COUNT_TIERS[1]]);
    const second = target.querySelectorAll('[data-tier-successes]')[1];
    second.value = '';
    second.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    assert.deepEqual(emitted.at(-1)[1], { ...COUNT_TIERS[1], successes: null }, 'clearing unsets');
  });

  it("seeds a new counting tier from the check's successes needed, and a summing one with none", async () => {
    const emitted = [];
    const counting = await harness.mount({
      tiers: [],
      defaultDc: 9,
      evaluation: COUNTING,
      onChange: (next) => emitted.push(next),
    });
    counting.querySelector('[data-add-tier]').click();
    assert.equal(emitted.at(-1)[0].successes, 3);
    assert.equal(emitted.at(-1)[0].dc, 9, 'beside the DC seed');
    harness.remount();
    const summing = await harness.mount({
      tiers: [],
      defaultDc: 9,
      evaluation: { ...COUNTING, product: 'sum' },
      onChange: (next) => emitted.push(next),
    });
    summing.querySelector('[data-add-tier]').click();
    assert.ok(!Object.hasOwn(emitted.at(-1)[0], 'successes'), 'a later switch to count still asks');
  });

  it('an empty counting list invites tiers that set successes, never a DC override', async () => {
    const counting = await harness.mount({ tiers: [], evaluation: COUNTING });
    assert.equal(
      counting.querySelector('[data-tiers-empty]').textContent.trim(),
      localized(`${CHECKS}.Crafting.NoTiersCount`)
    );
    harness.remount();
    const summing = await harness.mount({ tiers: [], evaluation: { ...COUNTING, product: 'sum' } });
    assert.equal(
      summing.querySelector('[data-tiers-empty]').textContent.trim(),
      localized(`${CHECKS}.Crafting.NoTiers`)
    );
  });

  it('a summing check keeps the DC column and no successes', async () => {
    const target = await harness.mount({
      tiers: COUNT_TIERS,
      evaluation: { ...COUNTING, product: 'sum' },
    });
    assert.deepEqual(
      [...target.querySelectorAll('[data-tier-dc]')].map((input) => input.value),
      ['12', '16']
    );
    assert.ok(!target.querySelector('[data-tier-successes]'));
  });
});

describe('an iterative check’s own tier copy', () => {
  const COPY = {
    title: 'Action difficulty tiers',
    lead: 'An action picks one of these.',
    emptyText: 'No difficulty tiers yet.',
  };

  it('draws the caller’s title, lead and usage, the usage before the unit and titled whole', async () => {
    const target = await harness.mount({
      tiers: TIERS,
      ...COPY,
      usage: (tier) => `Used by ${tier.name}`,
    });
    const used = `Used by ${TIERS[1].name}`;
    assert.equal(target.querySelector('h3').textContent.trim(), COPY.title);
    assert.equal(target.querySelector('[role="list"], ul')?.getAttribute('aria-label'), COPY.title);
    assert.equal(
      target.querySelector('.manager-checks-card-description').textContent.trim(),
      COPY.lead
    );
    const row = target.querySelector('[data-tier-row="t-mid"]');
    const usage = row.querySelector('[data-tier-usage]');
    assert.equal(usage.textContent.trim(), used);
    assert.equal(usage.getAttribute('title'), used);
    assert.ok(
      usage.compareDocumentPosition(row.querySelector('.manager-checks-tier-unit')) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      'the usage sits before the unit, as the prototype draws it'
    );
  });

  it('draws the caller’s empty text, and no usage or copy of its own without them', async () => {
    const empty = await harness.mount({ tiers: [], ...COPY });
    assert.equal(empty.querySelector('[data-tiers-empty]').textContent.trim(), COPY.emptyText);
    harness.remount();
    const plain = await harness.mount({ tiers: TIERS });
    assert.equal(
      plain.querySelector('h3').textContent.trim(),
      localized(`${CHECKS}.Crafting.TiersTitle`)
    );
    assert.ok(!plain.querySelector('[data-tier-usage]'), 'a routed check draws no usage');
  });
});
