/**
 * `SearchablePopover`'s query-aware `footerAction`, mounted under the app root's localizer context:
 * the row is offered by the query, is a focus stop in the list area, and a press either keeps the
 * panel and its query or closes it and returns focus to the trigger.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import {
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-footer-query-',
  rawModules: SEARCHABLE_POPOVER_RAW_MODULES,
  compiledModules: SEARCHABLE_POPOVER_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/components/SearchablePopover.svelte',
});

const CATALOGUE = [
  { id: 'anvil', label: 'Anvil' },
  { id: 'beaker', label: 'Beaker' },
];
const OFFER = '.fabricate-picker-footer-offer button';

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const panel = () => harness.target.ownerDocument.querySelector('.fabricate-picker-popover');
const search = () => panel().querySelector(':scope .manager-travel-popover-search input');
const offerButton = () => panel()?.querySelector(OFFER);
const trigger = () => harness.target.querySelector(':scope .fabricate-picker > button');

async function settle() {
  await tick();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}

async function typeQuery(text) {
  const field = search();
  field.value = text;
  field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
  await settle();
}

const TEMPLATE = 'Make {name}';
const NAMED = (name) => TEMPLATE.replace('{name}', name);

/** Mount a picker whose footer offers `TEMPLATE` for a query no catalogue label equals. */
async function mountOffering({ options = CATALOGUE, action = {}, props = {} } = {}) {
  const calls = [];
  await harness.mount({
    options,
    triggerLabel: 'Pick',
    panelLabel: 'Choose',
    footerAction: {
      template: TEMPLATE,
      offer: (query) => options.every((entry) => entry.label.toLowerCase() !== query.toLowerCase()),
      onActivate: (context) => {
        calls.push(context);
      },
      ...action,
    },
    ...props,
  });
  trigger().click();
  flushSync();
  await settle();
  return calls;
}

describe('`footerAction` query-aware form', () => {
  it('is offered by the query: hidden until typed, hidden while an entry matches, shown after', async () => {
    await mountOffering();
    assert.ok(!offerButton(), 'an empty query offers nothing');
    await typeQuery(' '.repeat(3));
    assert.equal(Boolean(offerButton()), false, 'and so does a blank one');
    await typeQuery('ANVIL');
    assert.ok(!offerButton(), 'an entry matching in any case is not offered again');
    await typeQuery('  Cauldron ');
    assert.equal(
      offerButton().textContent.trim(),
      NAMED('Cauldron'),
      '{name} is the trimmed query'
    );
    assert.equal(offerButton().getAttribute('title'), NAMED('Cauldron'));
    await typeQuery('anvil');
    assert.ok(!offerButton(), 'the row leaves again as the query matches');
  });

  it('is a focus stop in the list area, ahead of the key-hint row', async () => {
    await mountOffering({ props: { keyHints: true } });
    await typeQuery('Cauldron');
    const button = offerButton();
    assert.equal(button.getAttribute('data-keyboard-focus'), 'true');
    assert.notEqual(button.tabIndex, -1, 'it takes Tab');
    assert.ok(
      button.compareDocumentPosition(panel().querySelector('[data-popover-key-hints]')) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      'it sits above the hint row'
    );
    assert.ok(
      !panel().querySelector(':scope [data-popover-key-hints] button'),
      'and is not its action'
    );
  });

  it('names the row by what `offer` returns when it returns a string', async () => {
    await mountOffering({ action: { offer: (query) => query.toLowerCase().replace(/^#/u, '') } });
    await typeQuery('#Brine');
    assert.equal(offerButton().textContent.trim(), NAMED('brine'));
  });

  it('with `keepOpen`, a press keeps the panel and its query and returns focus to the query', async () => {
    const calls = await mountOffering({ action: { keepOpen: true } });
    await typeQuery(' Cauldron ');
    offerButton().focus();
    offerButton().click();
    await settle();
    assert.equal(calls.length, 1);
    const [context] = calls;
    assert.equal(context.query, 'Cauldron', 'the handler receives the trimmed query');
    assert.equal(typeof context.close, 'function');
    assert.equal(typeof context.focusSearch, 'function');
    assert.ok(panel(), 'the panel stays open');
    assert.equal(search().value, ' Cauldron ', 'with its query');
    assert.ok(search().ownerDocument.activeElement === search(), 'and focus is in the query');
  });

  it('without `keepOpen`, a press closes the panel and returns focus to the trigger', async () => {
    const calls = await mountOffering();
    await typeQuery('Cauldron');
    offerButton().click();
    await settle();
    assert.equal(calls.length, 1, 'the handler ran once');
    assert.ok(!panel(), 'the panel closed');
    assert.ok(trigger().ownerDocument.activeElement === trigger(), 'focus returned to the trigger');
  });

  it('is offered, and acts, over an empty catalogue: the first entry a system makes', async () => {
    const calls = await mountOffering({ options: [] });
    await typeQuery('First');
    assert.equal(offerButton().textContent.trim(), NAMED('First'));
    offerButton().click();
    await settle();
    assert.deepEqual(
      calls.map(({ query }) => query),
      ['First']
    );
    assert.ok(!panel(), 'and the panel closed');
  });

  it('a disabled offer is drawn disabled, and a press does nothing', async () => {
    const calls = await mountOffering({ action: { disabled: true } });
    await typeQuery('Cauldron');
    const button = offerButton();
    assert.ok(button.disabled, 'the offered button is disabled');
    button.click();
    await settle();
    assert.equal(calls.length, 0);
  });
});
