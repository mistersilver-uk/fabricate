/** Crafting Settings mounted over its real route model and a store double, shared by its mounted suites. */
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

export const SYSTEM_NAME = 'Mythwright';

export const SUMMARY = Object.freeze({
  migrated: 2,
  deleted: [],
  droppedIngredientSets: [],
  droppedFailureSets: [],
  inertTierLinks: 0,
  needsSetup: 2,
  inertLibrary: { counters: 2, actions: 1 },
  incompleteAfter: 0,
  multiStepOff: false,
});

// Let Svelte's scheduler flush DOM updates triggered by an (async) event handler.
export function flushRender() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * The view over a live system and a store double. `resolutionModeResult(mode)` is what
 * `setResolutionMode` answers once `gate` settles; a `true` lands the mode in the system.
 */
export const craftingSettingsMounter =
  (harness, createCraftingSettingsRoute) =>
  async ({
    system: overrides = {},
    counts = {},
    resolutionModeResult = () => true,
    lands = (answer) => answer === true,
    gate = null,
    summary = SUMMARY,
    recipes = [],
  } = {}) => {
    const live = new SvelteMap([
      [
        'system',
        {
          id: 'sys1',
          name: SYSTEM_NAME,
          resolutionMode: 'simple',
          salvageResolutionMode: 'progressive',
          visibilityMode: 'knowledge',
          features: { salvage: true },
          ...overrides,
        },
      ],
    ]);
    const runCounts = writable(counts);
    const calls = [];
    const notified = [];
    const views = [];
    const store = {
      iterative: { activeRunCounts: { subscribe: runCounts.subscribe } },
      previewResolutionModeChange: (toMode) => {
        const system = live.get('system');
        if (toMode === system.resolutionMode) return null;
        return { fromMode: system.resolutionMode, toMode, systemName: system.name, summary };
      },
      setResolutionMode: async (mode) => {
        calls.push(['setResolutionMode', mode]);
        if (gate) await gate;
        const answer = resolutionModeResult(mode);
        if (lands(answer)) live.set('system', { ...live.get('system'), resolutionMode: mode });
        if (answer !== true) notified.push(`refused ${mode}`);
        return answer;
      },
      setVisibilityMode: (mode) => {
        calls.push(['setVisibilityMode', mode]);
        return store.visibilityResult?.(mode);
      },
      setSalvageResolutionMode: (mode) => {
        calls.push(['setSalvageResolutionMode', mode]);
        return true;
      },
      toggleFeature: (key, next) => {
        calls.push(['toggleFeature', key, next]);
        return true;
      },
    };
    const settings = createCraftingSettingsRoute({
      store: () => store,
      selectedSystem: () => live.get('system'),
      currentView: () => 'crafting-settings',
      viewState: () => ({ selectedSystem: live.get('system'), recipes }),
      setView: (view) => {
        views.push(view);
      },
      text: (key, fallback) => {
        const translated = game.i18n.localize(key);
        return translated && translated !== key ? translated : fallback;
      },
    });
    const root = await harness.mount({ selectedSystem: live.get('system'), settings });
    const sync = async () => {
      await flushRender();
      await harness.setProps({ selectedSystem: live.get('system') });
    };
    return { root, live, settings, store, calls, notified, views, runCounts, sync };
  };
