/**
 * The published `PageHeader` on Fabricate's real Svelte runtime: its entry, the title at its
 * published default level and at each level it is given, the kicker, subtitle and actions host, the
 * trail and `identity` it refuses, and an `update` on the same root.
 * Limit: happy-dom lays out nothing, so the title's look is
 * `published-heading-levels-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { companionTarget, settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, mountEntry } = publishedEntrySeam('fabricate-published-page-header-');
const TITLE = 'Guild examination';

const titleOf = (target) =>
  target.querySelector('.fabricate-page-header').querySelector('.manager-title');

describe('the published PageHeader', () => {
  it('is published after TreeTable, rooted under a Fabricate window, with five keys', () => {
    const api = ui();
    assert.equal(api.components[api.components.indexOf('TreeTable') + 1], 'PageHeader');
    const optional = { kind: 'data', required: false };
    assert.deepEqual(api.describe('PageHeader'), {
      version: 1,
      props: {
        kicker: optional,
        title: { kind: 'data', required: true },
        subtitle: optional,
        headingLevel: optional,
        actions: { kind: 'slot', required: false },
      },
      rest: true,
      root: 'fabricate',
      overlays: false,
    });
  });

  it('draws the title as an h2 by default, the one header in target', async () => {
    const { target, handle } = mountEntry('PageHeader', { title: TITLE });
    await settle();
    assert.equal(target.children.length, 1, 'one element in target');
    assert.equal(target.firstElementChild.tagName, 'HEADER');
    assert.equal(titleOf(target).tagName, 'H2');
    assert.equal(titleOf(target).textContent, TITLE);
    assert.ok(!target.querySelector('nav'), 'no trail');
    handle.destroy();
  });

  for (const [level, tag] of [
    [1, 'H1'],
    [3, 'H3'],
    [6, 'H6'],
    [0, 'H2'],
    [7, 'H2'],
    [2.5, 'H2'],
    ['1', 'H2'],
    [null, 'H2'],
  ]) {
    it(`draws headingLevel ${JSON.stringify(level)} as an ${tag}, in the Fabricate ink`, async () => {
      const { target, handle } = mountEntry('PageHeader', { title: TITLE, headingLevel: level });
      await settle();
      assert.equal(titleOf(target).tagName, tag);
      assert.ok(titleOf(target).classList.contains('is-published'), 'the published title face');
      handle.destroy();
    });
  }

  it('draws the kicker before the title and the subtitle after it, its text as its tooltip', async () => {
    const props = { title: TITLE, kicker: 'Work for others', subtitle: 'Three stages' };
    const { target, handle } = mountEntry('PageHeader', props);
    await settle();
    const kicker = target.querySelector('[data-page-kicker]');
    const subtitle = target.querySelector('.manager-subtitle');
    assert.equal(kicker.textContent, props.kicker);
    assert.equal(subtitle.textContent, props.subtitle);
    assert.equal(subtitle.getAttribute('title'), props.subtitle);
    const order = [kicker, titleOf(target), subtitle];
    for (const [index, node] of order.slice(1).entries()) {
      const before = order[index];
      assert.ok(
        before.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING,
        'kicker, title, subtitle'
      );
    }
    handle.destroy();
  });

  it('hosts the actions slot in an action group after the heading block', async () => {
    const { target, handle } = mountEntry('PageHeader', { title: TITLE, actions: true });
    await settle();
    const host = handle.slot('actions');
    assert.ok(Boolean(host), 'the actions host');
    const group = host.closest('.fabricate-page-header-actions');
    assert.ok(group?.parentElement === target.querySelector('header'), 'in the header’s group');
    assert.ok(group.previousElementSibling.classList.contains('manager-heading'), 'after it');
    handle.destroy();
  });

  for (const [key, value] of [
    ['breadcrumbs', [{ label: 'World' }]],
    ['identity', true],
    ['class', 'is-companion'],
  ]) {
    it(`refuses ${key}`, () => {
      assert.throws(() => mountEntry('PageHeader', { title: TITLE, [key]: value }));
    });
  }

  it('refuses a mount with no title', () => {
    assert.throws(() => mountEntry('PageHeader', {}));
  });

  it('refuses a target with no Fabricate root', () => {
    const target = companionTarget([]);
    assert.throws(() => ui().mount('PageHeader', { target, props: { title: TITLE } }));
    target.parentElement.remove();
  });

  it('redraws a new level and title on the same root', async () => {
    const { target, handle } = mountEntry('PageHeader', { title: TITLE });
    await settle();
    const header = target.querySelector('header');
    assert.equal(handle.update({ title: 'Assay office', headingLevel: 3 }), true);
    await settle();
    assert.ok(target.querySelector('header') === header, 'the same root');
    assert.equal(titleOf(target).tagName, 'H3');
    assert.equal(titleOf(target).textContent, 'Assay office');
    handle.destroy();
  });

  it('lands a data key on the header', async () => {
    const { target, handle } = mountEntry('PageHeader', {
      title: TITLE,
      'data-companion-detail': 'exam',
    });
    await settle();
    assert.equal(target.querySelector('header').dataset.companionDetail, 'exam');
    handle.destroy();
  });
});
