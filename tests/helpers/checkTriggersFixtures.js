/** The Checks Studio trigger list's mounted closure and the fixtures its two suites share. */
import assert from 'node:assert/strict';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';

import { LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
} from './svelte-component-harness.js';

/** `createMountedComponentHarness` options for `CheckTriggers`, less the `tmpPrefix`. */
export const CHECK_TRIGGERS_HARNESS = Object.freeze({
  rawModules: [
    // The popover closure the shared picker composes; it spreads the Foundry bridge.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/components/stepperLabels.js',
    'src/utils/craftingCheckExpression.js',
    'src/ui/svelte/apps/manager/checks/checksCopy.js',
    'src/ui/svelte/apps/manager/checks/checkTriggerSummary.js',
    'src/ui/svelte/apps/manager/checks/checkTriggerPresets.js',
    // A counting check's pool group reads the normalized pool.
    'src/systems/normalize/checkEvaluation.js',
    // The studio's converted option vocabularies.
    'src/ui/svelte/apps/manager/checks/checksSelectOptions.js',
    'src/utils/randomId.js',
  ],
  compiledModules: [
    // The shipped segmented primitive.
    'src/ui/svelte/components/SegmentedControl.svelte',
    // The shared numeric stepper: the condition Value field and the tier-step operand are
    // both built on it, and the same static-closure rule applies.
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/Field.svelte',
    // The shared button primitive: the `Add trigger` control is the prototype's full-width
    // dashed row under the list rather than a button in the card head.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    // The shared status card: a trigger's break-tools effect is its own bordered card with an
    // icon, a sentence and a switch, which is exactly this primitive.
    'src/ui/svelte/components/ToggleCard.svelte',
    // The shared one-of-N picker and its whole compiled graph; an omission hangs this
    // suite (# cancelled) rather than failing it.
    ...SELECT_COMPILED_MODULES,
    // Each trigger is a rule row restating itself as a rule sentence.
    'src/ui/svelte/components/RuleSentence.svelte',
    'src/ui/svelte/components/RuleRow.svelte',
    // A boxed rule row draws its line as a Well.
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/apps/manager/checks/CheckTriggers.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/CheckTriggers.svelte',
});

export function triggerBlock(triggers) {
  return { triggers };
}

// A trigger's controls live behind a disclosure.
export function expandTrigger(root, id) {
  const disclosure = root.querySelector(`:scope [data-trigger="${id}"] [data-rule-row-disclosure]`);
  assert.ok(Boolean(disclosure), `a disclosure renders for trigger ${id}`);
  assert.equal(disclosure.getAttribute('aria-expanded'), 'false', `trigger ${id} starts collapsed`);
  disclosure.click();
  flushSync();
  const body = root.querySelector(`:scope [data-trigger="${id}"] [data-rule-row-body]`);
  assert.ok(Boolean(body), `clicking the head of trigger ${id} reveals its body`);
  return body;
}

// The five converted controls, each by the hook that rode onto its trigger.
export const CONDITION_TYPE = '[data-trigger-condition-type]';
export const DICE_GROUP = '[data-trigger-group]';

export const rollTotalTrigger = {
  id: 't1',
  condition: { type: 'rollTotal', operator: '<=', value: 3 },
  outcome: 'failure',
  breakTools: false,
  tierStep: { mode: 'none', steps: 1, tierId: null },
};

export const ROUTED_TIERS = [
  { id: 'tier-a', name: 'Ruined' },
  { id: 'tier-b', name: 'Masterwork' },
];
