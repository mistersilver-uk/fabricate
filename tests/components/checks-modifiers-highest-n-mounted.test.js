/** The Highest rule's "How many apply" count on the Checks studio's Modifiers section. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import {
  CHECKS_TREE_COMPILED_MODULES,
  CHECKS_TREE_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const CRAFTING = 'FABRICATE.Admin.Manager.Checks.Crafting';
const checksDir = 'src/ui/svelte/apps/manager/checks';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-checks-highest-n-',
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
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    ...[
      'CheckDcMacroCard',
      'CheckNameCard',
      'CheckDifficultyCard',
      'CheckFormulaFields',
      'CheckRecipeTiers',
      'CheckTriggers',
      'CraftingCheckEditor',
      'SimpleCraftingCheckEditor',
      'ProgressiveCraftingCheckEditor',
      'CheckAwardMode',
      'CheckModeCallout',
      'ChecksView',
    ].map((name) => `${checksDir}/${name}.svelte`),
  ],
  componentPath: `${checksDir}/ChecksView.svelte`,
});

const SIMPLE_CHECK = { rollFormula: '1d20', dc: 15, thresholdMode: 'meet', dcMode: 'static' };
const CATALOGUE = [
  { id: 'a', label: 'A', expression: '1' },
  { id: 'b', label: 'B', expression: '2' },
  { id: 'c', label: 'C', expression: '3' },
];

const tick = () => new Promise((done) => setTimeout(done, 0));

const ACTIVITIES = ['crafting', 'salvage', 'gathering'];
const handlerOf = (activity) =>
  `onUpdate${activity[0].toUpperCase()}${activity.slice(1)}CheckModifiers`;

/**
 * The Checks view on `activity`, every activity holding `selection` unless `selections` gives it
 * its own. `patches` records each write with the activity whose handler took it.
 */
async function mountChecks(
  selection,
  {
    activity = 'crafting',
    section = 'modifiers',
    selections = {},
    modifiers = CATALOGUE,
    salvageMode = 'simple',
  } = {}
) {
  const patches = [];
  const tagged = [];
  const props = {};
  for (const name of ACTIVITIES) {
    props[`${name}ModifierSelection`] = selections[name] ?? selection;
    props[`${name}DefaultModifierIds`] = modifiers.map(({ id }) => id);
    props[handlerOf(name)] = (patch) => {
      patches.push(patch);
      tagged.push({ [name]: patch });
    };
  }
  const target = await harness.mount({
    activity,
    resolutionMode: 'simple',
    craftingCheckSimple: SIMPLE_CHECK,
    salvageResolutionMode: salvageMode,
    salvageCheckSimple: SIMPLE_CHECK,
    salvageCheckRouted: { rollFormula: '1d20', type: 'relative', relativeOutcomes: [] },
    salvageCheckProgressive: { rollFormula: '1d20' },
    gatheringResolutionMode: 'simple',
    gatheringCheckSimple: SIMPLE_CHECK,
    features: { salvage: true, gathering: true },
    activation: {},
    modifiers,
    ...props,
  });
  target.querySelector(`#checks-section-${section}`)?.click();
  await tick();
  return { target, patches, tagged };
}

/** Each activity on Highest with a count of its own. */
const OWN_COUNTS = { crafting: 2, salvage: 3, gathering: 4 };
const ownSelections = Object.fromEntries(
  ACTIVITIES.map((name) => [
    name,
    { defaultModifierPolicy: 'highest', highestModifierCount: OWN_COUNTS[name] },
  ])
);

const countField = (target) => target.querySelector('[data-crafting-modifier-highest-count]');
const highestDescription = (target) =>
  target
    .querySelector('[data-crafting-modifier-policy-option="highest"]')
    .textContent.replaceAll(/\s+/g, ' ');
const intro = (target) =>
  target.querySelector('[data-crafting-modifier-defaults]').textContent.trim();

describe('Highest N on the Modifiers section (mounted)', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('shows the count under Highest only, reading an absent count as 1', async () => {
    const { target } = await mountChecks({ defaultModifierPolicy: 'highest' });
    assert.equal(countField(target).getAttribute('data-crafting-modifier-highest-count'), '1');
    assert.equal(target.querySelector('[data-crafting-modifier-highest-count-input]').value, '1');
    assert.ok(
      highestDescription(target).includes(localized(`${CRAFTING}.ModifierPolicyHighestDesc`))
    );
    assert.equal(intro(target), localized(`${CRAFTING}.ModifierEligibilityIntroHighest`));
    for (const defaultModifierPolicy of ['addAll', 'bySubject', 'playerPicks']) {
      const other = await mountChecks({ defaultModifierPolicy, highestModifierCount: 2 });
      assert.ok(!countField(other.target), `${defaultModifierPolicy} shows no count`);
    }
  });

  it('shows each activity its own count, and names it in the rule and the intro', async () => {
    for (const activity of ACTIVITIES) {
      const n = OWN_COUNTS[activity];
      const { target } = await mountChecks(null, { activity, selections: ownSelections });
      const shown = countField(target).getAttribute('data-crafting-modifier-highest-count');
      assert.equal(shown, String(n), activity);
      assert.ok(
        highestDescription(target).includes(
          rendered(`${CRAFTING}.ModifierPolicyHighestDescMany`, { n })
        ),
        activity
      );
      assert.equal(
        intro(target),
        rendered(`${CRAFTING}.ModifierEligibilityIntroHighestMany`, { n })
      );
    }
  });

  it('sends each activity stepper to its own handler, one past its own count', async () => {
    for (const activity of ACTIVITIES) {
      const { target, tagged } = await mountChecks(null, { activity, selections: ownSelections });
      countField(target).querySelector('[data-stepper-increment]').click();
      await tick();
      assert.deepEqual(tagged, [
        { [activity]: { highestModifierCount: OWN_COUNTS[activity] + 1 } },
      ]);
    }
  });

  it('ranks salvage by its own count: no transformed-entry warning while both apply', async () => {
    const ranked = [
      { id: 't', label: 'T', expression: '1d20cs>15' },
      { id: 'a', label: 'A', expression: '1' },
    ];
    const notice = '[data-checks-section-notice="modifierAverageUnavailable"]';
    const salvageOf = (highestModifierCount) => ({
      crafting: { defaultModifierPolicy: 'highest' },
      salvage: { defaultModifierPolicy: 'highest', highestModifierCount },
    });
    const both = await mountChecks(null, {
      activity: 'salvage',
      selections: salvageOf(2),
      modifiers: ranked,
    });
    assert.ok(!both.target.querySelector(notice), 'two places over two entries leave none out');
    const one = await mountChecks(null, {
      activity: 'salvage',
      selections: salvageOf(undefined),
      modifiers: ranked,
    });
    assert.ok(one.target.querySelector(notice), 'positive control: one place ranks one out');
  });

  it('writes only highestModifierCount from the stepper', async () => {
    const { target, patches } = await mountChecks({
      defaultModifierPolicy: 'highest',
      maxModifierPicks: 3,
    });
    countField(target).querySelector('[data-stepper-increment]').click();
    await tick();
    assert.deepEqual(patches, [{ highestModifierCount: 2 }]);
  });

  it('keeps both counts when the rule switches', async () => {
    const both = { maxModifierPicks: 3, highestModifierCount: 2 };
    const { target, patches } = await mountChecks({ defaultModifierPolicy: 'highest', ...both });
    target
      .querySelector(':scope [data-crafting-modifier-policy-option="playerPicks"] input')
      .click();
    await tick();
    assert.deepEqual(patches, [{ defaultModifierPolicy: 'playerPicks' }]);
    const picks = await mountChecks({ defaultModifierPolicy: 'playerPicks', ...both });
    const cap = picks.target.querySelector('[data-crafting-modifier-max-picks]');
    assert.equal(cap.getAttribute('data-crafting-modifier-max-picks'), '3');
    picks.target
      .querySelector(':scope [data-crafting-modifier-policy-option="highest"] input')
      .click();
    await tick();
    assert.deepEqual(picks.patches, [{ defaultModifierPolicy: 'highest' }]);
  });

  it('states each activity count in its roll section rule sentence', async () => {
    const rule = (target) =>
      target.querySelector('[data-check-formula-rule="highest"]').textContent.trim();
    for (const activity of ACTIVITIES) {
      const n = OWN_COUNTS[activity];
      const many = await mountChecks(null, {
        activity,
        section: 'roll',
        selections: ownSelections,
      });
      assert.equal(rule(many.target), rendered(`${CRAFTING}.ResolvedHighestMany`, { n }), activity);
    }
    const one = await mountChecks({ defaultModifierPolicy: 'highest' }, { section: 'roll' });
    assert.equal(rule(one.target), localized(`${CRAFTING}.ResolvedHighest`));
  });

  it('states the salvage count in its routed and progressive roll sentences', async () => {
    for (const salvageMode of ['routed', 'progressive']) {
      const { target } = await mountChecks(null, {
        activity: 'salvage',
        section: 'roll',
        selections: ownSelections,
        salvageMode,
      });
      const rule = target.querySelector('[data-check-formula-rule="highest"]');
      const n = OWN_COUNTS.salvage;
      assert.equal(
        rule?.textContent.trim(),
        rendered(`${CRAFTING}.ResolvedHighestMany`, { n }),
        salvageMode
      );
    }
  });
});
