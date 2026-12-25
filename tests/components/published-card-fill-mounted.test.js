/**
 * The published `InspectorCard`'s `fill` and `footer`: with neither, the children sit directly in
 * the card as they always did; `fill` is on for `true` alone and writes `is-fill`; a filled card's
 * children sit in a body box, a titled one a region named by its title; a `footer` is drawn after
 * the body, once, and a seam slot refuses any value but a boolean.
 * Limit: happy-dom lays nothing out, so the height, the scroll and the rule are
 * `card-fill-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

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
  it('writes is-fill and a body for true, a stop and a region only while the body overflows', async () => {
    const { handle, card } = await mountCard({ fill: true, title: 'Limits', children: true });
    assert.equal(card().classList.contains('is-fill'), true);
    const body = card().querySelector(':scope > .fab-card-body');
    assert.ok(body.contains(handle.slot('children')), 'the children are in the body');
    assert.deepEqual(
      ['role', 'tabindex', 'aria-labelledby', 'aria-label'].map((name) => body.hasAttribute(name)),
      [false, false, false, false],
      'a body that does not overflow is no stop and no region'
    );
    assert.notEqual(card().querySelector('h3').id, '');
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

/** Every observer the card makes, so a test can report a size change to it. */
let observers = [];
class FakeResizeObserver {
  constructor(callback) {
    this.callback = callback;
    observers.push(this);
  }

  observe() {}

  disconnect() {}
}

/** Reports `body` as overflowing or not through the card's own observer. */
async function overflowing(body, over) {
  Object.defineProperties(body, {
    scrollHeight: { value: over ? 500 : 100, configurable: true },
    clientHeight: { value: 100, configurable: true },
  });
  for (const observer of observers) observer.callback();
  await settle();
}

describe('the published InspectorCard body as a keyboard stop', () => {
  const view = () => document.defaultView;
  const real = view()?.ResizeObserver;
  before(() => {
    observers = [];
    view().ResizeObserver = FakeResizeObserver;
  });
  after(() => {
    view().ResizeObserver = real;
  });

  it('is a region named by the title and a tab stop only while it overflows', async () => {
    const { handle, card } = await mountCard({ fill: true, title: 'Limits', children: true });
    const body = card().querySelector('.fab-card-body');
    const state = () => [
      body.getAttribute('role'),
      body.getAttribute('tabindex'),
      body.getAttribute('aria-labelledby') === card().querySelector('h3').id,
    ];
    assert.deepEqual(state(), [null, null, false]);
    await overflowing(body, true);
    assert.deepEqual(state(), ['region', '0', true]);
    // Without this mark, arrowing the body also pans Foundry's canvas.
    assert.equal(body.dataset.keyboardFocus, 'true');
    await overflowing(body, false);
    assert.deepEqual(state(), [null, null, false]);
    handle.destroy();
  });

  it('names the body by a given titleId, the heading’s own id', async () => {
    const props = { fill: true, title: 'Limits', titleId: 'guild-limits', children: true };
    const { handle, card } = await mountCard(props);
    const body = card().querySelector('.fab-card-body');
    await overflowing(body, true);
    assert.deepEqual(
      [card().querySelector('h3').id, body.getAttribute('aria-labelledby')],
      ['guild-limits', 'guild-limits']
    );
    handle.destroy();
  });

  it('keeps its own heading id for a blank titleId, and names the body by it', async () => {
    const props = { fill: true, title: 'Limits', titleId: ' ', children: true };
    const { handle, card } = await mountCard(props);
    const body = card().querySelector('.fab-card-body');
    await overflowing(body, true);
    const own = card().querySelector('h3').id;
    assert.ok(own.trim() !== '', 'the card’s own id');
    assert.equal(body.getAttribute('aria-labelledby'), own);
    handle.destroy();
  });

  it('stays a stop while it holds focus, and lets go when focus leaves', async () => {
    const { handle, card } = await mountCard({ fill: true, title: 'Limits', children: true });
    const body = card().querySelector('.fab-card-body');
    await overflowing(body, true);
    body.dispatchEvent(new document.defaultView.FocusEvent('focus'));
    await overflowing(body, false);
    assert.equal(body.getAttribute('tabindex'), '0', 'focused, so still a stop');
    body.dispatchEvent(new document.defaultView.FocusEvent('blur'));
    await settle();
    assert.equal(body.hasAttribute('tabindex'), false);
    handle.destroy();
  });

  it('names an untitled body by bodyLabel while it is a stop, and draws no region without one', async () => {
    const named = await mountCard({ fill: true, bodyLabel: ' Details ', children: true });
    const body = named.card().querySelector('.fab-card-body');
    await overflowing(body, true);
    assert.deepEqual(
      [body.getAttribute('role'), body.getAttribute('aria-label'), body.getAttribute('tabindex')],
      ['region', 'Details', '0']
    );
    named.handle.destroy();
    const bare = await mountCard({ fill: true, children: true });
    const unnamed = bare.card().querySelector('.fab-card-body');
    await overflowing(unnamed, true);
    assert.deepEqual(
      [
        unnamed.hasAttribute('role'),
        unnamed.hasAttribute('aria-label'),
        unnamed.getAttribute('tabindex'),
      ],
      [false, false, '0']
    );
    bare.handle.destroy();
  });

  it('never watches a card that is not filled', async () => {
    observers = [];
    const { handle } = await mountCard({ footer: true, children: true });
    assert.equal(observers.length, 0);
    handle.destroy();
  });
});
