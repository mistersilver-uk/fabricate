/**
 * The published `DataTable` actions cell's optional `ariaLabel` per action: a worded action keeps
 * drawing its `label` and is named by `ariaLabel`; an icon action is named by it with `label` the
 * fallback; absent, blank or non-text draws and names exactly as before; an unavailable action's
 * tooltip and description read from the same resolved name.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { mountEntry } = publishedEntrySeam('fabricate-published-action-name-');
const handles = [];
afterEach(() => {
  for (const handle of handles) handle.destroy();
  handles.length = 0;
});

const COLUMNS = Object.freeze([
  { key: 'name', label: 'Character', rowHeader: true },
  { key: 'actions', label: 'Actions', cell: 'actions' },
]);

async function actionsOf(actions) {
  const { target, handle } = mountEntry('DataTable', {
    columns: COLUMNS,
    rows: [{ id: 'r1', name: 'Bram Holloway', actions }],
    rowKey: 'id',
    heading: 'Standing',
    idStem: 'standing',
  });
  handles.push(handle);
  await settle();
  return [...target.querySelectorAll(':scope .fabricate-data-table-actions > button')];
}

describe('a published DataTable action ariaLabel', () => {
  it('names a worded action by it while the button still shows its label', async () => {
    const [button] = await actionsOf([
      { id: 'up', label: '+14', ariaLabel: "Change Bram Holloway's standing, +14" },
    ]);
    assert.equal(button.textContent.trim(), '+14');
    assert.equal(button.getAttribute('aria-label'), "Change Bram Holloway's standing, +14");
  });

  it('names an icon action by it, with label the fallback', async () => {
    const [named, plain] = await actionsOf([
      { id: 'a', label: 'Release', icon: 'fas fa-unlock', ariaLabel: 'Release the Ashfall claim' },
      { id: 'b', label: 'Renew', icon: 'fas fa-rotate' },
    ]);
    assert.equal(named.getAttribute('aria-label'), 'Release the Ashfall claim');
    assert.equal(plain.getAttribute('aria-label'), 'Renew');
  });

  for (const ariaLabel of [undefined, '', ' '.repeat(3), 7, null, true, {}, ['x']]) {
    it(`draws and names as before for ${JSON.stringify(ariaLabel) ?? 'absent'}`, async () => {
      const [worded, icon] = await actionsOf([
        { id: 'w', label: 'Renew', ariaLabel },
        { id: 'i', label: 'Release', icon: 'fas fa-unlock', ariaLabel },
      ]);
      assert.equal(worded.hasAttribute('aria-label'), false);
      assert.equal(worded.textContent.trim(), 'Renew');
      assert.equal(icon.getAttribute('aria-label'), 'Release');
    });
  }

  it('reads an unavailable icon action’s tooltip from the resolved name', async () => {
    const [held] = await actionsOf([
      {
        id: 'h',
        label: 'Transfer',
        icon: 'fas fa-right-left',
        ariaLabel: 'Transfer the claim',
        disabled: true,
        disabledReason: 'Held',
      },
    ]);
    assert.equal(held.getAttribute('aria-label'), 'Transfer the claim');
    const tip = held.getAttribute('data-tooltip-text') ?? '';
    assert.equal(tip.includes('Transfer the claim'), true);
    assert.equal(tip.includes('Held'), true);
  });
});
