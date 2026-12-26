/**
 * Checks › Gathering under a stored system mode, mounted: Simple's off pane with its live switch
 * and its own editor once on, the callout's link to Gathering settings, the blocking off pane and a rail
 * that agrees with it, and a stored d100 whose check is off. With no stored mode, as before.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { tick } from 'svelte';

import { gatheringActivation } from '../../src/ui/svelte/apps/manager/checks/gatheringCheckActivation.js';
import {
  CHECKS_TREE_COMPILED_MODULES,
  CHECKS_TREE_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installFixedFaceRoll } from '../helpers/fixedFaceRoll.js';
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
async function mountGathering({
  mode,
  active = true,
  stored = active,
  fromSystem,
  section = undefined,
  props = {},
}) {
  const opened = [];
  const target = await harness.mount({
    ...props,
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
  if (section) {
    find(`[data-checks-section-button="${section}"]`).click();
    await tick();
  }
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

  it('shows an off Simple check as the off pane, with a live switch that turns it on', async () => {
    const { find, textOf, opened } = await mountGathering({
      mode: 'simple',
      active: false,
      fromSystem: true,
    });
    assert.ok(!find('[data-gathering-percentile]'), 'not the d100 section');
    const pane = find('[data-checks-off]');
    assert.ok(pane, 'the off pane');
    assert.ok(pane.textContent.includes(localized(`${G}SimpleOffTitle`)));
    assert.ok(pane.textContent.includes(localized(`${G}SimpleOffHint`)));
    assert.ok(
      !pane.querySelector('[data-checks-off-blocker]'),
      'an off Simple check blocks nothing'
    );
    const callout = find('[data-checks-mode-callout="gathering:simple"]');
    assert.ok(callout, 'the mode callout stays above the off pane');
    assert.ok(
      callout.textContent.includes(localized('FABRICATE.Admin.Manager.Checks.Mode.OutcomesNoRoll'))
    );
    assert.ok(!find('[data-checks-active-locked]'), 'the switch is not locked');
    const toggle = find('[data-checks-active-toggle]');
    assert.ok(toggle, 'a live switch');
    assert.equal(toggle.nextElementSibling.textContent.trim(), localized(`${G}SwitchOffSimple`));
    const rows = [...find('[data-checks-digest]').querySelectorAll('[data-checks-digest-row]')];
    assert.deepEqual(
      rows.map((row) => [row.dataset.checksDigestRow, row.textContent.trim()]),
      [['off', localized(`${G}SimpleDigest`)]],
      'the digest says no roll is made, and lists no formula or modifiers'
    );
    toggle.click();
    assert.deepEqual(opened.at(-1).slice(0, 2), ['gathering', true], 'the switch stages it on');
    assert.equal(textOf('[data-checks-active-required]'), null);
  });

  it("edits Simple's own check once it is on, with its outcomes read from the failure policy", async () => {
    const simple = { rollFormula: '1d20', dc: 15, thresholdMode: 'meet' };
    for (const [policy, failureKey] of [
      ['perRecord', 'FailureAwarded'],
      ['never', 'FailureNothing'],
    ]) {
      const { find } = await mountGathering({
        mode: 'simple',
        fromSystem: true,
        section: 'outcomes',
        props: {
          gatheringCheck: { drafts: { simple }, update: {} },
          gatheringFailureResultPolicy: policy,
        },
      });
      assert.ok(!find('[data-checks-off]'), `${policy}: not the off pane`);
      const outcome = (key) => find(`[data-simple-outcome="${key}"]`)?.textContent ?? '';
      assert.ok(outcome('success').includes(localized(`${G}SimpleOutcome.Success`)), policy);
      assert.ok(outcome('failure').includes(localized(`${G}SimpleOutcome.${failureKey}`)), policy);
      const callout = find('[data-checks-mode-callout="gathering:simple"]');
      assert.ok(
        callout.textContent.includes(
          localized('FABRICATE.Admin.Manager.Checks.Mode.OutcomesPassFail')
        )
      );
      harness.remount();
    }
    const { find } = await mountGathering({
      mode: 'simple',
      fromSystem: true,
      props: { gatheringCheck: { drafts: { simple }, update: {} } },
    });
    assert.equal(find('[data-check-roll-formula]').value, '1d20');
    assert.equal(
      find('[data-checks-active-toggle]').nextElementSibling.textContent.trim(),
      localized(`${G}SwitchOn`)
    );
  });

  it("draws Simple's strip only across a range its formula can reach", async (t) => {
    installFixedFaceRoll(9);
    t.after(() => delete globalThis.Roll);
    for (const [rollFormula, drawn] of [
      ['1d20', true],
      ['', false],
      ['1d20 +', false],
    ]) {
      const simple = { rollFormula, dc: 15, thresholdMode: 'meet' };
      const { find } = await mountGathering({
        mode: 'simple',
        fromSystem: true,
        section: 'outcomes',
        props: { gatheringCheck: { drafts: { simple }, update: {} } },
      });
      assert.equal(!find('[data-band-strip-fallback]'), drawn, `${rollFormula}: the note`);
      assert.equal(
        Boolean(find('[data-simple-band-strip-hint]')),
        drawn,
        `${rollFormula}: the hint`
      );
      harness.remount();
    }
  });

  it("names Simple's unreadable formula on The roll and rolls no test check", async (t) => {
    // ratchet-exempt(lint): the preview reads the dice engine from `globalThis.Roll`, as Foundry's.
    globalThis.Roll = class {
      total = null;

      constructor(formula) {
        if (formula.trim().endsWith('+')) throw new Error('unreadable');
      }
      evaluateSync() {
        this.total = 20;
      }
    };
    t.after(() => delete globalThis.Roll);
    const simple = { rollFormula: '1d20 +', dc: 15, thresholdMode: 'meet' };
    const { find } = await mountGathering({
      mode: 'simple',
      fromSystem: true,
      props: { gatheringCheck: { drafts: { simple }, update: {} } },
    });
    const notice = find('[data-checks-section-notice="formulaUnreadable"]');
    const V = 'FABRICATE.Admin.Manager.Checks.Validation';
    assert.ok(notice?.textContent.includes(localized(`${V}.IssueFormulaUnreadableTitle`)));
    assert.ok(find('[data-checks-section-dot="roll"]'), 'The roll carries the dot');
    assert.ok(find('[data-checks-simulator-state="unreadable"]'), 'the simulator says why');
    assert.ok(!find('[data-checks-simulator-roll]'), 'and offers no test roll');
    find('[data-checks-section-button="outcomes"]').click();
    await tick();
    const note = find('[data-simple-band-strip-unreadable]')?.textContent ?? '';
    assert.ok(note.includes(localized(`${V}.IssueFormulaUnreadableTitle`)), 'Outcomes names it');
    assert.ok(note.includes(localized(`${V}.IssueFormulaUnreadable`)), 'in the issue’s words');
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
      // The d100 rail keeps Preview as and the digest, as every rolled mode's does.
      assert.ok(find('[data-checks-preview-as]') && find('[data-checks-digest]'), why);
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
