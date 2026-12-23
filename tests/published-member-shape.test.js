/**
 * A manifest key's `listMember`, `keyedBy` and `onlyMembers` on the published seam: M24 refuses a
 * value that is not a plain object, one holding no array at its `listMember`, one holding a member
 * its `onlyMembers` does not list, and a `keyedBy` list that is not an array of plain objects each
 * holding a distinct non-empty string at that member, on mount, on update and in `mountMany` before any item is drawn,
 * `describe` states neither, and registration refuses one that is not sound.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createPublishedComponents } from '../src/ui/publishedComponentSeam.js';

import {
  FakeTarget,
  PREFIX,
  exactly,
  fakeRuntime,
  refusal,
  seamWith,
} from './helpers/publishedComponentFakes.js';

const SHAPED = Object.freeze({
  name: 'Shaped',
  path: 'src/ui/svelte/components/Shaped.svelte',
  version: 1,
  props: {
    group: { kind: 'data', required: true, listMember: 'members' },
    offer: { kind: 'data', onlyMembers: ['kinds', 'catalogue'] },
    rows: { kind: 'data', required: true, keyedBy: 'id' },
    onChange: { kind: 'callback', required: true, args: 1 },
  },
  rest: false,
  root: 'any',
  component: Object.freeze({ role: 'Shaped' }),
});

const props = (overrides = {}) => ({
  group: { members: [] },
  offer: { kinds: [], catalogue: {} },
  rows: [{ id: 'a' }, { id: 'b' }],
  onChange: () => {},
  ...overrides,
});

describe('a listMember or onlyMembers key', () => {
  const mountOf = (ui, overrides) =>
    ui.mount('Shaped', { target: new FakeTarget(), props: props(overrides) });

  for (const [claim, overrides, message] of [
    [
      'a group with no members',
      { group: { alternatives: [] } },
      '"group.members" must be an array',
    ],
    [
      'members that are not an array',
      { group: { members: 'x' } },
      '"group.members" must be an array',
    ],
    ['a group that is a list', { group: [] }, '"group" must be a plain object'],
    ['an offer that is a list', { offer: [] }, '"offer" must be a plain object'],
    [
      'an offer member it does not list',
      { offer: { kinds: [], readonlyKinds: [] } },
      '"offer.readonlyKinds" is not a member of "offer"',
    ],
    ['rows that are not an array', { rows: { id: 'a' } }, '"rows" must be an array'],
    [
      'a row that is not a plain object',
      { rows: [{ id: 'a' }, 'b'] },
      '"rows[1]" must be a plain object',
    ],
    ['a row with no id', { rows: [{}] }, '"rows[0].id" must be a non-empty string'],
    [
      'a row whose id is a number',
      { rows: [{ id: 1 }] },
      '"rows[0].id" must be a non-empty string',
    ],
    ['a repeated id', { rows: [{ id: 'a' }, { id: 'a' }] }, '"rows[1].id" repeats "a"'],
  ]) {
    it(`M24: refuses ${claim}, on mount and on update`, () => {
      const { ui } = seamWith({ table: [SHAPED] });
      assert.throws(() => mountOf(ui, overrides), refusal(message));
      const handle = mountOf(ui, {});
      assert.throws(() => handle.update(props(overrides)), refusal(message));
    });
  }

  it('M24: refuses a mountMany whose later item is misshapen, drawing no item', () => {
    const { ui } = seamWith({ table: [SHAPED] });
    const first = new FakeTarget();
    const items = [
      { target: first, props: props() },
      { target: new FakeTarget(), props: props({ group: { members: 'x' } }) },
    ];
    assert.throws(() => ui.mountMany('Shaped', items), refusal('"group.members" must be an array'));
    assert.doesNotThrow(() => ui.mount('Shaped', { target: first, props: props() }), 'unheld');
  });

  it('takes the listed members, a part of them, and an absent onlyMembers key', () => {
    const { ui } = seamWith({ table: [SHAPED] });
    assert.doesNotThrow(() => mountOf(ui, { offer: { kinds: ['component'] } }));
    assert.doesNotThrow(() => mountOf(ui, { offer: undefined }));
  });

  it('states neither in describe', () => {
    const { ui } = seamWith({ table: [SHAPED] });
    const described = ui.describe('Shaped').props;
    assert.deepEqual(described.group, { kind: 'data', required: true });
    assert.deepEqual(described.offer, { kind: 'data', required: false });
    assert.deepEqual(described.rows, { kind: 'data', required: true });
  });

  const with_ = (key, spec) => ({ ...SHAPED, props: { ...SHAPED.props, [key]: spec } });
  for (const [claim, entry, key, member, other] of [
    [
      'an empty name',
      with_('group', { kind: 'data', required: true, listMember: '' }),
      'group',
      'listMember',
      '',
    ],
    [
      'a key not required',
      with_('group', { kind: 'data', listMember: 'members' }),
      'group',
      'listMember',
      'members',
    ],
    [
      'a text key',
      with_('group', { kind: 'text', required: true, listMember: 'members' }),
      'group',
      'listMember',
      'members',
    ],
    [
      'an empty keyedBy name',
      with_('rows', { kind: 'data', required: true, keyedBy: '' }),
      'rows',
      'keyedBy',
      '',
    ],
    [
      'a keyedBy key not required',
      with_('rows', { kind: 'data', keyedBy: 'id' }),
      'rows',
      'keyedBy',
      'id',
    ],
    [
      'an empty list',
      with_('offer', { kind: 'data', onlyMembers: [] }),
      'offer',
      'onlyMembers',
      '[]',
    ],
    [
      'a repeated name',
      with_('offer', { kind: 'data', onlyMembers: ['kinds', 'kinds'] }),
      'offer',
      'onlyMembers',
      '["kinds","kinds"]',
    ],
    [
      'a name',
      with_('offer', { kind: 'data', onlyMembers: 'kinds' }),
      'offer',
      'onlyMembers',
      'kinds',
    ],
  ]) {
    it(`refuses at registration a ${member} on ${claim}`, () => {
      const seam = createPublishedComponents({ table: [entry], isReady: () => true });
      assert.throws(
        () => seam.register({ ...fakeRuntime().runtime, components: {} }),
        (error) => {
          assert.equal(error.constructor, Error);
          assert.match(
            error.message,
            exactly(`${PREFIX}Shaped "${key}" has an unknown ${member} "${other}"`)
          );
          return true;
        }
      );
    });
  }
});
