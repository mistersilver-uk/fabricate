/**
 * Checks › Gathering under a stored system mode, mounted: Simple's read-only roll section with its
 * locked-off switch, the callout's link to Gathering settings, the blocking off pane and a rail
 * that agrees with it, and a stored d100 whose check is off. With no stored mode, as before.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { gatheringActivation } from '../../src/ui/svelte/apps/manager/checks/gatheringCheckActivation.js';
import {
  CHECKS_TREE_COMPILED_MODULES,
  CHECKS_TREE_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-checks-gathering-mode-',
  rawModules: [
    ...CHECKS_TREE_RAW_MODULES,
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/model/macroReference.js',
  ],
  compiledModules: [
    ...CHECKS_TREE_COMPILED_MODULES,
    'src/ui/svelte/components/ItemDropZone.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/apps/manager/checks/CheckDcMacroCard.svelte',
    'src/ui/svelte/apps/manager/checks/CheckNameCard.svelte',
    'src/ui/svelte/apps/manager/checks/CheckDifficultyCard.svelte',
    'src/ui/svelte/apps/manager/checks/CheckFormulaFields.svelte',
    'src/ui/svelte/apps/manager/checks/CheckRecipeTiers.svelte',
    'src/ui/svelte/apps/manager/checks/CheckTriggers.svelte',
    'src/ui/svelte/apps/manager/checks/CraftingCheckEditor.svelte',
    'src/ui/svelte/apps/manager/checks/SimpleCraftingCheckEditor.svelte',
    'src/ui/svelte/apps/manager/checks/ProgressiveCraftingCheckEditor.svelte',
    'src/ui/svelte/apps/manager/checks/CheckAwardMode.svelte',
    'src/ui/svelte/apps/manager/checks/CheckModeCallout.svelte',
    'src/ui/svelte/apps/manager/checks/ChecksView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/ChecksView.svelte',
});

const G = 'FABRICATE.Admin.Manager.Checks.Gathering.';
let restoreI18n;

/** Mount Checks › Gathering in `mode`, its check `active`, stored on the system when `fromSystem`. */
async function mountGathering({ mode, active = true, stored = active, fromSystem }) {
  const opened = [];
  const target = await harness.mount({
    activity: 'gathering',
    resolutionMode: 'simple',
    features: { salvage: true, gathering: true },
    gatheringResolutionMode: mode,
    activation: { gathering: gatheringActivation({ mode, active, stored, fromSystem }) },
    onOpenGatheringSettings: () => {
      opened.push('settings');
    },
    onToggleCheckActive: (...args) => {
      opened.push(args);
    },
  });
  const find = (selector) => target.querySelector(selector);
  const textOf = (selector) => find(selector)?.textContent.trim() ?? null;
  return { target, find, textOf, opened };
}

describe('Checks › Gathering under a stored system mode', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('shows Simple as a read-only no-roll section, its switch locked off', async () => {
    const { find, textOf } = await mountGathering({
      mode: 'simple',
      active: false,
      fromSystem: true,
    });
    const section = find('[data-gathering-readonly="simple"]');
    assert.ok(section, 'the read-only section');
    assert.ok(find('[data-gathering-percentile]') === null, 'not the d100 section');
    assert.ok(find('[data-checks-off]') === null, 'not the off pane, which offers a turn-on');
    for (const key of ['SimpleTitle', 'SimpleLead', 'SimpleHint']) {
      assert.ok(section.textContent.includes(localized(`${G}${key}`)), key);
    }
    assert.ok(find('[data-checks-mode-callout="gathering:simple"]'));
    assert.equal(find('[data-checks-active-locked]')?.dataset.checksActiveLocked, 'off');
    assert.equal(textOf('[data-checks-active-required]'), localized(`${G}SwitchOffSimple`));
    const rows = [...find('[data-checks-digest]').querySelectorAll('[data-checks-digest-row]')];
    assert.deepEqual(
      rows.map((row) => [row.dataset.checksDigestRow, row.textContent.trim()]),
      [['off', localized(`${G}SimpleDigest`)]],
      'the digest says there is no roll, and lists no formula or modifiers'
    );
    const chip = find('[data-checks-digest]').previousElementSibling.querySelector('.manager-chip');
    assert.equal(chip.textContent.trim(), localized('FABRICATE.Admin.Manager.StatusOff'));
  });

  it('links the callout to Gathering settings only for a stored mode', async () => {
    const stored = await mountGathering({ mode: 'd100', fromSystem: true });
    stored.find('[data-checks-mode-open]').click();
    assert.deepEqual(stored.opened, ['settings']);
    harness.remount();
    const legacy = await mountGathering({ mode: 'd100', fromSystem: false });
    assert.ok(legacy.find('[data-checks-mode-open]') === null, 'no link without a stored mode');
  });

  it('keeps d100 as it was, stored or not, while its check is on or has no stored mode', async () => {
    for (const options of [
      { fromSystem: true },
      { fromSystem: false },
      { fromSystem: false, active: false },
    ]) {
      const { find } = await mountGathering({ mode: 'd100', ...options });
      const why = JSON.stringify(options);
      const section = find('[data-gathering-percentile]');
      assert.ok(section?.querySelector('[data-gathering-percentile-rule]'), why);
      assert.ok(section.textContent.includes(localized(`${G}D100Lead`)), why);
      assert.equal(find('[data-checks-active-locked]')?.dataset.checksActiveLocked, 'on', why);
      const required = find('[data-checks-active-required]')?.textContent.trim();
      assert.equal(required, localized(`${G}SwitchOnD100`), why);
      assert.ok(!find('[data-checks-preview-as]') && !find('[data-checks-digest]'), why);
      assert.ok(find('[data-checks-off]') === null, why);
      harness.remount();
    }
  });

  it('blocks a stored mode that needs its check, every rail card agreeing', async () => {
    const stored = await mountGathering({ mode: 'routed', active: false, fromSystem: true });
    const pane = stored.find('[data-checks-off]');
    assert.ok(pane.querySelector('[data-notice-tone="danger"]'), 'the blocker');
    assert.ok(pane.textContent.includes(localized(`${G}OffBlockedPaneTitle`)));
    const rail = stored.find('[data-checks-active="gathering"]');
    assert.ok(rail.textContent.includes(localized(`${G}SwitchOffBlocked`)), 'the switch hint');
    const digest = stored.textOf('[data-checks-digest]');
    assert.ok(digest.includes(localized(`${G}OffBlockedTitle`)), 'the digest');
    assert.ok(stored.find('[data-checks-simulator]') === null, 'no outcome preview');
    assert.ok(stored.find('[data-checks-odds]') === null, 'no chance per outcome');
    harness.remount();
    const legacy = await mountGathering({ mode: 'routed', active: false, fromSystem: false });
    const legacyPane = legacy.find('[data-checks-off]');
    assert.ok(legacyPane.querySelector('[data-notice-tone="danger"]') === null, 'no blocker');
    assert.equal(legacyPane.textContent.includes(localized(`${G}OffBlockedPaneTitle`)), false);
  });

  it('lets a stored d100 whose check is off be turned back on', async () => {
    const { find, opened } = await mountGathering({
      mode: 'd100',
      active: false,
      fromSystem: true,
    });
    assert.ok(find('[data-gathering-percentile]') === null, 'not the d100 page');
    assert.ok(find('[data-checks-off] [data-notice-tone="danger"]'), 'the blocker');
    assert.ok(find('[data-checks-active-locked]') === null, 'not locked');
    const toggle = find('[data-checks-active-toggle]');
    assert.ok(toggle, 'the live switch');
    assert.equal(
      toggle.getAttribute('aria-checked') ?? toggle.getAttribute('aria-pressed'),
      'false'
    );
    find('[data-checks-turn-on]').click();
    assert.deepEqual(opened, [['gathering', true]]);
  });

  it('keeps the switch live once a stored-off d100 is staged on, before Save', async () => {
    const { find, opened } = await mountGathering({
      mode: 'd100',
      active: true,
      stored: false,
      fromSystem: true,
    });
    assert.ok(find('[data-gathering-percentile]'), 'the d100 page');
    assert.ok(find('[data-checks-off]') === null, 'no blocker while staged on');
    assert.ok(find('[data-checks-active-locked]') === null, 'not locked before Save');
    const toggle = find('[data-checks-active-toggle]');
    assert.equal(
      toggle.getAttribute('aria-checked') ?? toggle.getAttribute('aria-pressed'),
      'true'
    );
    toggle.click();
    assert.deepEqual(
      opened.map((args) => args.slice(0, 2)),
      [['gathering', false]],
      'it can be staged off again'
    );
  });

  it('says what an attempt rolls while a live switch is on, stored mode or not', async () => {
    const optional = localized('FABRICATE.Admin.Manager.Checks.Active.OptionalHint');
    const cases = [
      [{ mode: 'routed', fromSystem: true }, 'SwitchOn'],
      [{ mode: 'progressive', fromSystem: true }, 'SwitchOn'],
      [{ mode: 'd100', active: true, stored: false, fromSystem: true }, 'SwitchOnD100'],
      [{ mode: 'routed', fromSystem: false }, 'SwitchOn'],
    ];
    for (const [options, key] of cases) {
      const { textOf } = await mountGathering(options);
      const card = textOf('[data-checks-active="gathering"]');
      assert.ok(card.includes(localized(`${G}${key}`)), options.mode);
      assert.equal(card.includes(optional), false, options.mode);
      harness.remount();
    }
  });
});
