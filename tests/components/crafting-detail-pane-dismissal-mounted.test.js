/**
 * Closing the Crafting details pane on the mounted view: what Escape takes in order and whether
 * Foundry hears it, where focus lands, whose run summary shows, when the stacked layout scrolls to
 * the pane, and the selection a listing has lost.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { craftability, fakeCraftingStore, recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-crafting-pane-dismissal-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

const services = (store, selectedActorId = null) => ({
  crafting: store,
  craftingSources: null,
  actorBar: selectedActorId ? { selectedActorId } : null,
});
const settle = () => new Promise((done) => setTimeout(done, 0));
const ROW = ':scope [data-recipe-id="recipe-1"] button';
const SUMMARY = '[data-crafting-run-summary]';
// One craft's result, fresh for each test because its owner is remembered by object.
let outcome;

function escape(target, init = {}) {
  const event = new KeyboardEvent('keydown', {
    key: 'Escape',
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

/** A store that records what the view asks of it. */
function spied(overrides = {}) {
  const calls = { select: [], openSlot: [], craft: [] };
  const store = fakeCraftingStore({
    selectedIndex: 0,
    recipes: [recipe()],
    select: (id) => {
      calls.select.push(id);
    },
    openSlot: (id) => {
      calls.openSlot.push(id);
    },
    craft: async (started) => {
      calls.craft.push(started.id);
      return outcome;
    },
    ...overrides,
  });
  return { store, calls };
}

describe('Crafting details pane dismissal (mounted)', () => {
  let heard;
  const onWindowKey = () => {
    heard += 1;
  };
  before(harness.setup);
  beforeEach(() => {
    outcome = { success: true, results: [] };
  });
  after(harness.teardown);
  afterEach(() => {
    document.defaultView.removeEventListener('keydown', onWindowKey);
    harness.remount();
  });

  const start = async (store, selectedActorId = null) => {
    heard = 0;
    document.defaultView.addEventListener('keydown', onWindowKey);
    return harness.mount({ services: services(store, selectedActorId) });
  };

  describe('Escape', () => {
    it('closes the pane and keeps the key from Foundry, which would close the window', async () => {
      const { store, calls } = spied();
      const target = await start(store);
      const event = escape(target.querySelector(ROW));
      assert.deepEqual(calls.select, [null], 'the pane closed');
      assert.equal(event.defaultPrevented, true);
      assert.equal(heard, 0, 'no listener on the window heard it');
    });

    it('closes an open requirement first, and only then the pane', async () => {
      const { store, calls } = spied({ openSlotId: 'slot-a' });
      const target = await start(store);
      const event = escape(target.querySelector(ROW));
      assert.deepEqual(calls.openSlot, ['slot-a'], 'the open requirement is the one toggled shut');
      assert.deepEqual(calls.select, [], 'the pane stays');
      assert.equal(heard, 0, 'Foundry did not hear it');
      assert.equal(event.defaultPrevented, true);

      await harness.setProps({
        services: services(
          spied({
            openSlotId: null,
            select: (id) => {
              calls.select.push(id);
            },
          }).store
        ),
      });
      escape(target.querySelector(ROW));
      assert.deepEqual(calls.openSlot, ['slot-a'], 'the closed requirement is not opened again');
      assert.deepEqual(calls.select, [null], 'the next Escape closes the pane');
      assert.equal(heard, 0);
    });

    it('leaves the key to a search field holding text, and to an open popover', async () => {
      const { store, calls } = spied({ search: 'pot' });
      const target = await start(store);
      const input = target.querySelector(':scope .crafting-browser-search input');
      escape(input);
      assert.deepEqual(calls.select, [], 'search text takes the key first');
      assert.equal(heard, 1, 'and nothing stopped it');

      const opener = document.createElement('button');
      opener.setAttribute('aria-haspopup', 'listbox');
      opener.setAttribute('aria-expanded', 'true');
      target.querySelector(':scope .crafting-view-container').append(opener);
      escape(target.querySelector(ROW));
      assert.deepEqual(calls.select, [], 'an open popover takes it too');
      assert.equal(heard, 2);
    });

    it('leaves the key to a modal dialog, but not to a prompt standing elsewhere on the page', async () => {
      const { store, calls } = spied();
      const target = await start(store);
      const dialog = document.createElement('div');
      dialog.setAttribute('role', 'dialog');
      dialog.dataset.managerModalOverlay = '';
      document.body.append(dialog);
      try {
        escape(target.querySelector(ROW));
        assert.deepEqual(calls.select, []);
        delete dialog.dataset.managerModalOverlay;
        escape(target.querySelector(ROW));
        assert.deepEqual(calls.select, [null]);
      } finally {
        dialog.remove();
      }
    });

    it('closes from the row when the search is empty', async () => {
      const { store, calls } = spied({ search: '' });
      const target = await start(store);
      escape(target.querySelector(':scope .crafting-browser-search input'));
      assert.deepEqual(calls.select, [null]);
    });
  });

  describe('run summary owner', () => {
    const crafted = async (actor) => {
      const { store } = spied();
      const target = await start(store, actor);
      target.querySelector(':scope [data-recipe-header] [data-crafting-craft]').click();
      await settle();
      return target;
    };
    const later = (actor, extra = {}) =>
      harness.setProps({
        services: services(
          fakeCraftingStore({
            selectedIndex: 0,
            recipes: [recipe()],
            lastRollResult: { 'recipe-1': outcome },
            ...extra,
          }),
          actor
        ),
      });

    it('shows a summary to the character who crafted it and to nobody else', async () => {
      const target = await crafted('actor-a');
      await later('actor-a');
      assert.ok(target.querySelector(SUMMARY), 'the crafter sees it');
      await later('actor-b');
      assert.ok(target.querySelector(SUMMARY) === null, 'another character does not');
      await later('actor-a');
      assert.ok(target.querySelector(SUMMARY), 'it is back for the crafter, undismissed');
    });

    it("leaves a summary with its crafter when another character's craft is refused", async () => {
      const target = await crafted('actor-a');
      await later('actor-b', { craft: async () => null });
      target.querySelector(':scope [data-recipe-header] [data-crafting-craft]').click();
      await settle();
      assert.ok(target.querySelector(SUMMARY) === null, 'the refused craft takes nothing over');
      await later('actor-a');
      assert.ok(target.querySelector(SUMMARY), 'and the crafter keeps it');
    });

    it('shows none of it to another character on entering the tab again', async () => {
      await crafted('actor-a');
      harness.remount();
      const store = fakeCraftingStore({
        selectedIndex: 0,
        recipes: [recipe()],
        lastRollResult: { 'recipe-1': outcome },
      });
      const target = await harness.mount({ services: services(store, 'actor-b') });
      assert.ok(target.querySelector(SUMMARY) === null);
    });

    it('keeps a craft with the character who started it when another is chosen mid-craft', async () => {
      let land;
      const { store } = spied({
        craft: () =>
          new Promise((done) => {
            land = () => done(outcome);
          }),
      });
      const target = await start(store, 'actor-a');
      target.querySelector(':scope [data-recipe-header] [data-crafting-craft]').click();
      await later('actor-b');
      land();
      await settle();
      assert.ok(target.querySelector(SUMMARY) === null, 'it landed for actor-a');
      await later('actor-a');
      assert.ok(target.querySelector(SUMMARY));
    });

    it('names the recipe in the summary only when the header below does not', async () => {
      const target = await crafted(null);
      await later(null);
      assert.ok(target.querySelector(`:scope ${SUMMARY} .crafting-run-recipe`) === null);
      await harness.setProps({
        services: services(
          fakeCraftingStore({ recipes: [recipe()], lastRollResult: { 'recipe-1': outcome } })
        ),
      });
      assert.ok(
        target.querySelector(`:scope ${SUMMARY} .crafting-run-recipe`),
        'a summary-only pane names it'
      );
    });
  });

  describe('closing', () => {
    const pinned = async ({ inFlight = false } = {}) => {
      const { store } = spied();
      const target = await start(store);
      target.querySelector(':scope [data-recipe-header] [data-crafting-craft]').click();
      await settle();
      const base = { recipes: [recipe()], lastRollResult: { 'recipe-1': outcome } };
      const calls = { select: [] };
      const select = (id) => {
        calls.select.push(id);
      };
      await harness.setProps({
        services: services(
          fakeCraftingStore({ ...base, selectedIndex: 0, craftInFlight: inFlight, select })
        ),
      });
      return { target, base, calls };
    };

    it('dismisses a finished summary with the pane', async () => {
      const { target, base } = await pinned();
      target.querySelector(':scope [data-crafting-detail-close]').click();
      await harness.setProps({ services: services(fakeCraftingStore(base)) });
      assert.ok(target.querySelector(SUMMARY) === null);
    });

    it('keeps the summary of a craft still running, for when it lands with nothing selected', async () => {
      const { target, base } = await pinned({ inFlight: true });
      target.querySelector(':scope [data-crafting-detail-close]').click();
      await harness.setProps({
        services: services(fakeCraftingStore({ ...base, craftInFlight: true })),
      });
      assert.ok(target.querySelector(SUMMARY), 'it waits');
      await harness.setProps({ services: services(fakeCraftingStore(base)) });
      assert.ok(target.querySelector(SUMMARY), 'and shows with nothing selected');
      assert.ok(target.querySelector(':scope [data-recipe-header]') === null);
    });

    it('closes a pane that holds only the summary, and hands focus to the recipe row', async () => {
      const { target, base } = await pinned();
      await harness.setProps({ services: services(fakeCraftingStore(base)) });
      target.querySelector(':scope [data-crafting-detail-close]').click();
      await settle();
      assert.ok(
        target.querySelector(':scope [data-crafting-detail-pane]') === null,
        'the pane is gone'
      );
      assert.ok(
        target.querySelector(':scope [data-recipe-id="recipe-1"]').contains(document.activeElement)
      );
    });

    it('hands focus to the search field when the recipe has left the list', async () => {
      const { target } = await pinned();
      const store = fakeCraftingStore({
        recipes: [recipe({ id: 'recipe-2' })],
        lastRollResult: { 'recipe-1': outcome },
      });
      await harness.setProps({ services: services(store) });
      target.querySelector(`:scope ${SUMMARY} [data-crafting-run-dismiss]`).click();
      await settle();
      assert.ok(
        target.querySelector(':scope .crafting-browser-search input') === document.activeElement
      );
    });

    it('moves focus from a dismissed summary to the header Craft button', async () => {
      const { target } = await pinned();
      target.querySelector(`:scope ${SUMMARY} [data-crafting-run-dismiss]`).click();
      await settle();
      assert.ok(
        target.querySelector(':scope [data-recipe-header] [data-crafting-craft]') ===
          document.activeElement
      );
    });

    it('moves focus to the close button when the header offers no Craft button', async () => {
      const { target, base } = await pinned();
      const blocked = recipe({
        ingredientSets: [
          { id: 'set-a', label: 'A', craftability: craftability({ canCraft: false }) },
        ],
      });
      await harness.setProps({
        services: services(
          fakeCraftingStore({
            ...base,
            recipes: [blocked],
            selectedIndex: 0,
            selectedCraftability: craftability({ canCraft: false }),
          })
        ),
      });
      target.querySelector(`:scope ${SUMMARY} [data-crafting-run-dismiss]`).click();
      await settle();
      assert.ok(
        target.querySelector(':scope [data-crafting-detail-close]') === document.activeElement
      );
    });
  });

  describe('stacked layout', () => {
    let scrolls;
    let kept;
    const narrow = (target, width) =>
      Object.defineProperty(
        target.querySelector(':scope .crafting-view-container'),
        'clientWidth',
        {
          configurable: true,
          value: width,
        }
      );
    before(() => {
      kept = document.defaultView.Element.prototype.scrollIntoView;
    });
    after(() => {
      document.defaultView.Element.prototype.scrollIntoView = kept;
      delete document.defaultView.matchMedia;
    });
    afterEach(() => {
      delete document.defaultView.matchMedia;
    });
    const track = () => {
      scrolls = [];
      document.defaultView.Element.prototype.scrollIntoView = function scrollIntoView(options) {
        if (this.matches('[data-crafting-detail]')) scrolls.push(options?.behavior);
      };
    };
    const open = async (target, width) => {
      narrow(target, width);
      target.querySelector(':scope [data-recipe-id="recipe-2"] button').click();
      await harness.setProps({
        services: services(
          fakeCraftingStore({ selectedIndex: 1, recipes: [recipe(), recipe({ id: 'recipe-2' })] })
        ),
      });
      await settle();
    };
    const mountList = () =>
      start(fakeCraftingStore({ recipes: [recipe(), recipe({ id: 'recipe-2', name: 'Two' })] }));

    it('scrolls to a pane the player opens, and not on mounting one', async () => {
      track();
      await start(
        fakeCraftingStore({ selectedIndex: 0, recipes: [recipe(), recipe({ id: 'recipe-2' })] })
      );
      await settle();
      assert.deepEqual(scrolls, [], 'mounting with a selection does not scroll');
      harness.remount();
      await open(await mountList(), 900);
      assert.deepEqual(scrolls, ['smooth']);
    });

    it('scrolls at once under reduced motion', async () => {
      track();
      document.defaultView.matchMedia = () => ({ matches: true });
      const target = await mountList();
      await open(target, 900);
      assert.deepEqual(scrolls, ['auto']);
    });

    it('does not scroll when the list sits beside the pane', async () => {
      track();
      const target = await mountList();
      await open(target, 1400);
      assert.deepEqual(scrolls, []);
    });

    it('does not scroll when the chosen recipe is the one already selected', async () => {
      track();
      const recipes = [recipe(), recipe({ id: 'recipe-2' })];
      const target = await start(fakeCraftingStore({ selectedIndex: 0, recipes }));
      narrow(target, 900);
      target.querySelector(ROW).click();
      await harness.setProps({
        services: services(fakeCraftingStore({ selectedIndex: 0, recipes })),
      });
      await settle();
      assert.deepEqual(scrolls, []);
    });
  });

  describe('selection', () => {
    it('clears a selection the listing no longer holds', async () => {
      const { store, calls } = spied({ selectedRecipeId: 'recipe-gone', selectedRecipe: null });
      await start(store);
      await settle();
      assert.deepEqual(calls.select, [null]);
    });

    it('keeps a selection that a filter merely hides', async () => {
      const { store, calls } = spied({ visibleRecipes: [], pageItems: [] });
      await start(store);
      await settle();
      assert.deepEqual(calls.select, []);
    });

    it('keeps the selection a pinned summary belongs to', async () => {
      const { store, calls } = spied();
      const target = await start(store);
      target.querySelector(':scope [data-recipe-header] [data-crafting-craft]').click();
      await settle();
      const gone = fakeCraftingStore({
        recipes: [],
        selectedRecipeId: 'recipe-1',
        selectedRecipe: null,
        lastRollResult: { 'recipe-1': outcome },
        select: (id) => {
          calls.select.push(id);
        },
      });
      await harness.setProps({ services: services(gone) });
      await settle();
      assert.deepEqual(calls.select, [], 'the summary holds it');
      target.querySelector(`:scope ${SUMMARY} [data-crafting-run-dismiss]`).click();
      await settle();
      assert.deepEqual(calls.select, [null], 'dismissed, the lost selection goes');
    });
  });

  describe('pane label', () => {
    it('is a labelled region', async () => {
      const { store } = spied();
      const target = await start(store);
      const pane = target.querySelector(':scope [data-crafting-detail-pane]');
      assert.equal(pane.getAttribute('role'), 'region');
      assert.ok(pane.getAttribute('aria-label')?.includes('PaneLabel'));
    });
  });
});
