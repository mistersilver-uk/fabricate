/** The runtime route chrome's `statuses` list: its normalized shape, order, refusals and empty form. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeRouteChrome, routeChromeStatuses } from '../src/ui/managerExtensions.js';

const refusal = (cited) => (error) =>
  error instanceof TypeError && cited.every((token) => error.message.includes(token));

test('runtime chrome states several status chips, listed after the single status in order', () => {
  const chrome = normalizeRouteChrome({
    status: { label: 'Person' },
    statuses: [
      { label: 'Unsaved', tooltip: 'Not saved' },
      { label: 'Draft', tone: 'info' },
    ],
  });
  assert.ok(Object.isFrozen(chrome.statuses), 'the list Core renders is not one to splice');
  assert.ok(Object.isFrozen(chrome.statuses[0]));
  assert.deepEqual(
    routeChromeStatuses(chrome).map(({ label, tone, tooltip }) => [label, tone, tooltip]),
    [
      ['Person', 'warning', undefined],
      ['Unsaved', 'warning', 'Not saved'],
      ['Draft', 'info', undefined],
    ]
  );
  const single = normalizeRouteChrome({ status: { label: 'Unsaved' } });
  assert.deepEqual(
    routeChromeStatuses(single).map(({ label }) => label),
    ['Unsaved'],
    'a lone status still draws one chip'
  );
  assert.equal(single.statuses, undefined, 'and states no list');
  assert.deepEqual(routeChromeStatuses(null), []);
});

test('an empty statuses list states no chip and is the same as stating nothing', () => {
  assert.equal(normalizeRouteChrome({ statuses: [] }), null);
  const chrome = normalizeRouteChrome({ title: 'Crew', statuses: [] });
  assert.equal(chrome.statuses, undefined);
  assert.deepEqual(routeChromeStatuses(chrome), []);
});

test('a malformed statuses list is refused, citing the entry at fault', () => {
  const cases = [
    [{ statuses: 'Unsaved' }, 'statuses'],
    [{ statuses: [null] }, 'statuses[0]'],
    [{ statuses: [{ label: 'Fine' }, {}] }, 'statuses[1]'],
    [{ statuses: [{ label: 'Fine' }, { label: 'Odd', tone: 'urgent' }] }, 'statuses[1]'],
    [{ statuses: [{ label: 'Odd', text: 'x' }] }, '"text"'],
    [{ statuses: [{ label: 'Odd', tooltip: '' }] }, 'statuses[0]'],
  ];
  for (const [candidate, cited] of cases) {
    assert.throws(
      () => normalizeRouteChrome(candidate),
      refusal([cited]),
      JSON.stringify(candidate)
    );
  }
});
