/**
 * Crafting Settings, mounted over its real route model and a store double: the six resolution
 * cards, the staged switch's warning and Save, the run block, and the visibility and salvage cards.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ROUTE_MODEL = 'src/ui/svelte/apps/manager/crafting-settings/craftingSettingsRoute.svelte.js';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-crafting-settings-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/apps/manager/resolutionModeOptions.js',
    'src/ui/svelte/apps/manager/craftingVisibilityModeOptions.js',
    'src/ui/svelte/apps/manager/crafting-settings/modeChangeWarning.js',
    'src/systems/manager/resolutionModeChange.js',
    'src/utils/fillPlaceholders.js',
  ],
  runeModules: [ROUTE_MODEL],
  compiledModules: [
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/RadioCardGroup.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Notice.svelte',
    'src/ui/svelte/apps/manager/crafting-settings/ModeChangePanel.svelte',
    'src/ui/svelte/apps/manager/CraftingSettingsView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/CraftingSettingsView.svelte',
});

const SUMMARY = Object.freeze({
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
function flushRender() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

let createCraftingSettingsRoute;
before(async () => {
  await harness.setup();
  ({ createCraftingSettingsRoute } = await harness.loadRuneModule(ROUTE_MODEL));
});
after(() => harness.teardown());
afterEach(() => harness.remount());

/**
 * The view over a live system and a store double. `resolutionModeResult(mode)` is what
 * `setResolutionMode` answers once `gate` settles; a `true` lands the mode in the system.
 */
async function mountSettings({
  system: overrides = {},
  counts = {},
  resolutionModeResult = () => true,
  lands = (answer) => answer === true,
  gate = null,
  summary = SUMMARY,
} = {}) {
  const live = new SvelteMap([
    [
      'system',
      {
        id: 'sys1',
        name: 'Mythwright',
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
  };
  const settings = createCraftingSettingsRoute({
    store: () => store,
    selectedSystem: () => live.get('system'),
    currentView: () => 'crafting-settings',
    viewState: () => live.get('system'),
    setView: (view) => {
      views.push(view);
    },
    text: (key, fallback) => fallback,
  });
  const root = await harness.mount({ selectedSystem: live.get('system'), settings });
  const sync = async () => {
    await flushRender();
    await harness.setProps({ selectedSystem: live.get('system') });
  };
  return { root, live, settings, store, calls, notified, views, runCounts, sync };
}

const card = (root, value) =>
  root.querySelector(`[data-crafting-resolution-mode-option="${value}"]`);
const radioOf = (root, value) => card(root, value).querySelector('input[type="radio"]');
const badgeOf = (root, value) =>
  card(root, value).querySelector('[data-radio-card-badge]')?.textContent.trim() ?? '';
const blockedOf = (root, value) =>
  card(root, value).querySelector('[data-crafting-mode-blocked]')?.textContent.trim() ?? '';
const panel = (root) => root.querySelector('[data-crafting-mode-change]');
const apply = (root) => root.querySelector('[data-crafting-mode-change-apply]');
const writes = (calls) => calls.filter(([name]) => name === 'setResolutionMode');

/** Save is readable but refused: `aria-disabled`, never `disabled`, described by `reason`. */
function assertUnavailable(button, reason) {
  assert.equal(button.disabled, false, 'never natively disabled, so it keeps focus');
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  assert.ok(button.classList.contains('is-unavailable'), button.className);
  const described = (button.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => button.ownerDocument.querySelector(`[id="${id}"]`)?.textContent ?? '');
  assert.ok(described.includes(reason), `described by "${reason}"`);
}

/** A pointer press on the card: its label, which checks and changes its radio. */
async function press(root, value) {
  card(root, value).click();
  flushSync();
  await flushRender();
}

describe('CraftingSettingsView (mounted)', () => {
  describe('the resolution cards', () => {
    it('offers the six modes, Iterative last, Current on the saved card only, and no aside', async () => {
      const { root } = await mountSettings();
      const values = [...root.querySelectorAll('[data-crafting-resolution-mode-option]')].map(
        (el) => el.getAttribute('data-crafting-resolution-mode-option')
      );
      assert.deepEqual(values, [
        'simple',
        'routedByIngredients',
        'routedByCheck',
        'progressive',
        'alchemy',
        'iterative',
      ]);
      assert.deepEqual(
        values.map((value) => badgeOf(root, value)),
        ['Current', '', '', '', '', '']
      );
      assert.ok(!root.querySelector('[data-crafting-settings-context]'), 'no context aside');
      assert.ok(!root.querySelector('[data-crafting-effect]'), 'no effect panel');
      assert.ok(!panel(root), 'no warning while nothing is staged');
      assert.equal(
        root
          .querySelector(
            ':scope [data-crafting-resolution-section] .crafting-settings-section-intro'
          )
          .textContent.trim(),
        "Set once for the whole system. Every recipe in Mythwright resolves this way; recipes and steps can't override it."
      );
      assert.ok(
        !root.querySelector(':scope [data-crafting-resolution-mode] .manager-resolution-mode-note'),
        'no hint'
      );
    });

    it('stages a pressed card as Selected beside Current, with the warning and no write', async () => {
      const { root, calls } = await mountSettings();
      await press(root, 'iterative');
      assert.equal(radioOf(root, 'iterative').checked, true);
      assert.deepEqual(
        [badgeOf(root, 'iterative'), badgeOf(root, 'simple')],
        ['Selected', 'Current']
      );
      assert.equal(panel(root).getAttribute('data-crafting-mode-change'), 'into');
      assert.ok(
        root.querySelector(
          ':scope [data-crafting-mode-change="into"] [data-crafting-mode-change-row="next"]'
        )
      );
      assert.equal(apply(root).textContent.trim(), 'Switch to Iterative');
      assert.deepEqual(writes(calls), []);
    });

    it('discards on Keep and focuses the saved radio, and on a press of the saved card', async () => {
      const { root, calls } = await mountSettings();
      await press(root, 'progressive');
      root.querySelector('[data-crafting-mode-change-keep]').click();
      await flushRender();
      assert.ok(!panel(root), 'Keep removes the warning');
      assert.equal(radioOf(root, 'simple').checked, true);
      assert.ok(document.activeElement === radioOf(root, 'simple'), 'focus is on the saved radio');

      await press(root, 'progressive');
      assert.ok(panel(root));
      await press(root, 'simple');
      assert.ok(!panel(root), 'pressing the saved card clears the selection');
      assert.equal(badgeOf(root, 'progressive'), '');
      assert.deepEqual(writes(calls), []);
    });

    it('saves the staged token once, disabling the group while it saves', async () => {
      let release;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      const { root, calls, sync } = await mountSettings({ gate });
      await press(root, 'progressive');
      apply(root).click();
      await flushRender();
      assert.equal(apply(root).getAttribute('aria-busy'), 'true');
      assert.equal(apply(root).textContent.trim(), 'Switching…');
      assert.equal(
        root.querySelector('[data-crafting-resolution-mode]').disabled,
        true,
        'the group is disabled'
      );
      await press(root, 'alchemy');
      apply(root).click();
      await flushRender();
      assert.deepEqual(
        writes(calls),
        [['setResolutionMode', 'progressive']],
        'one write, and the press forwarded nothing'
      );
      release();
      await sync();
      assert.ok(!panel(root), 'the saved switch clears the warning');
      assert.equal(badgeOf(root, 'progressive'), 'Current');
      assert.ok(
        document.activeElement === radioOf(root, 'progressive'),
        'a staying Save focuses the saved radio'
      );
    });

    it('opens Counters after a Save into Iterative', async () => {
      const { root, views } = await mountSettings();
      await press(root, 'iterative');
      apply(root).click();
      await flushRender();
      assert.deepEqual(views, ['iterative-counters']);
    });

    it('draws Save as danger while the switch deletes recipes', async () => {
      const { root } = await mountSettings({ summary: { ...SUMMARY, deleted: ['Iron Bar'] } });
      await press(root, 'progressive');
      assert.ok(apply(root).classList.contains('is-danger'), apply(root).className);
      assert.equal(
        root
          .querySelector('[data-crafting-mode-change-row="migrate"]')
          .textContent.replaceAll(/\s+/g, ' ')
          .trim(),
        '2 recipe(s) will be migrated to Progressive; 1 cannot be migrated and will be deleted: Iron Bar.'
      );
    });

    it('draws every authored name as text', async () => {
      const name = 'A & <b>B</b>';
      const { root } = await mountSettings({
        system: { name },
        summary: { ...SUMMARY, deleted: [name] },
      });
      await press(root, 'progressive');
      assert.ok(panel(root).textContent.includes(`Switch ${name} to Progressive?`));
      assert.ok(panel(root).textContent.includes(`deleted: ${name}.`));
      assert.equal(panel(root).querySelectorAll('b').length, 0, 'no authored markup is parsed');
    });
  });

  describe('the run block', () => {
    it('marks every other card in a saved Iterative system, and only Iterative elsewhere', async () => {
      const iterative = await mountSettings({
        system: { resolutionMode: 'iterative' },
        counts: { sys1: 2 },
      });
      for (const value of [
        'simple',
        'routedByIngredients',
        'routedByCheck',
        'progressive',
        'alchemy',
      ]) {
        assert.equal(
          blockedOf(iterative.root, value),
          'Blocked until the 2 workpieces in progress are finished or cancelled.',
          value
        );
      }
      assert.equal(blockedOf(iterative.root, 'iterative'), '');
      harness.remount();

      const plain = await mountSettings({
        system: { resolutionMode: 'routedByCheck' },
        counts: { sys1: 2 },
      });
      assert.equal(
        blockedOf(plain.root, 'iterative'),
        'Blocked until the 2 crafting runs in progress are finished or cancelled.'
      );
      assert.equal(plain.root.querySelectorAll('[data-crafting-mode-blocked]').length, 1);
    });

    it('marks none at zero or with another system’s runs', async () => {
      for (const counts of [{}, { sys1: 0 }, { other: 3 }]) {
        const { root } = await mountSettings({ system: { resolutionMode: 'iterative' }, counts });
        assert.equal(
          root.querySelectorAll('[data-crafting-mode-blocked]').length,
          0,
          JSON.stringify(counts)
        );
        harness.remount();
      }
    });

    it('states the singular', async () => {
      const { root } = await mountSettings({
        system: { resolutionMode: 'iterative' },
        counts: { sys1: 1 },
      });
      assert.equal(
        blockedOf(root, 'simple'),
        'Blocked until the workpiece in progress is finished or cancelled.'
      );
    });

    it('blocks a staged switch: the danger notice states the card’s sentence, Save is off and Keep works', async () => {
      const { root, calls } = await mountSettings({
        system: { resolutionMode: 'iterative' },
        counts: { sys1: 2 },
      });
      await press(root, 'simple');
      const notice = root.querySelector('[data-crafting-mode-change-blocked]');
      assert.ok(notice, 'the blocked notice renders');
      assert.ok(notice.classList.contains('is-danger'), notice.className);
      assert.strictEqual(notice.textContent.trim(), blockedOf(root, 'simple'));
      assertUnavailable(apply(root), blockedOf(root, 'simple'));
      apply(root).click();
      await flushRender();
      assert.deepEqual(writes(calls), [], 'an unavailable Save forwards nothing');
      root.querySelector('[data-crafting-mode-change-keep]').click();
      await flushRender();
      assert.ok(!panel(root));
    });

    it('keeps the selection and the focus on Save after a refusal, then blocks on a memo refresh', async () => {
      const { root, notified, runCounts, settings } = await mountSettings({
        system: { resolutionMode: 'routedByCheck' },
        resolutionModeResult: () => false,
      });
      await press(root, 'iterative');
      apply(root).focus();
      apply(root).click();
      await flushRender();
      assert.deepEqual(notified, ['refused iterative']);
      assert.deepEqual([settings.isDirty, settings.mode], [true, 'iterative']);
      assert.ok(panel(root), 'the warning stays');
      assert.ok(document.activeElement === apply(root), 'focus stays on Save');
      runCounts.set({ sys1: 1 });
      flushSync();
      await flushRender();
      assertUnavailable(apply(root), blockedOf(root, 'iterative'));
      assert.ok(document.activeElement === apply(root), 'the block keeps focus on Save');
      assert.ok(root.querySelector('[data-crafting-mode-change-blocked]'));
    });

    it('focuses the saved radio when a Save answers false after its write landed', async () => {
      const { root, settings } = await mountSettings({
        resolutionModeResult: () => false,
        lands: () => true,
      });
      await press(root, 'progressive');
      apply(root).focus();
      apply(root).click();
      await flushRender();
      assert.equal(settings.isDirty, false, 'the landed write clears the selection');
      assert.ok(!panel(root), 'the warning is gone');
      assert.ok(
        document.activeElement === radioOf(root, 'progressive'),
        'focus moves to the saved radio rather than the page'
      );
    });
  });

  describe('the panel', () => {
    it('is a status region on the accent card, with hidden icons and no head on shipped rows', async () => {
      const { root } = await mountSettings({ summary: { ...SUMMARY, deleted: ['Iron Bar'] } });
      await press(root, 'progressive');
      const warningCard = panel(root);
      assert.equal(warningCard.getAttribute('role'), 'status');
      assert.ok(warningCard.classList.contains('is-tone-accent'), warningCard.className);
      for (const icon of warningCard.querySelectorAll(
        ':scope [data-crafting-mode-change-row] > i'
      )) {
        assert.equal(icon.getAttribute('aria-hidden'), 'true');
      }
      assert.ok(
        !root.querySelector(':scope [data-crafting-mode-change-row="migrate"] strong'),
        'a shipped sentence has no bold head'
      );
    });

    it('draws Save primary, and not danger, unless the switch deletes recipes', async () => {
      const plain = await mountSettings();
      await press(plain.root, 'progressive');
      assert.ok(apply(plain.root).classList.contains('is-primary'), apply(plain.root).className);
      assert.ok(!apply(plain.root).classList.contains('is-danger'));
      harness.remount();
      const blocked = await mountSettings({
        system: { resolutionMode: 'iterative' },
        counts: { sys1: 2 },
      });
      await press(blocked.root, 'simple');
      assert.ok(!apply(blocked.root).classList.contains('is-danger'), 'a run row is not a delete');
    });

    it('badges the saved card positive and the staged card accent', async () => {
      const { root } = await mountSettings();
      await press(root, 'progressive');
      const chip = (value) => card(root, value).querySelector('[data-radio-card-badge]');
      assert.ok(chip('simple').classList.contains('is-positive'), chip('simple').className);
      assert.ok(chip('progressive').classList.contains('is-accent'), chip('progressive').className);
    });

    it('returns focus to Save after a refusal from a press that did not focus it', async () => {
      const { root } = await mountSettings({ resolutionModeResult: () => false });
      await press(root, 'progressive');
      assert.ok(document.activeElement !== apply(root));
      apply(root).click();
      await flushRender();
      assert.ok(document.activeElement === apply(root), 'focus is on Save');
    });
  });

  describe('the visibility card', () => {
    const activeVisibility = (root) =>
      root
        .querySelector(
          ':scope [data-crafting-visibility-mode] .manager-resolution-option.is-active'
        )
        ?.getAttribute('data-crafting-visibility-mode-option');
    const pressVisibility = async (root, value) => {
      root.querySelector(`[data-crafting-visibility-mode-option="${value}"]`).click();
      flushSync();
      await flushRender();
    };

    it('marks the system mode and offers the four modes', async () => {
      const { root } = await mountSettings({ system: { visibilityMode: 'item' } });
      const values = [...root.querySelectorAll('[data-crafting-visibility-mode-option]')].map(
        (el) => el.getAttribute('data-crafting-visibility-mode-option')
      );
      assert.deepEqual(values, ['global', 'restricted', 'item', 'knowledge']);
      assert.equal(activeVisibility(root), 'item');
    });

    it('writes the chosen mode at once, and keeps a later press drawn while an earlier save settles', async () => {
      const settles = [];
      const { root, calls, store } = await mountSettings();
      store.visibilityResult = () =>
        new Promise((resolve) => {
          settles.push(resolve);
        });
      await pressVisibility(root, 'global');
      assert.equal(activeVisibility(root), 'global', 'drawn chosen while its save is in flight');
      await pressVisibility(root, 'item');
      settles[0]();
      await flushRender();
      assert.equal(
        activeVisibility(root),
        'item',
        'the earlier save does not release the later press'
      );
      settles[1]();
      await flushRender();
      assert.equal(activeVisibility(root), 'knowledge', 'then the saved system, here unchanged');
      assert.deepEqual(
        calls.filter(([name]) => name === 'setVisibilityMode'),
        [
          ['setVisibilityMode', 'global'],
          ['setVisibilityMode', 'item'],
        ]
      );
    });

    it('relabels restricted as Manual with reveal wording in alchemy, storing `restricted`', async () => {
      const { root, calls } = await mountSettings({
        system: { resolutionMode: 'alchemy', visibilityMode: 'knowledge' },
      });
      const restricted = root.querySelector('[data-crafting-visibility-mode-option="restricted"]');
      assert.ok(restricted.textContent.includes('Manual'));
      assert.ok(!restricted.textContent.includes('Restricted'));
      assert.ok(
        root.querySelector('[data-crafting-visibility-mode]').textContent.includes('Access tab')
      );
      await pressVisibility(root, 'restricted');
      assert.deepEqual(
        calls.filter(([name]) => name === 'setVisibilityMode'),
        [['setVisibilityMode', 'restricted']]
      );
    });

    it('keeps the Restricted label outside alchemy', async () => {
      const { root } = await mountSettings({ system: { visibilityMode: 'restricted' } });
      const restricted = root.querySelector('[data-crafting-visibility-mode-option="restricted"]');
      assert.ok(restricted.textContent.includes('Restricted'));
      assert.ok(!restricted.textContent.includes('Manual'));
    });
  });

  it('shows the salvage card only when the salvage feature is enabled, and routes its press', async () => {
    const withSalvage = await mountSettings({ system: { features: { salvage: true } } });
    withSalvage.root
      .querySelector('[data-crafting-salvage-resolution-mode-option="routed"]')
      .click();
    await flushRender();
    assert.deepEqual(
      withSalvage.calls.filter(([name]) => name === 'setSalvageResolutionMode'),
      [['setSalvageResolutionMode', 'routed']]
    );
    harness.remount();

    const withoutSalvage = await mountSettings({ system: { features: { salvage: false } } });
    assert.ok(!withoutSalvage.root.querySelector('[data-crafting-salvage-resolution-mode]'));
  });
});
