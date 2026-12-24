/**
 * The published `KickerHeading` on Fabricate's real Svelte runtime: its entry, the kicker and hint
 * on one row in a companion's own window, the bare kicker without a hint and the hint alone, its
 * tone, a data key on the row or the bare kicker, and an `update` on the same row.
 * Limit: happy-dom lays out nothing, so the row's geometry and inks are the rendered suites'.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { companionTarget, settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, mountEntry } = publishedEntrySeam('fabricate-published-kicker-heading-');
const LABEL = 'Standing';
const HINT = 'With the Ironvale Caravan';

const rowOf = (target) => target.querySelector('.fab-region-heading');
const kickerOf = (target) => target.querySelector('.fab-kicker');
const hintOf = (target) => target.querySelector('.fab-region-heading-hint');

describe('the published KickerHeading', () => {
  it('is published last, under any root, with three optional keys and rest', () => {
    const api = ui();
    assert.equal(api.components.at(-1), 'KickerHeading');
    const optional = { kind: 'data', required: false };
    assert.deepEqual(api.describe('KickerHeading'), {
      version: 1,
      props: { label: optional, hint: optional, tone: optional },
      rest: true,
      root: 'any',
      overlays: false,
    });
  });

  it('draws the kicker and its hint on one row in a companion’s own window', async () => {
    const target = companionTarget([]);
    const handle = ui().mount('KickerHeading', { target, props: { label: LABEL, hint: HINT } });
    await settle();
    assert.equal(target.children.length, 1, 'one row in target');
    assert.ok(rowOf(target) === target.firstElementChild, 'the row is the root');
    assert.equal(kickerOf(target).textContent, LABEL);
    assert.equal(kickerOf(target).tagName, 'SPAN', 'an inline kicker in the row');
    assert.equal(hintOf(target).textContent, HINT);
    handle.destroy();
    target.parentElement.remove();
  });

  it('draws a bare kicker without a hint, and the hint alone without a label', async () => {
    const bare = mountEntry('KickerHeading', { label: LABEL });
    const hintOnly = mountEntry('KickerHeading', { hint: HINT });
    await settle();
    assert.ok(!rowOf(bare.target), 'no row without a hint');
    assert.ok(kickerOf(bare.target) === bare.target.firstElementChild, 'the kicker is the root');
    assert.equal(kickerOf(bare.target).tagName, 'P');
    assert.ok(Boolean(rowOf(hintOnly.target)), 'the hint keeps its row');
    assert.ok(!kickerOf(hintOnly.target), 'no kicker without a label');
    bare.handle.destroy();
    hintOnly.handle.destroy();
  });

  it('draws nothing with neither a label nor a hint', async () => {
    const { target, handle } = mountEntry('KickerHeading', {});
    await settle();
    assert.equal(target.children.length, 0);
    handle.destroy();
  });

  it('forwards its tone to the kicker, in its row and bare', async () => {
    const row = mountEntry('KickerHeading', { label: LABEL, hint: HINT, tone: 'accent' });
    const bare = mountEntry('KickerHeading', { label: LABEL, tone: 'accent' });
    await settle();
    assert.ok(kickerOf(row.target).classList.contains('is-accent'));
    assert.ok(kickerOf(bare.target).classList.contains('is-accent'));
    row.handle.destroy();
    bare.handle.destroy();
  });

  it('lands a data key on the row, or on the bare kicker', async () => {
    const hook = { 'data-companion-summary': 'standing' };
    const row = mountEntry('KickerHeading', { label: LABEL, hint: HINT, ...hook });
    const bare = mountEntry('KickerHeading', { label: LABEL, ...hook });
    await settle();
    assert.equal(rowOf(row.target).dataset.companionSummary, hook['data-companion-summary']);
    assert.equal(kickerOf(bare.target).dataset.companionSummary, hook['data-companion-summary']);
    row.handle.destroy();
    bare.handle.destroy();
  });

  for (const [key, value] of [
    ['class', 'is-companion'],
    ['as', 'h3'],
  ]) {
    it(`refuses ${key}`, () => {
      assert.throws(() => mountEntry('KickerHeading', { label: LABEL, [key]: value }));
    });
  }

  it('redraws a new hint on the same row', async () => {
    const { target, handle } = mountEntry('KickerHeading', { label: LABEL, hint: HINT });
    await settle();
    const row = rowOf(target);
    const next = 'With the Saltmarsh Wardens';
    assert.equal(handle.update({ label: LABEL, hint: next }), true);
    await settle();
    assert.ok(rowOf(target) === row, 'the same row');
    assert.equal(hintOf(target).textContent, next);
    handle.destroy();
  });
});
