/** Issue 2008 — the library's `<Well>`, the one container level below a card; issue 3212, its title. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { assertMatchesBaseline, normalizedMarkup } from '../helpers/markupBaseline.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const WELL_PATH = 'src/ui/svelte/components/Well.svelte';
const WELL_BASELINE = resolve(import.meta.dirname, '../fixtures/wellBaseline.json');

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-well-',
  compiledModules: [WELL_PATH, 'src/ui/svelte/components/Kicker.svelte'],
  componentPath: WELL_PATH,
});

const body = createRawSnippet(() => ({ render: () => '<p data-well-body="">Ingredients</p>' }));

describe('Well', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('renders its body in a plain element carrying the caller class and every rest attribute', async () => {
    const root = await harness.mount({
      class: 'is-caller',
      children: body,
      role: 'group',
      'aria-labelledby': 'title-id',
      'data-probe': '',
    });
    const well = root.querySelector('.fab-well');
    assert.equal(well.tagName, 'DIV', 'a well adds no landmark');
    assert.ok(well.classList.contains('is-caller'), 'the caller class is appended');
    assert.equal(well.getAttribute('role'), 'group');
    assert.equal(well.getAttribute('aria-labelledby'), 'title-id');
    assert.ok(well.hasAttribute('data-probe'));
    assert.equal(well.querySelector('[data-well-body]').textContent, 'Ingredients');
    assert.ok(!well.querySelector('.fab-kicker'), 'no kicker without a label');
  });

  it('draws its label as the head kicker and is named by it', async () => {
    const root = await harness.mount({ label: 'Ingredients', children: body });
    const well = root.querySelector('.fab-well');
    assert.equal(well.querySelector('.fab-kicker').textContent.trim(), 'Ingredients');
    assert.equal(well.getAttribute('role'), 'group');
    assert.equal(well.getAttribute('aria-label'), 'Ingredients');
  });

  it('renders every form a caller passes no title exactly as before the title', async () => {
    const forms = {
      plain: { children: body },
      labelled: { label: 'Ingredients', children: body },
      toned: { label: 'Shared', tone: 'info', children: body },
      named: { role: 'group', 'aria-label': 'This session', 'data-probe': '', children: body },
    };
    const found = {};
    for (const [form, props] of Object.entries(forms)) {
      found[form] = normalizedMarkup(await harness.mount(props));
      harness.remount();
    }
    assertMatchesBaseline(WELL_BASELINE, found);
  });

  it('draws a title as one plain line after the kicker, describing the well but never naming it', async () => {
    const root = await harness.mount({
      label: 'Ingredients',
      title: 'The step has ended',
      children: body,
    });
    const well = root.querySelector('.fab-well');
    const title = well.querySelector('.fab-well-title');
    assert.equal(title.tagName, 'DIV', 'not a heading');
    assert.equal(title.textContent, 'The step has ended');
    assert.ok(!title.hasAttribute('role') && !title.hasAttribute('aria-live'), 'not a live region');
    assert.ok(title.id, 'the title carries an id');
    assert.equal(well.getAttribute('aria-describedby'), title.id);
    assert.equal(well.getAttribute('aria-label'), 'Ingredients', 'the name stays the label');
    assert.equal(
      well.querySelector('.fab-well-label').nextElementSibling,
      title,
      'after the kicker'
    );
    assert.equal(
      title.nextElementSibling,
      well.querySelector('[data-well-body]'),
      'before the body'
    );
  });

  it('keeps a caller’s own name and description over the title’s', async () => {
    const root = await harness.mount({
      title: 'Tempering until Day 4',
      role: 'group',
      'aria-label': 'This session',
      'aria-describedby': 'caller-note',
      children: body,
    });
    const well = root.querySelector('.fab-well');
    assert.equal(well.getAttribute('aria-label'), 'This session');
    assert.equal(well.getAttribute('aria-describedby'), 'caller-note', 'the rest spread wins');
    assert.ok(!well.querySelector('.fab-kicker'), 'a title draws no kicker');
    assert.ok(well.firstElementChild.classList.contains('fab-well-title'), 'the title heads it');
  });
});

describe('Well flush', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('writes is-flush only for flush true', async () => {
    const flush = await harness.mount({ flush: true, children: body });
    assert.ok(flush.querySelector('.fab-well').classList.contains('is-flush'));
    harness.remount();
    const plain = await harness.mount({ children: body });
    assert.ok(!plain.querySelector('.fab-well').classList.contains('is-flush'));
  });
});
