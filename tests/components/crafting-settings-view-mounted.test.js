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
import { componentAstOf } from '../helpers/parsedSource.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const SECTION_PATH = 'src/ui/svelte/apps/manager/crafting-settings/CraftingSettingsSection.svelte';
const ROUTE_MODEL = 'src/ui/svelte/apps/manager/crafting-settings/craftingSettingsRoute.svelte.js';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-crafting-settings-',
  rawModules: [
    'src/systems/expressionReader.js',
    'src/utils/failureResultPolicy.js',
    'src/systems/normalize/checkEvaluation.js',
    'src/systems/iterative/counterRule.js',
    'src/systems/normalize/iterativeRecord.js',
    'src/systems/normalize/iterativeCounterRule.js',
    'src/systems/checkEvaluation.js',
    'src/utils/routedOutcomeKeywords.js',
    'src/utils/craftingCheckExpression.js',
    'src/ui/svelte/apps/manager/checks/checkRangeGaps.js',
    'src/systems/normalize/iterativeLibrary.js',
    'src/systems/normalize/iterativeRuleLists.js',
    'src/systems/normalize/iterativeCheck.js',
    'src/systems/normalize/iterativeSessionSupply.js',
    'src/systems/normalize/iterativeCircumstances.js',
    'src/systems/iterative/actionCategory.js',
    'src/systems/normalize/iterativeAdjustments.js',
    'src/systems/normalize/iterativeStartRules.js',
    'src/systems/normalize/everySessionEffects.js',
    'src/systems/normalize/workpieceStatuses.js',
    'src/systems/checkTarget.js',
    'src/ui/svelte/apps/manager/recipe/routedCheckFacts.js',
    'src/ui/svelte/apps/manager/checks/checksCopy.js',
    'src/ui/presenters/htmlEscape.js',
    'src/systems/salvageCheckUsability.js',
    'src/systems/resolutionModeAvailability.js',
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/apps/manager/resolutionModeOptions.js',
    'src/ui/svelte/apps/manager/craftingVisibilityModeOptions.js',
    'src/ui/svelte/apps/manager/crafting-settings/modeChangeWarning.js',
    'src/systems/manager/resolutionModeChange.js',
    'src/utils/fillPlaceholders.js',
    'src/utils/scalars.js',
    'src/ui/svelte/apps/manager/systemFeatureDefinitions.js',
    'src/ui/svelte/stores/multiStepDisableConfirm.js',
  ],
  runeModules: [ROUTE_MODEL],
  compiledModules: [
    'src/ui/svelte/apps/manager/crafting-settings/CraftingSettingsSection.svelte',
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/RadioCardGroup.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Notice.svelte',
    'src/ui/svelte/apps/manager/crafting-settings/ModeChangePanel.svelte',
    'src/ui/svelte/components/InfoStrip.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/ToggleCard.svelte',
    'src/ui/svelte/apps/manager/iterative/RoutedCheckStrip.svelte',
    'src/ui/svelte/apps/manager/crafting-settings/CraftingSettingsCheck.svelte',
    'src/ui/svelte/apps/manager/crafting-settings/CraftingSettingsFeatures.svelte',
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
  recipes = [],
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

/** A selector as written, for the one-class and class-child shapes the section's rules take. */
function selectorText(complex) {
  return complex.children
    .map(({ combinator, selectors }) => {
      const compound = selectors
        .map((part) => (part.type === 'ClassSelector' ? `.${part.name}` : part.name))
        .join('');
      return combinator ? `${combinator.name} ${compound}` : compound;
    })
    .join(' ');
}

/** The section's scoped `<style>` rule for one selector, as a property to value map. */
function sectionRule(selector) {
  const rule = componentAstOf(SECTION_PATH).css.children.find(
    (node) =>
      node.type === 'Rule' &&
      node.prelude.children.length === 1 &&
      selectorText(node.prelude.children[0]) === selector
  );
  assert.ok(rule, `the section's style block declares \`${selector}\``);
  return Object.fromEntries(
    rule.block.children.filter((c) => c.type === 'Declaration').map((c) => [c.property, c.value])
  );
}

describe('CraftingSettingsView (mounted)', () => {
  describe('the section type', () => {
    it('sets the heading in the serif at 14px, the glyph secondary at 12px and the intro at 11px', () => {
      const title = sectionRule('.crafting-settings-section-title');
      assert.equal(title['font-family'], 'var(--fab-font-serif)');
      assert.equal(title['font-size'], '0.875rem');
      const glyph = sectionRule('.crafting-settings-section-head > i');
      assert.equal(glyph.color, 'var(--fab-text-secondary)');
      assert.equal(glyph['font-size'], '0.75rem');
      const intro = sectionRule('.crafting-settings-section-intro');
      assert.equal(intro['font-size'], '0.6875rem');
      assert.equal(intro['line-height'], '1.5');
      assert.equal(sectionRule('.crafting-settings-section-heading').gap, 'var(--fab-space-1)');
    });

    it('wraps each heading and its intro in one box, apart from the section controls', async () => {
      const { root } = await mountSettings({});
      const sections = [...root.querySelectorAll('.crafting-settings-section')];
      assert.ok(sections.length > 0);
      for (const one of sections) {
        const box = one.querySelector(':scope > .crafting-settings-section-heading');
        assert.ok(box, 'the heading box is a direct child of the section');
        assert.ok(box.querySelector(':scope > .crafting-settings-section-head h3'));
      }
      const resolution = root.querySelector('[data-crafting-resolution-section]');
      assert.ok(
        resolution.querySelector(
          ':scope > .crafting-settings-section-heading > .crafting-settings-section-intro'
        ),
        'the intro sits in the heading box'
      );
    });
  });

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
        'Set once for the whole system. Every recipe in Mythwright resolves this way; recipes and steps can’t override it.'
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

    it('qualifies the restore line and leads with the deletion when a switch out deletes recipes', async () => {
      const { root } = await mountSettings({
        system: { resolutionMode: 'iterative' },
        summary: { ...SUMMARY, deleted: ['Etched Sword'] },
      });
      await press(root, 'simple');
      assert.ok(panel(root).textContent.includes('except for the recipes deleted below.'));
      const rows = [...root.querySelectorAll('[data-crafting-mode-change-row]')];
      assert.equal(rows[0].getAttribute('data-crafting-mode-change-row'), 'migrate');
      assert.ok(apply(root).classList.contains('is-danger'));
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

  it('routes a salvage press while salvage is on, and disables the group with a note while it is off', async () => {
    const withSalvage = await mountSettings({ system: { features: { salvage: true } } });
    assert.ok(!withSalvage.root.querySelector('[data-crafting-salvage-off]'), 'no note while on');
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
    const group = withoutSalvage.root.querySelector('[data-crafting-salvage-resolution-mode]');
    assert.ok(group, 'the salvage card still renders');
    assert.equal(group.disabled, true, 'its group is disabled');
    assert.equal(
      withoutSalvage.root.querySelector('[data-crafting-salvage-off]').textContent.trim(),
      'Salvage is off for this system. Turn it on in Features to choose a mode.'
    );
  });

  it('reads a system with no salvage key as salvage off, and a press on the group writes nothing', async () => {
    for (const features of [{}, { salvage: false }]) {
      const { root, calls } = await mountSettings({ system: { features } });
      assert.equal(root.querySelector('[data-crafting-salvage-resolution-mode]').disabled, true);
      assert.ok(root.querySelector('[data-crafting-salvage-off]'), 'the note reads');
      root.querySelector('[data-crafting-salvage-resolution-mode-option="routed"]').click();
      await flushRender();
      assert.deepEqual(
        calls.filter(([name]) => name === 'setSalvageResolutionMode'),
        [],
        'a disabled group forwards no mode'
      );
      harness.remount();
    }
  });

  describe('the Crafting check', () => {
    const ROUTED = {
      type: 'fixed',
      rollFormula: '1d20 + 3',
      fixedOutcomes: [
        { id: 'hit', name: 'Hit', success: true, start: 10 },
        { id: 'crit', name: 'Crit', success: true, start: 20 },
      ],
    };
    const OTHER_MODES = [
      'simple',
      'routedByIngredients',
      'routedByCheck',
      'progressive',
      'alchemy',
    ];
    const section = (root) => root.querySelector('[data-crafting-check-section]');
    const fact = (root, name) =>
      root.querySelector(`[data-iterative-check-fact="${name}"]`)?.textContent ?? '';

    it('is absent in the five other saved modes, and while Iterative is only staged', async () => {
      for (const mode of OTHER_MODES) {
        const { root } = await mountSettings({
          system: { resolutionMode: mode, craftingCheck: { routed: ROUTED } },
        });
        assert.ok(!section(root), `no check section under ${mode}`);
        if (mode === 'simple') {
          await press(root, 'iterative');
          assert.ok(panel(root), 'Iterative is staged');
          assert.ok(!section(root), 'a staged Iterative draws no check section');
        }
        harness.remount();
      }
    });

    it('draws the routed check’s facts after the salvage section in saved Iterative', async () => {
      const { root } = await mountSettings({
        system: { resolutionMode: 'iterative', craftingCheck: { routed: ROUTED } },
      });
      const sections = [...root.querySelectorAll('.crafting-settings-section')];
      const salvage = root.querySelector('[data-crafting-salvage-section]');
      assert.equal(sections.indexOf(section(root)), sections.indexOf(salvage) + 1);
      assert.ok(fact(root, 'formula').includes('1d20 + 3'), fact(root, 'formula'));
      assert.ok(fact(root, 'outcomes').includes('2 outcome tiers'), fact(root, 'outcomes'));
      assert.ok(fact(root, 'direction').includes('Higher is better'), fact(root, 'direction'));
      assert.ok(!root.querySelector('[data-crafting-check-missing]'));
      const strip = section(root).querySelector('[data-iterative-check-facts]');
      assert.ok(
        !strip.querySelector('.fabricate-info-strip-head'),
        'no kicker repeats the heading'
      );
      const named = root.querySelector(`[id="${strip.getAttribute('aria-labelledby')}"]`);
      assert.equal(named?.tagName, 'H3', 'the section heading names the strip');
      assert.equal(named.textContent.trim(), 'Crafting check');
      assert.equal(
        section(root).querySelector('.crafting-settings-section-intro').textContent.trim(),
        'One check for the whole system. Each action either rolls it or doesn’t.'
      );
    });

    it('reads Not set up with no usable roll', async () => {
      for (const routed of [null, { ...ROUTED, rollFormula: '  ' }]) {
        const { root } = await mountSettings({
          system: { resolutionMode: 'iterative', craftingCheck: { routed } },
        });
        assert.equal(
          root.querySelector('[data-crafting-check-missing]').textContent.trim(),
          'Not set up.'
        );
        assert.ok(!root.querySelector('[data-iterative-check-facts]'), 'no strip');
        harness.remount();
      }
    });

    it('stays drawn in saved Iterative while another mode is staged', async () => {
      const { root } = await mountSettings({
        system: { resolutionMode: 'iterative', craftingCheck: { routed: ROUTED } },
      });
      await press(root, 'simple');
      assert.ok(panel(root), 'Simple is staged');
      assert.ok(section(root), 'the saved routed check still reads');
      assert.ok(fact(root, 'formula').includes('1d20 + 3'), fact(root, 'formula'));
    });

    it('reads a count check with no roll formula, its direction and its single tier', async () => {
      const COUNT = {
        type: 'fixed',
        rollFormula: '',
        evaluation: { product: 'count', direction: 'under' },
        fixedOutcomes: [{ id: 'hit', name: 'Hit', success: true, start: 1 }],
      };
      const { root } = await mountSettings({
        system: { resolutionMode: 'iterative', craftingCheck: { routed: COUNT } },
      });
      assert.ok(!root.querySelector('[data-crafting-check-missing]'), 'a count check is set up');
      assert.equal(fact(root, 'formula').includes('—'), true, fact(root, 'formula'));
      assert.ok(fact(root, 'product').includes('Count successes'), fact(root, 'product'));
      assert.ok(fact(root, 'direction').includes('Lower is better'), fact(root, 'direction'));
      assert.ok(fact(root, 'outcomes').includes('1 outcome tier'), fact(root, 'outcomes'));
      assert.ok(!fact(root, 'outcomes').includes('tiers'), fact(root, 'outcomes'));
      const strip = root.querySelector('[data-iterative-check-facts]');
      assert.equal(strip.getAttribute('data-iterative-check-product'), 'count');
      assert.equal(strip.getAttribute('data-iterative-check-direction'), 'under');
    });

    it('reads a summed check as adding the dice, higher being better', async () => {
      const { root } = await mountSettings({
        system: { resolutionMode: 'iterative', craftingCheck: { routed: ROUTED } },
      });
      assert.ok(fact(root, 'product').includes('Add the dice'), fact(root, 'product'));
    });

    it('opens Checks and edits nothing', async () => {
      const { root, views, calls } = await mountSettings({
        system: { resolutionMode: 'iterative', craftingCheck: { routed: ROUTED } },
      });
      root.querySelector('[data-crafting-open-checks]').click();
      await flushRender();
      assert.deepEqual(views, ['checks']);
      assert.deepEqual(calls, []);
    });
  });

  describe('the Features', () => {
    const FEATURES = { multiStepRecipes: true, salvage: true, propertyMacros: false };
    const ALL_MODES = [
      'simple',
      'routedByIngredients',
      'routedByCheck',
      'progressive',
      'alchemy',
      'iterative',
    ];
    const LOCKED =
      'Locked off. Alchemy matches the ingredients of a single attempt to its outcome, so its recipes can’t have steps.';
    const PLAIN = 'Recipes can split work into steps, each with its own inputs and results.';
    const switchOf = (root, key) => root.querySelector(`[data-crafting-feature-${key}]`);
    const subOf = (root, key) =>
      switchOf(root, key)
        ?.closest('.fabricate-toggle-card')
        .querySelector('.manager-recipe-status-sub')
        .textContent.trim() ?? '';
    const toggles = (calls) => calls.filter(([name]) => name === 'toggleFeature');
    const steps = (count) => Array.from({ length: count }, (_, index) => ({ id: `s${index}` }));

    it('forwards each switch’s next state through toggleFeature', async () => {
      const { root, calls } = await mountSettings({ system: { features: FEATURES } });
      for (const key of ['multi-step-recipes', 'salvage', 'property-macros']) {
        switchOf(root, key).click();
      }
      await flushRender();
      assert.deepEqual(toggles(calls), [
        ['toggleFeature', 'multiStepRecipes', false],
        ['toggleFeature', 'salvage', false],
        ['toggleFeature', 'propertyMacros', true],
      ]);
      assert.equal(
        subOf(root, 'salvage'),
        'Let characters break components down into other components, using the salvage resolution mode above.'
      );
      assert.equal(
        subOf(root, 'property-macros'),
        'Let each recipe step run a script macro on every item it produces.'
      );
    });

    it('renders in every saved mode, and draws no switch for an absent key', async () => {
      for (const mode of ALL_MODES) {
        const { root } = await mountSettings({
          system: { resolutionMode: mode, features: { salvage: true } },
        });
        assert.ok(root.querySelector('[data-crafting-features-section]'), mode);
        assert.ok(switchOf(root, 'salvage'), `${mode} draws Salvage`);
        assert.ok(!switchOf(root, 'multi-step-recipes'), `${mode} has no Multi-step key`);
        assert.ok(!switchOf(root, 'property-macros'), `${mode} has no Property macros key`);
        harness.remount();
      }
    });

    it('ends the Property macros sub-line with the final counter values in saved Iterative only', async () => {
      const plain = 'Let each recipe step run a script macro on every item it produces.';
      const sub = (root) =>
        root.querySelector('[data-crafting-feature-property-macros-sub]').textContent.trim();
      for (const mode of ALL_MODES) {
        const { root } = await mountSettings({
          system: { resolutionMode: mode, features: FEATURES },
        });
        assert.equal(
          sub(root),
          mode === 'iterative'
            ? `${plain.slice(0, -1)}, using the step’s final counter values.`
            : plain,
          mode
        );
        harness.remount();
      }
      const { root } = await mountSettings({ system: { features: FEATURES } });
      await press(root, 'iterative');
      assert.equal(sub(root), plain, 'a staged Iterative keeps the shipped sub-line');
    });

    for (const saved of ['alchemy', 'cauldron']) {
      it(`locks Multi-step off under saved ${saved}, with or without a staged mode`, async () => {
        await assertLockedUnder(saved);
      });
    }

    /** The locked switch under `saved`, then under a staged Simple over it. */
    async function assertLockedUnder(saved) {
      const { root, calls } = await mountSettings({
        system: { resolutionMode: saved, features: FEATURES },
      });
      for (const staged of [false, true]) {
        if (staged) await press(root, 'simple');
        const multiStep = switchOf(root, 'multi-step-recipes');
        assert.equal(multiStep.disabled, false, 'never natively disabled, so it keeps focus');
        assert.equal(multiStep.getAttribute('aria-disabled'), 'true');
        assert.equal(multiStep.getAttribute('aria-pressed'), 'false');
        assert.ok(multiStep.classList.contains('is-disabled'), multiStep.className);
        assert.equal(subOf(root, 'multi-step-recipes'), LOCKED);
        const describedBy = multiStep.getAttribute('aria-describedby');
        assert.equal(root.querySelector(`[id="${describedBy}"]`)?.textContent.trim(), LOCKED);
        multiStep.click();
        await flushRender();
        assert.deepEqual(toggles(calls), [], `a click forwards nothing (staged: ${staged})`);
      }
      assert.ok(panel(root), 'the staged mode is still selected');
    }

    it('keeps the switch live with Alchemy staged over saved Simple, and the warning discloses it', async () => {
      const { root, calls } = await mountSettings({
        system: { resolutionMode: 'simple', features: FEATURES },
        summary: { ...SUMMARY, multiStepOff: true },
      });
      await press(root, 'alchemy');
      assert.ok(root.querySelector('[data-crafting-mode-change-row="multiStep"]'));
      const multiStep = switchOf(root, 'multi-step-recipes');
      assert.ok(!multiStep.hasAttribute('aria-disabled'), 'the switch stays live');
      assert.equal(multiStep.getAttribute('aria-pressed'), 'true');
      assert.equal(subOf(root, 'multi-step-recipes'), PLAIN);
      multiStep.click();
      await flushRender();
      assert.deepEqual(toggles(calls), [['toggleFeature', 'multiStepRecipes', false]]);
      assert.ok(panel(root), 'the toggle keeps the selection');
    });

    it('locks only Multi-step under saved alchemy: Salvage and Property macros stay live', async () => {
      const { root, calls } = await mountSettings({
        system: { resolutionMode: 'alchemy', features: FEATURES },
      });
      for (const key of ['salvage', 'property-macros']) {
        const live = switchOf(root, key);
        assert.ok(!live.hasAttribute('aria-disabled'), `${key} stays operable`);
        assert.ok(!live.classList.contains('is-disabled'), live.className);
        live.click();
      }
      await flushRender();
      assert.deepEqual(toggles(calls), [
        ['toggleFeature', 'salvage', false],
        ['toggleFeature', 'propertyMacros', true],
      ]);
      assert.equal(switchOf(root, 'salvage').getAttribute('aria-pressed'), 'true');
    });

    it('counts the recipes turning it off changes: two or more steps, or any steps in Iterative', async () => {
      const recipes = [
        { id: 'one', steps: steps(1) },
        { id: 'two', steps: steps(2) },
        { id: 'three', steps: steps(3) },
        { id: 'none', steps: [] },
        { id: 'bare' },
      ];
      const off = { ...FEATURES, multiStepRecipes: false };
      const sub = async (resolutionMode, list = recipes, features = off) => {
        const { root } = await mountSettings({
          system: { resolutionMode, features },
          recipes: list,
        });
        const line = subOf(root, 'multi-step-recipes');
        harness.remount();
        return line;
      };
      assert.equal(
        await sub('routedByCheck'),
        '2 recipes keep their steps but run as one combined step until this is turned back on.'
      );
      assert.equal(
        await sub('iterative'),
        '3 recipes keep their steps but can’t be started until this is turned back on.',
        'a one-step recipe counts in Iterative'
      );
      assert.equal(
        await sub('simple', recipes.slice(1, 2)),
        '1 recipe keeps its steps but runs as one combined step until this is turned back on.'
      );
      assert.equal(
        await sub('iterative', recipes.slice(0, 1)),
        '1 recipe keeps its steps but can’t be started until this is turned back on.'
      );
      assert.equal(await sub('simple', recipes.slice(0, 1)), PLAIN, 'one step is one step');
      // A projected row: its lazy detail-tier `steps` throws if read; the summary count serves.
      const row = { id: 'row', explicitStepCount: 2 };
      Object.defineProperty(row, 'steps', {
        get() {
          throw new Error('the detail tier was built');
        },
      });
      assert.equal(
        await sub('routedByCheck', [row]),
        '1 recipe keeps its steps but runs as one combined step until this is turned back on.'
      );
      assert.equal(await sub('simple', recipes, FEATURES), PLAIN, 'on');
    });
  });
});
