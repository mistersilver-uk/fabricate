/**
 * The published `Disclosure`'s `title` and `note` on Fabricate's real Svelte runtime: the entry's
 * two text keys, the title and its note drawn inside the head button before the chevron, no note
 * without a title, a `head` slot drawn after them in the same button, a head slot alone drawn as
 * before, and an `update` that redraws them on the same button.
 * Limit: happy-dom computes no accessible name and lays out nothing, so the name, the type and the
 * inks are `published-disclosure-title-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, mountEntry } = publishedEntrySeam('fabricate-published-disclosure-title-');
const TITLE = 'Ironwrights’ Guild';
const NOTE = 'Forge, assay office and the east quay';

const mountCard = (props) => mountEntry('Disclosure', { onToggle() {}, ...props });
const buttonOf = (target) => target.querySelector('button.fabricate-disclosure-head');
const titleOf = (target) => target.querySelector('.fabricate-disclosure-title');
const noteOf = (target) => target.querySelector('.fabricate-disclosure-note');

describe('the published Disclosure’s title and note', () => {
  it('publishes title and note as optional text keys', () => {
    const { props } = ui().describe('Disclosure');
    const text = { kind: 'text', required: false };
    assert.deepEqual([props.title, props.note], [text, text]);
  });

  it('draws the title and its note inside the head button, before the chevron', async () => {
    const { target, handle } = mountCard({ title: TITLE, note: NOTE });
    await settle();
    const button = buttonOf(target);
    assert.ok(button.contains(titleOf(target)) && button.contains(noteOf(target)), 'in the button');
    assert.equal(titleOf(target).textContent, TITLE);
    assert.equal(noteOf(target).textContent, NOTE);
    assert.equal(button.querySelectorAll('div, p, h1, h2, h3, h4, h5, h6').length, 0, 'phrasing');
    const chevron = button.querySelector('.fabricate-disclosure-chevron');
    assert.ok(noteOf(target).compareDocumentPosition(chevron) & Node.DOCUMENT_POSITION_FOLLOWING);
    assert.ok(
      titleOf(target).compareDocumentPosition(noteOf(target)) & Node.DOCUMENT_POSITION_FOLLOWING
    );
    handle.destroy();
  });

  it('describes the button by its note through an id unique to each mount', async () => {
    const first = mountCard({ title: TITLE, note: NOTE });
    const second = mountCard({ title: TITLE, note: NOTE });
    const untold = mountCard({ title: TITLE });
    await settle();
    const ids = [first, second].map(({ target }) => {
      const id = buttonOf(target).getAttribute('aria-describedby');
      assert.ok(noteOf(target).id === id && Boolean(id), 'the button names its own note');
      assert.equal(noteOf(target).getAttribute('aria-hidden'), 'true', 'kept out of the name');
      return id;
    });
    assert.notEqual(ids[0], ids[1]);
    assert.ok(!buttonOf(untold.target).hasAttribute('aria-describedby'), 'no note, no description');
    for (const { handle } of [first, second, untold]) handle.destroy();
  });

  it('draws no note without a title, and neither without the keys', async () => {
    const noted = mountCard({ note: NOTE });
    const bare = mountCard({ head: true });
    await settle();
    assert.ok(!titleOf(noted.target) && !noteOf(noted.target), 'a note alone draws nothing');
    assert.ok(!buttonOf(noted.target).hasAttribute('aria-describedby'), 'and describes nothing');
    assert.ok(!titleOf(bare.target) && !noteOf(bare.target), 'a head alone draws no title');
    noted.handle.destroy();
    bare.handle.destroy();
  });

  it('draws a head slot after the title and note, in the same button', async () => {
    const { target, handle } = mountCard({ title: TITLE, note: NOTE, head: true });
    await settle();
    const slot = handle.slot('head');
    slot.append(Object.assign(document.createElement('span'), { textContent: 'Honoured' }));
    assert.ok(buttonOf(target).contains(slot), 'the slot is in the button');
    assert.ok(noteOf(target).compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING);
    handle.destroy();
  });

  it('redraws a new title and note on the same button', async () => {
    const { target, handle } = mountCard({ title: TITLE });
    await settle();
    const button = buttonOf(target);
    assert.ok(!noteOf(target), 'no note until one is passed');
    assert.equal(handle.update({ onToggle() {}, title: 'Saltmarsh Wardens', note: NOTE }), true);
    await settle();
    assert.ok(buttonOf(target) === button, 'the same button');
    assert.equal(titleOf(target).textContent, 'Saltmarsh Wardens');
    assert.equal(noteOf(target).textContent, NOTE);
    handle.destroy();
  });

  it('refuses a title that is not a string', () => {
    assert.throws(() => mountCard({ title: 42 }), /"title" must be a string/);
  });
});
