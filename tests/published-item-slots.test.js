/**
 * The published seam's `itemSlot` kind over a recording runtime: registration refuses an `items` or
 * `drawnWhen` that is not sound, `handle.slot(key, id)` answers a host only while the slot is drawn,
 * a host is released once its id leaves or the slot stops being drawn, a returning id or a redrawn
 * slot gets a fresh host while the released one is never answered again, and `destroy()` ends a
 * mount nested in a host.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createPublishedComponents } from '../src/ui/publishedComponentSeam.js';

import {
  ALPHA,
  FakeTarget,
  PREFIX,
  exactly,
  fakeRuntime,
  seamWith,
} from './helpers/publishedComponentFakes.js';

const BODY = Object.freeze({ kind: 'itemSlot', items: 'items', drawnWhen: ['expandable', 'open'] });
const LISTED = Object.freeze({
  name: 'Listed',
  path: 'src/ui/svelte/components/Listed.svelte',
  version: 1,
  props: {
    items: { kind: 'data', required: true, keyedBy: 'id' },
    expandable: { kind: 'data' },
    open: { kind: 'data' },
    body: BODY,
  },
  rest: false,
  root: 'any',
  component: Object.freeze({ role: 'Listed' }),
});

const ITEMS = [{ id: 'a' }, { id: 'b' }];
const props = (overrides = {}) => ({ items: ITEMS, body: true, expandable: true, ...overrides });

function mountListed(overrides = {}) {
  const fake = seamWith({ table: [LISTED, ALPHA] });
  const handle = fake.ui.mount('Listed', { target: new FakeTarget(), props: props(overrides) });
  return { ...fake, handle };
}

describe('an item slot at registration', () => {
  const withBody = (body) => ({ ...LISTED, props: { ...LISTED.props, body } });
  for (const [claim, entry, tail] of [
    [
      'an items naming no keyed data key',
      withBody({ ...BODY, items: 'expandable' }),
      'Listed "body" has an unknown items "expandable"',
    ],
    [
      'a drawnWhen naming no data key',
      withBody({ ...BODY, drawnWhen: ['body'] }),
      'Listed "body" has an unknown drawnWhen "["body"]"',
    ],
    [
      'an empty drawnWhen',
      withBody({ ...BODY, drawnWhen: [] }),
      'Listed "body" has an unknown drawnWhen "[]"',
    ],
    [
      'a drawnWhen on a data key',
      { ...LISTED, props: { ...LISTED.props, open: { kind: 'data', drawnWhen: ['expandable'] } } },
      'Listed "open" states drawnWhen on a data',
    ],
    [
      'items on a data key',
      { ...LISTED, props: { ...LISTED.props, open: { kind: 'data', items: 'items' } } },
      'Listed "open" states items on a data',
    ],
  ]) {
    it(`refuses ${claim}`, () => {
      const seam = createPublishedComponents({ table: [entry], isReady: () => true });
      assert.throws(
        () => seam.register({ ...fakeRuntime().runtime, components: {} }),
        (error) => {
          assert.match(error.message, exactly(`${PREFIX}${tail}`));
          return true;
        }
      );
    });
  }
});

describe('an item slot host', () => {
  it('is answered only while the slot holds true and one drawnWhen key is truthy', () => {
    const { handle } = mountListed({ expandable: false });
    assert.equal(handle.slot('body', 'a'), null, 'a body no row draws has no host');
    handle.update(props({ expandable: false, open: true }));
    assert.equal(handle.slot('body', 'a').localName, 'div');
    handle.update(props({ body: false }));
    assert.equal(handle.slot('body', 'a'), null, 'a slot left false has no host');
  });

  it('is released when the slot stops being drawn, and a redrawn slot answers a fresh one', () => {
    const { handle } = mountListed();
    const first = handle.slot('body', 'a');
    handle.update(props({ expandable: false }));
    assert.equal(first.removals, 1, 'the released host is detached');
    handle.update(props());
    const fresh = handle.slot('body', 'a');
    assert.ok(fresh && fresh !== first, 'the redrawn slot answers a new host');
    assert.notEqual(handle.slot('body', 'a'), first, 'the released host is never answered again');
  });

  it('is fresh for an id that leaves and returns, and the released one is never answered again', () => {
    const { handle } = mountListed();
    const first = handle.slot('body', 'b');
    const kept = handle.slot('body', 'a');
    handle.update(props({ items: [{ id: 'a' }] }));
    assert.equal(handle.slot('body', 'b'), null);
    assert.equal(handle.slot('body', 'a'), kept, 'a listed id keeps its host');
    handle.update(props());
    const returned = handle.slot('body', 'b');
    assert.ok(returned && returned !== first);
  });

  it('ends a mount nested in it when its owner is destroyed', () => {
    const { ui, handle, unmounts, mounts } = mountListed();
    const inner = new FakeTarget();
    handle.slot('body', 'a').append(inner);
    ui.mount('Alpha', { target: inner, props: {} });
    handle.destroy();
    assert.deepEqual(
      unmounts.map((instance) => mounts.find((entry) => entry.instance === instance).target),
      [inner, mounts[0].target],
      'the nested mount ends before its owner'
    );
    assert.equal(handle.slot('body', 'a'), null);
  });
});

describe('an item slot over a list with no ids', () => {
  const GROUPED = Object.freeze({
    ...LISTED,
    name: 'Grouped',
    props: {
      group: { kind: 'data', required: true, listMember: 'members' },
      detail: { kind: 'itemSlot', items: 'group' },
    },
  });
  const grouped = (count, detail = true) => ({
    group: { members: Array.from({ length: count }, () => ({ kind: 'component' })) },
    detail,
  });
  const mountGrouped = (count) => {
    const fake = seamWith({ table: [GROUPED, ALPHA] });
    const handle = fake.ui.mount('Grouped', { target: new FakeTarget(), props: grouped(count) });
    return { ...fake, handle };
  };

  it('answers one host for each position, and null past the last', () => {
    const { handle } = mountGrouped(2);
    assert.equal(handle.slot('detail', 0).localName, 'div');
    assert.equal(handle.slot('detail', 1).localName, 'div');
    assert.equal(handle.slot('detail', 2), null);
    assert.equal(handle.slot('detail', '0'), null, 'a position is a number');
  });

  it('keeps the hosts of the positions that remain, and releases the last one on a shorter list', () => {
    const { handle } = mountGrouped(3);
    const [zero, one, two] = [0, 1, 2].map((index) => handle.slot('detail', index));
    handle.update(grouped(2));
    assert.equal(handle.slot('detail', 0), zero);
    assert.equal(handle.slot('detail', 1), one);
    assert.equal(handle.slot('detail', 2), null);
    assert.equal(two.removals, 1, 'the released host is detached');
    handle.update(grouped(3, false));
    assert.equal(handle.slot('detail', 0), null, 'none once the slot is not requested');
  });

  it('refuses an items naming a data key with neither keyedBy nor listMember', () => {
    const bare = {
      ...GROUPED,
      props: { ...GROUPED.props, group: { kind: 'data', required: true } },
    };
    const seam = createPublishedComponents({ table: [bare], isReady: () => true });
    assert.throws(
      () => seam.register({ ...fakeRuntime().runtime, components: {} }),
      (error) => {
        assert.match(
          error.message,
          exactly(`${PREFIX}Grouped "detail" has an unknown items "group"`)
        );
        return true;
      }
    );
  });
});
