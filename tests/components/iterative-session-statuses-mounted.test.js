/**
 * The Sessions screen's Statuses card, mounted over the real route model and library section: its
 * adjustments drawn inside each status, the name rule, the usage line and the warned delete.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { localized, rendered } from '../helpers/localizedCopy.js';

import {
  BARE,
  ITERATIVE,
  LIBRARY,
  STATUS,
  bodyOf,
  effect,
  sessionRulesSuite,
} from './iterative-session-rules-harness.js';

const suite = sessionRulesSuite();
const { $, $$, press, change, lastLibrary, persisted, rowIds } = suite;
let ctx = null;
async function open(options = {}) {
  ctx = await suite.open(options);
  return ctx;
}

describe('the Sessions screen: Statuses', () => {
  const adjustment = (id, name, rules = []) => ({
    id,
    name,
    op: 'add',
    target: 'cost',
    counterId: null,
    from: { kind: 'all' },
    amount: '1',
    when: { combine: 'all', rules },
  });
  const whileActive = (statusId) => [{ source: 'status', op: 'in', statusIds: [statusId] }];
  const withAdjustments = () => ({
    ...LIBRARY,
    actionAdjustments: [
      adjustment('warm', 'Warm', whileActive('roaring')),
      adjustment('plain', 'Plain'),
    ],
  });

  it('draws a status’s adjustments inside it, and no Adjustments card', async () => {
    await open({ library: withAdjustments() });
    assert.deepEqual(
      $$(`${STATUS('roaring')} [data-iterative-adjustment]`).map((row) =>
        row.getAttribute('data-iterative-adjustment')
      ),
      ['warm']
    );
    assert.equal(
      $(`${STATUS('roaring')} [data-iterative-adjustment="warm"]`).getAttribute('aria-label'),
      rendered('FABRICATE.Admin.Manager.Iterative.Statuses.AdjustmentGroup', {
        status: 'Roaring',
        n: 1,
      }),
      'each adjustment box names its status and its place'
    );
    assert.ok(!$(`${STATUS('veneration')} [data-iterative-adjustment]`));
    assert.ok(
      Boolean($(`${STATUS('veneration')} [data-iterative-status-adjustments-empty]`)),
      'a status with none says so'
    );
    assert.ok(!$('[data-iterative-adjustments-card]'), 'there is no card for the rest');
    assert.ok(!$('[data-iterative-adjustment="plain"]'), 'one tied to no status is drawn nowhere');
    assert.ok(
      !$(`${STATUS('roaring')} .fab-expr-input-token`),
      'the amount offers no quick-add buttons'
    );
  });

  it('puts the name at the top, and the description beside the max stacks', async () => {
    await open();
    const row = $(STATUS('roaring'));
    const name = row.querySelector('[data-iterative-status-name]');
    const description = row.querySelector('[data-iterative-status-description]');
    const stacks = row.querySelector('[data-iterative-status-stacks]');
    assert.ok(
      name.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING,
      'the name comes before the description'
    );
    assert.equal(
      description.closest('.manager-iterative-status-fields'),
      stacks.closest('.manager-iterative-status-fields'),
      'the description and max stacks share a line'
    );
    assert.ok(!name.closest('[data-iterative-status-body]'), 'the name is not in the body');
  });

  it('adds an adjustment that applies while this status is active, and removes it', async () => {
    await open({ library: withAdjustments() });
    await press(`[data-iterative-add-adjustment-to="veneration"]`);
    const added = persisted().actionAdjustments.at(-1);
    assert.deepEqual(added.when.rules, whileActive('veneration'));
    assert.ok(Boolean($(`${STATUS('veneration')} [data-iterative-adjustment="${added.id}"]`)));
    await press(`${STATUS('veneration')} [data-iterative-adjustment-remove="${added.id}"]`);
    assert.ok(persisted().actionAdjustments.every((entry) => entry.id !== added.id));
    assert.ok(!$(`${STATUS('veneration')} [data-iterative-adjustment]`));
  });

  it('draws an inside adjustment with no name, a bin on the Effect line and no status rule', async () => {
    await open({
      library: {
        ...LIBRARY,
        actionAdjustments: [
          adjustment('warm', 'Warm', [
            ...whileActive('roaring'),
            { source: 'counter', counterId: 'heat', op: 'gte', value: 3 },
          ]),
        ],
      },
    });
    const row = `${STATUS('roaring')} [data-iterative-adjustment="warm"]`;
    assert.ok(!$(`${row} [data-iterative-adjustment-name]`), 'it has no name field');
    const bin = $(`${row} [data-iterative-adjustment-effect] [data-iterative-adjustment-remove]`);
    assert.ok(Boolean(bin), 'the bin sits on the Effect line');
    assert.ok(bin.querySelector('.fa-trash'), 'it is a bin');
    assert.equal($$(`${row} [data-counter-rule]`).length, 1, 'the status rule is not listed');
    assert.ok(!$(`${row} [data-counter-rule-statuses]`), 'no status is chosen in a rule');
    await press(`${row} [data-counter-rules-add] [data-rule-row-preset]`);
    const kept = persisted().actionAdjustments[0].when.rules;
    assert.deepEqual(kept[0], whileActive('roaring')[0]);
    assert.equal(kept.length, 3, 'the tie is kept and the new rule added');
  });

  it('draws every status open, with no disclosure, no summary row and no stacks chip', async () => {
    await open();
    assert.equal($$('[data-iterative-status] [data-sortable-disclosure]').length, 0);
    assert.equal($$('[data-iterative-status] .fabricate-sortable-list-body[hidden]').length, 0);
    assert.ok(Boolean($(`${STATUS('veneration')} [data-iterative-status-stacks]`)), 'body shows');
    assert.ok(!$('[data-iterative-status-stacks-chip]'));
  });

  it('puts the name, description and max stacks under their own labels', async () => {
    await open();
    const captions = $$(`${STATUS('roaring')} .fabricate-field > span:first-child`).map((span) =>
      span.textContent.trim()
    );
    assert.deepEqual(captions, [
      localized(`${ITERATIVE}.Statuses.NameField`),
      localized(`${ITERATIVE}.StatusDescription`),
      localized(`${ITERATIVE}.StatusStacks`),
    ]);
  });

  it('lists the statuses in library order with their usage', async () => {
    await open();
    assert.deepEqual(rowIds('data-iterative-status'), ['roaring', 'veneration']);
    assert.equal(
      $(`${STATUS('roaring')} [data-iterative-status-usage]`).textContent.trim(),
      rendered(`${ITERATIVE}.StatusUsage`, { count: 2 })
    );
    assert.equal(
      $(`${STATUS('veneration')} [data-iterative-status-usage]`).textContent.trim(),
      localized(`${ITERATIVE}.StatusUsageNone`)
    );
  });

  it('words a status one action applies in the singular', async () => {
    await open({ library: { ...LIBRARY, actions: [LIBRARY.actions[0]] } });
    assert.equal(
      $(`${STATUS('roaring')} [data-iterative-status-usage]`).textContent.trim(),
      localized(`${ITERATIVE}.StatusUsageOne`)
    );
  });

  it('adds a status and focuses its name', async () => {
    await open();
    await press('[data-iterative-add-status]');
    assert.deepEqual(lastLibrary().statuses.at(-1), {
      id: 'newStatus',
      label: 'New status',
      maxStacks: 1,
    });
    assert.ok(Boolean($(`${STATUS('newStatus')} [data-iterative-status-stacks]`)), 'row is open');
    assert.ok(
      document.activeElement === $('[data-iterative-status-name="newStatus"]'),
      'focus lands there'
    );
  });

  it('renames a status, and refuses a duplicate or empty name without calling commit', async () => {
    await open();
    await change('[data-iterative-status-name="veneration"]', 'Blessing');
    assert.equal(ctx.calls.updates.length, 1);
    assert.equal(ctx.calls.updates[0][0], 'ironworks', 'commit forwards the system id');
    assert.deepEqual(lastLibrary().statuses, [
      { id: 'roaring', label: 'Roaring', maxStacks: 1 },
      { id: 'veneration', label: 'Blessing', description: 'Blessed.', maxStacks: 2 },
    ]);
    await change('[data-iterative-status-name="veneration"]', ' roaring ');
    assert.equal(ctx.calls.updates.length, 1, 'a duplicate writes nothing');
    assert.ok(Boolean($(`${STATUS('veneration')} [data-iterative-name-error="duplicate"]`)));
    assert.equal(
      $('[data-iterative-status-name="veneration"]').value,
      ' roaring ',
      'the text stays'
    );
    await change('[data-iterative-status-name="veneration"]', ' '.repeat(3));
    assert.equal(ctx.calls.updates.length, 1, 'an empty name writes nothing');
    assert.ok(Boolean($(`${STATUS('veneration')} [data-iterative-name-error="empty"]`)));
    assert.equal(persisted().statuses[1].label, 'Blessing');
  });

  it('sets the description and the max stacks', async () => {
    await open();
    await change('[data-iterative-status-description="roaring"]', 'The forge is lit.');
    assert.equal(persisted().statuses[0].description, 'The forge is lit.');
    await press(`${STATUS('roaring')} [data-stepper-increment]`);
    assert.equal(persisted().statuses[0].maxStacks, 2);
    assert.equal(
      $(`${STATUS('roaring')} [data-iterative-status-usage]`).textContent.trim(),
      rendered(`${ITERATIVE}.StatusUsage`, { count: 2 }),
      'the usage line stays'
    );
  });

  it('marks a persisted duplicate on both rows, each already open', async () => {
    await open({
      library: {
        ...LIBRARY,
        statuses: [...LIBRARY.statuses, { id: 'roaringAgain', label: 'Roaring', maxStacks: 1 }],
      },
    });
    assert.equal($$('[data-iterative-status] [data-iterative-name-error="duplicate"]').length, 2);
    assert.equal($$('[data-iterative-status] [data-sortable-disclosure]').length, 0);
    assert.equal($$('[data-iterative-status] .fabricate-sortable-list-body[hidden]').length, 0);
  });

  it('reorders the statuses', async () => {
    await open();
    await press(`${STATUS('roaring')} [data-sortable-move="down"]`);
    assert.deepEqual(
      persisted().statuses.map((entry) => entry.id),
      ['veneration', 'roaring']
    );
  });

  it('confirms a delete in use with every use named, and keeps the status when cancelled', async () => {
    await open({ confirmed: false });
    await press(`[data-iterative-status-delete="roaring"]`);
    assert.equal(ctx.calls.dialogs.length, 1, 'a delete in use asks first');
    const [dialog] = ctx.calls.dialogs;
    const [roaring] = LIBRARY.statuses;
    const [stoke, douse] = LIBRARY.actions;
    const [, draw] = LIBRARY.everySession;
    assert.deepEqual(bodyOf(dialog), {
      lead: rendered(`${ITERATIVE}.DeleteStatusUsed`, { name: roaring.label, count: 3 }),
      uses: [
        rendered(`${ITERATIVE}.UseEffect`, { name: stoke.label }),
        rendered(`${ITERATIVE}.UseEffect`, { name: douse.label }),
        rendered(`${ITERATIVE}.UseEverySession`, { name: draw.id }),
      ],
      consequence: localized(`${ITERATIVE}.DeleteStatusConsequence`),
    });
    assert.deepEqual(ctx.calls.updates, [], 'cancelling writes nothing');
    assert.deepEqual(rowIds('data-iterative-status'), ['roaring', 'veneration']);
  });

  it('words a delete with one use in the singular', async () => {
    const [stoke] = LIBRARY.actions;
    await open({
      confirmed: false,
      library: { ...LIBRARY, actions: [stoke], everySession: [effect('cool')] },
    });
    await press(`[data-iterative-status-delete="roaring"]`);
    assert.deepEqual(bodyOf(ctx.calls.dialogs[0]), {
      lead: rendered(`${ITERATIVE}.DeleteStatusUsedOne`, { name: LIBRARY.statuses[0].label }),
      uses: [rendered(`${ITERATIVE}.UseEffect`, { name: stoke.label })],
      consequence: localized(`${ITERATIVE}.DeleteStatusConsequence`),
    });
  });

  it('deletes once confirmed, announces it and moves focus to the next remove control', async () => {
    await open();
    await press(`[data-iterative-status-delete="roaring"]`);
    assert.deepEqual(rowIds('data-iterative-status'), ['veneration']);
    assert.equal(
      $('[data-iterative-statuses-status]').textContent.trim(),
      rendered(`${ITERATIVE}.StatusDeleted`, { name: LIBRARY.statuses[0].label })
    );
    assert.equal($('[data-iterative-statuses-status]').getAttribute('aria-live'), 'polite');
    assert.ok(
      document.activeElement === $('[data-iterative-status-delete="veneration"]'),
      'focus lands there'
    );
    assert.equal(ctx.route.navCounts.sessionsCount, 3);
    assert.ok(
      persisted().everySession[1].when.rules.length === 1,
      'the rule keeps naming it and will be marked'
    );
  });

  it('hands focus to the row before when the last row is deleted', async () => {
    await open();
    await press(`[data-iterative-status-delete="veneration"]`);
    assert.deepEqual(rowIds('data-iterative-status'), ['roaring']);
    assert.ok(
      document.activeElement === $('[data-iterative-status-delete="roaring"]'),
      'focus lands there'
    );
  });

  it('hands focus to the adder and announces when the only status is deleted', async () => {
    await open({
      library: { ...BARE, statuses: [{ id: 'roaring', label: 'Roaring', maxStacks: 1 }] },
    });
    await press(`[data-iterative-status-delete="roaring"]`);
    assert.ok(document.activeElement === $('[data-iterative-add-status]'), 'focus lands there');
    assert.equal(
      $('[data-iterative-statuses-status]').textContent.trim(),
      rendered(`${ITERATIVE}.StatusDeleted`, { name: LIBRARY.statuses[0].label })
    );
  });

  it('asks first even for an unused status', async () => {
    await open();
    await press(`[data-iterative-status-delete="veneration"]`);
    assert.equal(ctx.calls.dialogs.length, 1);
    assert.deepEqual(bodyOf(ctx.calls.dialogs[0]), {
      lead: rendered(`${ITERATIVE}.DeleteStatusUnused`, { name: LIBRARY.statuses[1].label }),
      uses: [],
      consequence: null,
    });
  });

  it('says so when there are none', async () => {
    await open({ library: BARE });
    assert.ok(Boolean($('[data-iterative-status-list-empty]')));
    assert.equal(ctx.route.navCounts.sessionsCount, 0);
    await press('[data-iterative-add-status]');
    assert.ok(!$('[data-iterative-status-list-empty]'));
  });
});
