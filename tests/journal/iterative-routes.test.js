/** `routeLadderRows`, the ladder rows the Workpiece view and the recipe Preview both draw. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { routeLadderRows, routeViews } from '../../src/ui/presenters/iterative/iterativeRoutes.js';
import { workpieceKeyedLocalize as localize } from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const ITERATIVE = 'FABRICATE.App.Journal.Iterative';
const L = (key, data = null) => localized(`${ITERATIVE}.${key}`, data);
let restore;
before(() => {
  restore = installKeyedI18n();
});
after(() => restore());

describe('routeViews', () => {
  it('states a status rule band as a standalone sentence', () => {
    const names = { roaring: 'Roaring', sealed: 'Sealed' };
    const rule = { source: 'status', op: 'notIn', statusIds: ['roaring', 'sealed'] };
    const { rows } = routeViews({
      groups: [
        { id: 'cool', name: 'Cool edge', producedWhen: [{ end: 'success', rules: [rule] }] },
      ],
      state: { statuses: [{ statusId: 'roaring' }] },
      nextIndex: null,
      ended: false,
      labels: { status: (id) => names[id] },
      localize,
      mapResult: (result) => result,
    });
    const band = L('Rule.StatusNeither', { first: names.roaring, second: names.sealed });
    assert.deepEqual(
      [rows[0].band, rows[0].title],
      [band, L('Route.OnSuccessWhen', { rule: band })]
    );
  });

  it('says Now on the success row only, when one group is also the failure set', () => {
    const both = [
      { end: 'success', rules: [] },
      { end: 'failure', rules: [] },
    ];
    const { rows, reachedId } = routeViews({
      groups: [{ id: 'plain', name: 'Plain', producedWhen: both }],
      state: {},
      nextIndex: null,
      ended: false,
      labels: {},
      localize,
      mapResult: (result) => result,
    });
    assert.equal(reachedId, 'plain');
    assert.deepEqual(
      rows.map(({ id, fail }) => [id, fail]),
      [
        ['plain', false],
        ['plain', true],
      ]
    );
    assert.equal(rows[0].title, L('Route.Now', { title: L('Route.OnSuccess') }));
    assert.equal(
      rows[1].title,
      L('Route.OnFailure'),
      'the failure row does not borrow the Now title'
    );
  });
});

describe('routeLadderRows', () => {
  const routes = Object.freeze({
    reachedId: 'fine',
    rows: [
      {
        id: 'fine',
        name: 'Fine',
        band: 'Heat ≥ 6',
        fail: false,
        rule: null,
        title: 'Now: On success when Heat ≥ 6',
        yields: [
          { id: 'fine-0', name: 'Blade' },
          { id: 'fine-1', name: 'Nail' },
        ],
      },
      { id: 'slag', name: 'Slag', band: '', fail: true, rule: null, title: 'On failure' },
    ],
  });

  it('draws each route row as a ladder row, each yield through yieldOf', () => {
    assert.deepEqual(
      routeLadderRows(routes, (item) => `drawn ${item.id}`),
      [
        {
          id: 'fine',
          name: 'Fine',
          band: 'Heat ≥ 6',
          fail: false,
          props: { title: 'Now: On success when Heat ≥ 6' },
          yields: ['drawn fine-0', 'drawn fine-1'],
        },
        {
          id: 'slag',
          name: 'Slag',
          band: '',
          fail: true,
          props: { title: 'On failure' },
          yields: [],
        },
      ]
    );
  });

  it('reads no routes as no rows', () => {
    assert.deepEqual(
      routeLadderRows(null, () => 'drawn'),
      []
    );
    assert.deepEqual(
      routeLadderRows({}, () => 'drawn'),
      []
    );
  });
});
