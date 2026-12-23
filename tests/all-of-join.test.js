/**
 * The host-free All-of join: the parts' names joined pairwise through an injected localizer, in
 * its visible and spoken forms, skipping an empty name.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ALL_OF_GLYPH, joinAllOfNames } from '../src/ui/presenters/allOfJoin.js';

/** A localizer that tags each call with its key's form and fills the two slots. */
const tagged = (key, _fallback, { left, right }) =>
  key === 'FABRICATE.Labels.AllOfJoinSpoken' ? `${left} with ${right}` : `${left} & ${right}`;

describe('joinAllOfNames over an injected localizer', () => {
  it('draws nothing for no names, or only empty ones', () => {
    for (const names of [[], ['', null, undefined], undefined]) {
      assert.equal(joinAllOfNames(names, tagged), '');
    }
  });

  it('draws one name alone, without calling the localizer', () => {
    const calls = [];
    const spy = (...args) => {
      calls.push(args);
      return '';
    };
    assert.equal(joinAllOfNames(['', 'Oak', null], spy), 'Oak');
    assert.deepEqual(calls, []);
  });

  it('joins three or more names pairwise, left to right, in the visible form by default', () => {
    assert.equal(
      joinAllOfNames(['Oak', 'Hide', 'Bone', 'Glue'], tagged),
      'Oak & Hide & Bone & Glue'
    );
  });

  it('joins in the spoken form through its own key, skipping an empty name between', () => {
    assert.equal(
      joinAllOfNames(['Oak', '', 'Hide', 'Bone'], tagged, 'spoken'),
      'Oak with Hide with Bone'
    );
  });

  it('hands the localizer each key with its English fallback and the two slots', () => {
    const calls = [];
    const spy = (key, fallback, data) => {
      calls.push([key, fallback, data]);
      return `${data.left}|${data.right}`;
    };
    joinAllOfNames(['A', 'B', 'C'], spy, 'spoken');
    assert.deepEqual(calls, [
      ['FABRICATE.Labels.AllOfJoinSpoken', '{left} and {right}', { left: 'A', right: 'B' }],
      ['FABRICATE.Labels.AllOfJoinSpoken', '{left} and {right}', { left: 'A|B', right: 'C' }],
    ]);
    calls.length = 0;
    joinAllOfNames(['A', 'B'], spy);
    assert.deepEqual(calls, [
      ['FABRICATE.Labels.AllOfJoin', '{left} + {right}', { left: 'A', right: 'B' }],
    ]);
  });

  it('keeps the one fixed glyph', () => {
    assert.equal(ALL_OF_GLYPH, 'fas fa-layer-group');
  });
});
