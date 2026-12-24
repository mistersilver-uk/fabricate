/**
 * The published `InspectorCard`'s `divided`: `true` alone writes `is-divided` on a body box that
 * holds the children, with no footer or fill needed, and every other value draws the children
 * directly in the card as before; an update turns it on and off on the same card.
 * Limit: happy-dom lays nothing out, so the rules are `published-card-divided-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, mountEntry } = publishedEntrySeam('fabricate-published-card-divided-');

async function mountCard(props) {
  const { target, handle } = mountEntry('InspectorCard', { children: true, ...props });
  await settle();
  return { handle, card: () => target.firstElementChild };
}

describe('the published InspectorCard divided', () => {
  it('lists divided as optional data, straight after chips', () => {
    const { props } = ui().describe('InspectorCard');
    const keys = Object.keys(props);
    assert.equal(keys[keys.indexOf('chips') + 1], 'divided');
    assert.deepEqual(props.divided, { kind: 'data', required: false });
  });

  it('holds the children in a divided body for true, with no fill or footer', async () => {
    const { handle, card } = await mountCard({ divided: true, title: 'Running it' });
    const body = card().querySelector(':scope > .fab-card-body');
    assert.equal(body.classList.contains('is-divided'), true);
    assert.ok(body.contains(handle.slot('children')), 'the children are in the body');
    assert.equal(card().classList.contains('is-fill'), false);
    assert.equal(card().querySelectorAll('.fab-card-footer').length, 0);
    handle.destroy();
  });

  for (const divided of [false, undefined, '', 'true', 1, null]) {
    it(`draws the children directly for ${JSON.stringify(divided)}`, async () => {
      const { handle, card } = await mountCard({ divided });
      assert.equal(card().querySelectorAll('.fab-card-body').length, 0);
      assert.ok(card().contains(handle.slot('children')));
      handle.destroy();
    });
  }

  it('turns on and off on the same card by an update', async () => {
    const { handle, card } = await mountCard({ divided: false });
    const drawn = card();
    handle.update({ children: true, divided: true });
    await settle();
    assert.ok(card() === drawn, 'the same card');
    assert.equal(drawn.querySelectorAll('.is-divided').length, 1);
    handle.update({ children: true, divided: false });
    await settle();
    assert.equal(drawn.querySelectorAll('.fab-card-body').length, 0);
    handle.destroy();
  });
});
