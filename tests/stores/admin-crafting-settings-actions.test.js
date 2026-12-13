/**
 * The resolution-mode surface Crafting Settings reads: `setResolutionMode`'s outcomes and refresh
 * rule with no dialog, the `previewResolutionModeChange` dry run, and the staged switch's route-exit
 * prompt.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { writable } from 'svelte/store';

import { modeChangeRunsMessage } from '../../src/systems/manager/resolutionModeChange.js';
import { summarizeModeChange } from '../../src/systems/migrateRecipeForModeChange.js';
import { createCraftingSettingsActions } from '../../src/ui/svelte/stores/adminCraftingSettingsActions.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';
import { installFoundryUtilsEnv } from '../helpers/foundryEnv.js';
import { createKeyedI18n, installKeyedI18n, localized } from '../helpers/localizedCopy.js';

// A dry run out of `iterative` builds each recipe as a model, which reads `foundry.utils` and `game`.
let restoreI18n;
before(() => {
  installFoundryUtilsEnv();
  Object.assign(globalThis, { game: globalThis.game ?? {} });
  restoreI18n = installKeyedI18n();
});
after(() => restoreI18n());

const RECIPES = [{ id: 'r1', name: 'Blade', craftingSystemId: 'sys1', ingredientSets: [] }];
const FOREIGN = { id: 'r9', name: 'Foreign', craftingSystemId: 'other', ingredientSets: [] };

/** The actions over one `fromMode` system, counting every confirm, write, refresh and error. */
function harness({ fromMode = 'simple', update = async () => {}, systemId = 'sys1' } = {}) {
  const calls = { confirm: 0, update: [], refresh: 0, errors: [], discard: [] };
  const system = { id: 'sys1', name: 'Forge', resolutionMode: fromMode, features: {} };
  const services = {
    getCraftingSystemManager: () => ({
      getSystem: (id) => (id === system.id ? system : null),
      updateSystem: async (id, updates) => {
        calls.update.push([id, updates]);
        await update();
      },
    }),
    getRecipeManager: () => ({
      getRecipes: (filter) =>
        [...RECIPES, FOREIGN].filter(
          (recipe) =>
            !filter?.craftingSystemId || recipe.craftingSystemId === filter.craftingSystemId
        ),
    }),
    localize: () => '',
    confirmDialog: async () => {
      calls.confirm += 1;
      return false;
    },
    notify: {
      error: (message) => {
        calls.errors.push(message);
      },
    },
  };
  const actions = createCraftingSettingsActions({
    services,
    selectedSystemId: writable(systemId),
    refresh: async () => {
      calls.refresh += 1;
    },
    confirmDiscardDirty: async (...args) => {
      calls.discard.push(args);
      return 'save';
    },
  });
  return { actions, calls, system };
}

const refusalOf = (count, direction) =>
  Object.assign(new Error(modeChangeRunsMessage({ count, direction })), {
    reason: 'modeChangeRunsActive',
    count,
    direction,
  });

describe('setResolutionMode', () => {
  it('writes and refreshes nothing for the saved mode or an unknown token', async () => {
    const saved = harness({ fromMode: 'iterative' });
    assert.equal(await saved.actions.setResolutionMode('iterative'), true);
    const unknown = harness();
    assert.equal(await unknown.actions.setResolutionMode('bogus'), false);
    for (const [label, { calls }] of [
      ['saved', saved],
      ['unknown', unknown],
    ]) {
      assert.deepEqual(
        [calls.confirm, calls.update.length, calls.refresh, calls.errors.length],
        [0, 0, 0, 0],
        label
      );
    }
  });

  const BLOCKED = 'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.Blocked';
  const SENTENCES = [
    ['simple', 'out', 1, () => localized(`${BLOCKED}OutOne`)],
    ['simple', 'out', 2, () => localized(`${BLOCKED}OutMany`, { count: 2 })],
    ['iterative', 'into', 1, () => localized(`${BLOCKED}IntoOne`)],
    ['iterative', 'into', 2, () => localized(`${BLOCKED}IntoMany`, { count: 2 })],
  ];
  for (const [toMode, direction, count, sentenceOf] of SENTENCES) {
    it(`notifies a ${direction} refusal at ${count} run(s) once, refreshes once and answers false`, async () => {
      const fromMode = direction === 'out' ? 'iterative' : 'routedByCheck';
      const { actions, calls } = harness({
        fromMode,
        update: async () => {
          throw refusalOf(count, direction);
        },
      });
      assert.equal(await actions.setResolutionMode(toMode), false);
      assert.deepEqual(calls.errors, [sentenceOf()]);
      assert.equal(calls.refresh, 1);
      assert.deepEqual(calls.update, [['sys1', { resolutionMode: toMode }]]);
      assert.equal(calls.confirm, 0, 'no dialog opens');
    });
  }

  it('notifies any other failure, a throw after the system write included, and refreshes once', async () => {
    const { actions, calls, system } = harness({
      update: async () => {
        system.resolutionMode = 'iterative';
        throw new Error('Recipe migration failed for Blade');
      },
    });
    assert.equal(await actions.setResolutionMode('iterative'), false);
    assert.deepEqual(calls.errors, ['Recipe migration failed for Blade']);
    assert.equal(calls.refresh, 1, 'the landed system write is republished');
  });

  it('answers true after one write and one refresh on success, opening no dialog', async () => {
    const { actions, calls } = harness();
    assert.equal(await actions.setResolutionMode('iterative'), true);
    assert.deepEqual(
      [calls.confirm, calls.update, calls.refresh, calls.errors],
      [0, [['sys1', { resolutionMode: 'iterative' }]], 1, []]
    );
  });
});

describe('previewResolutionModeChange', () => {
  it('is null without a system, for the saved mode and for an unknown token', () => {
    assert.equal(harness({ systemId: '' }).actions.previewResolutionModeChange('iterative'), null);
    assert.equal(
      harness({ systemId: 'gone' }).actions.previewResolutionModeChange('iterative'),
      null
    );
    assert.equal(harness().actions.previewResolutionModeChange('simple'), null);
    assert.equal(harness().actions.previewResolutionModeChange('bogus'), null);
  });

  it('answers the four fields, its summary the migration dry run', () => {
    const { actions, system, calls } = harness();
    assert.deepEqual(actions.previewResolutionModeChange('iterative'), {
      fromMode: 'simple',
      toMode: 'iterative',
      systemName: 'Forge',
      summary: summarizeModeChange(RECIPES, 'simple', 'iterative', system),
    });
    assert.deepEqual([calls.confirm, calls.update.length, calls.refresh], [0, 0, 0]);
  });
});

const MANAGER = 'FABRICATE.Admin.Manager';
const CONTENT_KEY = 'FABRICATE.Admin.Manager.Crafting.Settings.DiscardDirtyContent';

describe('confirmDiscardDirtyResolutionModeDraft', () => {
  it('asks the shared prompt with its own content and the mode, and answers its choice', async () => {
    const { actions, calls } = harness();
    assert.equal(await actions.confirmDiscardDirtyResolutionModeDraft('Iterative'), 'save');
    assert.equal(calls.discard.length, 1);
    const [key, fallback, data] = calls.discard[0];
    assert.equal(key, CONTENT_KEY);
    assert.deepEqual(data, { mode: 'Iterative' });
    assert.ok(fallback.includes('{mode}'), 'the fallback carries the mode slot');
  });
});

describe('the store discard prompt for a staged mode switch', () => {
  /** The store's prompt over a dialog answering `answer`, with the dialog it was shown. */
  async function promptAnswering(answer) {
    const shown = [];
    const services = createServices(makeSystem(), [], [], {
      localize: createKeyedI18n({ fillSlots: true }).localize,
      choiceDialog: async (options) => {
        shown.push(options);
        return answer;
      },
    });
    const result =
      await createAdminStore(services).confirmDiscardDirtyResolutionModeDraft('Iterative');
    return { result, shown };
  }

  it('shows its content with the mode, and answers save, discard or cancel', async () => {
    for (const answer of ['save', 'discard', 'cancel']) {
      const { result, shown } = await promptAnswering(answer);
      assert.equal(result, answer);
      assert.equal(shown.length, 1);
      assert.equal(shown[0].content, `<p>${localized(CONTENT_KEY, { mode: 'Iterative' })}</p>`);
      assert.deepEqual(
        shown[0].choices.map((choice) => choice.action),
        ['save', 'discard', 'cancel']
      );
      assert.equal(shown[0].title, localized(`${MANAGER}.NavigationDirty.Title`));
      assert.deepEqual(
        shown[0].choices.map((choice) => choice.label),
        ['Save', 'Discard', 'Cancel'].map((name) => localized(`${MANAGER}.NavigationDirty.${name}`))
      );
    }
    assert.equal((await promptAnswering(null)).result, 'cancel', 'a dismissed dialog cancels');
  });

  it('words the two-way confirm by key when no three-way dialog exists, discarding only on yes', async () => {
    for (const [confirmed, expected] of [
      [true, 'discard'],
      [false, 'cancel'],
    ]) {
      const shown = [];
      const services = createServices(makeSystem(), [], [], {
        localize: createKeyedI18n({ fillSlots: true }).localize,
        confirmDialog: async (options) => {
          shown.push(options);
          return confirmed;
        },
      });
      const result =
        await createAdminStore(services).confirmDiscardDirtyResolutionModeDraft('Iterative');
      assert.equal(result, expected);
      const [{ title, content, yes, no }] = shown;
      assert.equal(title, localized(`${MANAGER}.DiscardDirtyTitle`));
      assert.equal(content, `<p>${localized(CONTENT_KEY, { mode: 'Iterative' })}</p>`);
      assert.equal(yes.label, localized(`${MANAGER}.DiscardDirtyConfirm`));
      assert.equal(no.label, localized(`${MANAGER}.DiscardDirtyCancel`));
    }
  });
});

describe('QE gap tests (A3)', () => {
  it('setResolutionMode answers false with no write, confirm or refresh without a selected system', async () => {
    for (const systemId of ['', 'gone']) {
      const { actions, calls } = harness({ systemId });
      assert.equal(await actions.setResolutionMode('iterative'), false, systemId);
      assert.deepEqual(
        [calls.confirm, calls.update.length, calls.refresh, calls.errors.length],
        [0, 0, 0, 0],
        systemId
      );
    }
  });

  it('notifies the fallback sentence for a failure with no message', async () => {
    // The fallback is hardcoded English (no key yet): one non-empty sentence for every shape.
    const notified = [];
    for (const thrown of [{ message: '' }, {}]) {
      const { actions, calls } = harness({
        update: async () => {
          throw thrown;
        },
      });
      assert.equal(await actions.setResolutionMode('iterative'), false);
      assert.equal(calls.errors.length, 1);
      notified.push(calls.errors[0]);
      assert.equal(calls.refresh, 1);
    }
    assert.ok(notified[0] && notified[0] === notified[1], `one fallback: ${notified}`);
  });

  it('previews only the selected system recipes', () => {
    const { actions, system } = harness();
    assert.deepEqual(
      actions.previewResolutionModeChange('iterative').summary,
      summarizeModeChange(RECIPES, 'simple', 'iterative', system)
    );
  });

  it('trims the token, falls back to simple for a blank one, and reads a system with no saved mode as simple', () => {
    const iterative = harness({ fromMode: 'iterative' });
    assert.equal(iterative.actions.previewResolutionModeChange(' iterative '), null);
    assert.equal(iterative.actions.previewResolutionModeChange('')?.toMode, 'simple');
    const bare = harness();
    bare.system.resolutionMode = undefined;
    assert.equal(bare.actions.previewResolutionModeChange('iterative')?.fromMode, 'simple');
    assert.equal(
      harness().actions.previewResolutionModeChange(' routedByCheck ')?.toMode,
      'routedByCheck'
    );
  });
});
