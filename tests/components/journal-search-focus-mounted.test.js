/** Opening the Journal from a recipe's history link puts focus in its search field, once. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { journalViewHarnessOptions } from '../helpers/journalViewHarnessOptions.js';
import { makeJournal, makeServices } from '../helpers/journalViewStore.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness(
  journalViewHarnessOptions(resolve(import.meta.dirname, '../..'), 'fabricate-journal-focus-')
);

const searchInput = (target) => target.querySelector(':scope [data-journal-search] input');
const focusedSearch = (target) =>
  Boolean(searchInput(target)) && target.ownerDocument.activeElement === searchInput(target);

describe('The Journal search field takes focus when a navigation asks for it', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it('focuses the search when asked, and clears the request', async () => {
    const { store } = makeJournal({});
    const services = { ...makeServices(store), journalSearchFocusPending: true };
    const target = await harness.mount({ services });
    flushSync();
    assert.equal(focusedSearch(target), true);
    assert.equal(services.journalSearchFocusPending, false);
  });

  it('leaves focus alone when nothing asked', async () => {
    const { store } = makeJournal({});
    const target = await harness.mount({ services: makeServices(store) });
    flushSync();
    assert.equal(focusedSearch(target), false);
  });
});
