/**
 * The published `InspectorCard`'s `fill` and `footer`: with neither, the children sit directly in
 * the card as they always did; `fill` is on for `true` alone and writes `is-fill`; a filled card's
 * children sit in a body box, a titled one a region named by its title; a `footer` is drawn after
 * the body, once, and a seam slot refuses any value but a boolean.
 * Limit: happy-dom lays nothing out, so the height, the scroll and the rule are
 * `card-fill-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, freshTarget, mountEntry } = publishedEntrySeam('fabricate-published-card-fill-');
const REFUSAL = 'Fabricate | published components: ';
const NOT_FILLED = Object.freeze(['', 'true', 1, 'fill', null, {}]);

async function mountCard(props) {
  const { target, handle } = mountEntry('InspectorCard', props);
  await settle();
  return { handle, card: () => target.firstElementChild };
}

const childNames = (element) => [...element.children].map((child) => child.className);

describe('the published InspectorCard with neither fill nor footer', () => {
  it('holds the children directly, with no body, footer, region or title id', async () => {
    const { handle, card } = await mountCard({ title: 'Limits', children: true });
    assert.deepEqual(childNames(card()), ['fab-card-head', handle.slot('children').className]);
    assert.ok(!card().querySelector('.fab-card-body, .fab-card-footer, [role], [id]'));
    assert.equal(card().classList.contains('is-fill'), false);
    handle.destroy();
  });
});

describe('the published InspectorCard fill', () => {
  it('writes is-fill and a body for true, a region named by the title', async () => {
    const { handle, card } = await mountCard({ fill: true, title: 'Limits', children: true });
    assert.equal(card().classList.contains('is-fill'), true);
    const body = card().querySelector(':scope > .fab-card-body');
    assert.ok(body.contains(handle.slot('children')), 'the children are in the body');
    assert.equal(body.getAttribute('role'), 'region');
    const title = card().querySelector('h3');
    assert.equal(body.getAttribute('aria-labelledby'), title.id);
    assert.notEqual(title.id, '');
    handle.destroy();
  });

  it('draws a body without a region when there is no title', async () => {
    const { handle, card } = await mountCard({ fill: true, children: true });
    const body = card().querySelector(':scope > .fab-card-body');
    assert.equal(body.hasAttribute('role') || body.hasAttribute('aria-labelledby'), false);
    handle.destroy();
  });

  it('is off for every value but true, and an update back to true fills the same card', async () => {
    for (const fill of NOT_FILLED) {
      const { handle, card } = await mountCard({ fill, children: true });
      assert.equal(card().classList.contains('is-fill'), false, JSON.stringify(fill));
      assert.equal(card().querySelectorAll('.fab-card-body').length, 0, JSON.stringify(fill));
      handle.destroy();
    }
    const { handle, card } = await mountCard({ fill: false, children: true });
    const drawn = card();
    handle.update({ fill: true, children: true });
    await settle();
    assert.ok(card() === drawn, 'the same card');
    assert.equal(drawn.classList.contains('is-fill'), true);
    handle.destroy();
  });
});

describe('the published InspectorCard footer', () => {
  it('draws the footer once, after the body, whether or not the card is filled', async () => {
    for (const fill of [true, false]) {
      const { handle, card } = await mountCard({ fill, footer: true, children: true });
      assert.deepEqual(childNames(card()), ['fab-card-body', 'fab-card-footer'], String(fill));
      assert.ok(card().lastElementChild.contains(handle.slot('footer')));
      assert.ok(card().firstElementChild.contains(handle.slot('children')));
      handle.destroy();
    }
  });

  it('draws no footer for false, and takes it away on an update', async () => {
    const { handle, card } = await mountCard({ footer: true, children: true });
    handle.update({ children: true });
    await settle();
    assert.equal(card().querySelectorAll('.fab-card-footer').length, 0);
    assert.equal(card().querySelectorAll('.fab-card-body').length, 0, 'back to bare children');
    handle.destroy();
  });

  for (const [props, tail] of [
    [{ footer: 'bar' }, '"footer" is a slot and takes true or false'],
    [{ fill: () => true }, '"fill" must not hold a function'],
  ]) {
    it(`refuses ${JSON.stringify(Object.keys(props))}: ${tail}`, () => {
      const target = freshTarget();
      assert.throws(() => ui().mount('InspectorCard', { target, props }), {
        name: 'TypeError',
        message: REFUSAL + tail,
      });
    });
  }
});
