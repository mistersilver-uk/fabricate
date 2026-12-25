/**
 * The published `InspectorCard`'s `headingLevel`: an optional data key whose integer 1 to 6 draws
 * the title at that level and anything else at level 3, on the same title box across an `update`;
 * and its `titleId`, whose non-blank string is the heading's own `id` and anything else writes none.
 * Limit: happy-dom paints nothing, so the levels' one look is
 * `published-heading-levels-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, mountEntry } = publishedEntrySeam('fabricate-published-card-heading-level-');
const TITLE = 'Guild examination';
const titleOf = (target) => target.querySelector('.fab-card-title');

describe('the published InspectorCard headingLevel', () => {
  it('is an optional data key', () => {
    assert.deepEqual(ui().describe('InspectorCard').props.headingLevel, {
      kind: 'data',
      required: false,
    });
  });

  for (const [level, tag] of [
    [undefined, 'H3'],
    [1, 'H1'],
    [2, 'H2'],
    [4, 'H4'],
    [6, 'H6'],
    [0, 'H3'],
    [7, 'H3'],
    ['2', 'H3'],
    [2.5, 'H3'],
  ]) {
    it(`draws headingLevel ${JSON.stringify(level) ?? 'absent'} as an ${tag}`, async () => {
      const props = level === undefined ? { title: TITLE } : { title: TITLE, headingLevel: level };
      const { target, handle } = mountEntry('InspectorCard', props);
      await settle();
      assert.equal(titleOf(target).tagName, tag);
      assert.equal(titleOf(target).textContent, TITLE);
      handle.destroy();
    });
  }

  it('keeps a filled card’s body named by the title at any level', async () => {
    const { target, handle } = mountEntry('InspectorCard', {
      title: TITLE,
      fill: true,
      headingLevel: 2,
    });
    await settle();
    assert.ok(Boolean(titleOf(target).id), 'the title carries the id the body is named by');
    handle.destroy();
  });

  it('publishes titleId as an optional data key', () => {
    assert.deepEqual(ui().describe('InspectorCard').props.titleId, {
      kind: 'data',
      required: false,
    });
  });

  it('writes a non-blank titleId as the heading’s id, and keeps it across an update', async () => {
    const { target, handle } = mountEntry('InspectorCard', { title: TITLE, titleId: 'exam' });
    await settle();
    const heading = titleOf(target);
    assert.equal(heading.id, 'exam');
    assert.equal(handle.update({ title: TITLE, titleId: 'exam-2', headingLevel: 2 }), true);
    await settle();
    assert.equal(titleOf(target).id, 'exam-2');
    assert.equal(handle.update({ title: TITLE }), true);
    await settle();
    assert.equal(titleOf(target).hasAttribute('id'), false, 'dropped with the key');
    handle.destroy();
  });

  for (const titleId of ['', ' '.repeat(3), 7, true, null]) {
    it(`writes no id for titleId ${JSON.stringify(titleId)}`, async () => {
      const { target, handle } = mountEntry('InspectorCard', { title: TITLE, titleId });
      await settle();
      assert.equal(titleOf(target).hasAttribute('id'), false);
      handle.destroy();
    });
  }

  it('moves the title to a new level on update', async () => {
    const { target, handle } = mountEntry('InspectorCard', { title: TITLE, headingLevel: 2 });
    await settle();
    const card = target.querySelector('.fabricate-card');
    assert.equal(handle.update({ title: TITLE, headingLevel: 4 }), true);
    await settle();
    assert.ok(target.querySelector('.fabricate-card') === card, 'the same card');
    assert.equal(titleOf(target).tagName, 'H4');
    handle.destroy();
  });
});
