/**
 * A task a mode conversion switched off, mounted: the editor Overview's callout and its Active
 * switch, unavailable until the task fits the system's mode, and the library row's status cell.
 * An unmarked task renders neither.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { TASK_ENABLED_TARGET } from '../../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { foundryTooltips } from '../../src/ui/svelte/util/foundryTooltip.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const DIR = 'src/ui/svelte/apps/manager/gathering-task';
const COMPONENTS = 'src/ui/svelte/components';
const NS = 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.';
const compiled = [
  ...['ArtPicker', 'Button', 'Callout', 'Chip', 'ChipFrame', 'EmptyState', 'Field'].map(
    (name) => `${COMPONENTS}/${name}.svelte`
  ),
  ...['InspectorCard', 'Medallion', 'RadioCardGroup', 'SearchablePopover', 'Select'].map(
    (name) => `${COMPONENTS}/${name}.svelte`
  ),
  ...['SearchablePopoverFooterOffer', 'SearchablePopoverPanel', 'SelectOptionLevel'].map(
    (name) => `${COMPONENTS}/${name}.svelte`
  ),
  ...['SelectionCheckbox', 'StatusToggle', 'Stepper'].map((name) => `${COMPONENTS}/${name}.svelte`),
  `${DIR}/GatheringTaskCard.svelte`,
  ...['Caption', 'Kicker', 'RollDataExpressionInput', 'Well'].map(
    (name) => `${COMPONENTS}/${name}.svelte`
  ),
  `${DIR}/NodePoolFields.svelte`,
  `${DIR}/GatheringTaskNodesCard.svelte`,
];
const raw = [
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  'src/gatheringImageDefaults.js',
  'src/systems/gatheringTaskModes.js',
  'src/systems/gatheringNodeConfig.js',
  'src/systems/gatheringPoolWriteKey.js',
  'src/utils/scalars.js',
  'src/utils/rollFormulaRollability.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  'src/ui/svelte/actions/anchoredPopover.js',
  'src/ui/svelte/actions/dismissOnOutsideClick.js',
  'src/ui/svelte/actions/portal.js',
  'src/ui/svelte/actions/watchOverflow.js',
  'src/ui/svelte/apps/manager/gatheringModeOptions.js',
  'src/ui/svelte/apps/manager/gatheringTaskSelectOptions.js',
  `${DIR}/gatheringSwitchOffCopy.js`,
  'src/ui/svelte/apps/manager/gathering-settings/gatheringModeChangeWarning.js',
  `${COMPONENTS}/stepperLabels.js`,
  'src/ui/svelte/util/appLocalizer.js',
  'src/ui/svelte/util/iconPickerPopover.js',
  'src/ui/svelte/util/listboxNavigation.js',
  'src/ui/svelte/util/localizeOr.js',
  'src/ui/svelte/util/localizeOrWith.js',
  'src/ui/svelte/util/manualRadioRoam.js',
  'src/ui/svelte/util/overlayBounds.js',
  'src/ui/svelte/util/overlayHost.js',
  'src/ui/svelte/util/pickerOptionModel.js',
  'src/utils/fillPlaceholders.js',
  'src/utils/localizeWithFallback.js',
];

const overview = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-switched-off-overview-',
  rawModules: raw,
  compiledModules: [...compiled, `${DIR}/GatheringTaskOverviewTab.svelte`],
  componentPath: `${DIR}/GatheringTaskOverviewTab.svelte`,
});
const cell = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-switched-off-cell-',
  rawModules: raw,
  compiledModules: [`${COMPONENTS}/StatusToggle.svelte`, `${DIR}/GatheringTaskStatusCell.svelte`],
  componentPath: `${DIR}/GatheringTaskStatusCell.svelte`,
});

/**
 * A tooltip manager that behaves as Foundry 13 and 14 do: it opens on pointer hover and on keyboard
 * focus of an element carrying tooltip text, writes `aria-describedby="tooltip"` alone, and removes
 * the attribute when it closes.
 */
function installFakeTooltipManager(doc) {
  const manager = {
    element: null,
    activate(element) {
      manager.element = element;
      element.setAttribute('aria-describedby', 'tooltip');
    },
    deactivate() {
      manager.element?.removeAttribute('aria-describedby');
      manager.element = null;
    },
  };
  const tipped = (event) => event.target.closest?.('[data-tooltip], [data-tooltip-text]');
  const open = (event) => {
    const element = tipped(event);
    if (element) manager.activate(element);
  };
  const close = (event) => {
    if (tipped(event) === manager.element) manager.deactivate();
  };
  const listeners = { pointerover: open, pointerout: close, focusin: open, focusout: close };
  for (const [type, listener] of Object.entries(listeners)) doc.addEventListener(type, listener);
  const previous = globalThis.game.tooltip;
  globalThis.game.tooltip = manager;
  return () => {
    for (const [type, listener] of Object.entries(listeners)) {
      doc.removeEventListener(type, listener);
    }
    globalThis.game.tooltip = previous;
  };
}

const marker = { mode: 'routed', reason: 'otherMode' };
const task = (extra = {}) => ({ id: 't1', name: 'Cut Icecap', enabled: false, ...extra });
const text = (key, fallback) => fallback ?? key;
let restoreI18n;

/** Mount the Overview tab over `task`, recording each patch. */
async function mountOverview(props) {
  const patches = [];
  const root = await overview.mount({
    text,
    taskResolutionMode: 'd100',
    modeFromSystem: true,
    onUpdateTask: (patch) => {
      patches.push(patch);
    },
    ...props,
  });
  const toggle = root.querySelector('[data-gathering-task-field="enabled"]');
  return { root, toggle, patches };
}

describe('switched-off task, mounted', () => {
  before(async () => {
    await overview.setup();
    await cell.setup();
    restoreI18n = installKeyedI18n();
  });
  after(() => {
    restoreI18n?.();
    overview.teardown();
    cell.teardown();
  });
  afterEach(() => {
    overview.remount();
    cell.remount();
  });

  it('explains a waiting task above its identity and holds its switch unavailable', async () => {
    const switchOff = { mode: 'd100', ready: false, systemName: 'Herbs', marker };
    const { root, toggle, patches } = await mountOverview({
      task: task({ modeSwitchOff: marker }),
      switchOff,
    });
    const callout = root.querySelector('[data-gathering-task-switched-off-callout]');
    assert.equal(callout?.dataset.gatheringTaskSwitchedOffCallout, 'otherMode');
    const order = callout.compareDocumentPosition(
      root.querySelector('[data-gathering-task-field="name"]')
    );
    assert.ok(order & Node.DOCUMENT_POSITION_FOLLOWING, 'the callout comes before Task identity');
    assert.equal(toggle.getAttribute('aria-disabled'), 'true');
    assert.equal(toggle.dataset.validationTarget, TASK_ENABLED_TARGET);
    toggle.focus();
    assert.ok(toggle.ownerDocument.activeElement === toggle, 'the validation row can focus it');
    const described = root.querySelector(`#${toggle.getAttribute('aria-describedby')}`);
    assert.equal(described.textContent.trim(), localized(`${NS}WaitingHint`), 'the hint only');
    toggle.click();
    assert.deepEqual(patches, [], 'an unavailable switch writes nothing');
  });

  it('offers the switch once the task fits the mode', async () => {
    const { root, toggle, patches } = await mountOverview({
      task: task({ modeSwitchOff: marker }),
      switchOff: { mode: 'simple', ready: true, systemName: 'Herbs', marker },
    });
    assert.notEqual(toggle.getAttribute('aria-disabled'), 'true');
    assert.ok(root.textContent.includes(localized(`${NS}ReadyHint`)));
    toggle.click();
    assert.deepEqual(patches, [{ enabled: true }]);
  });

  it('gives every reason its own callout, and the ready one none', async () => {
    const reasons = [
      'otherMode',
      'limitedRewards',
      'gatheringModifier',
      'choiceGroup',
      'unsupportedResult',
      'emptyResults',
      'severalResultSets',
    ];
    for (const reason of reasons) {
      const own = { mode: 'straight', reason };
      const { root } = await mountOverview({
        task: task({ modeSwitchOff: own }),
        switchOff: { mode: 'd100', ready: false, systemName: 'Herbs', marker: own },
      });
      const callout = root.querySelector('[data-gathering-task-switched-off-callout]');
      assert.ok(callout.textContent.includes(`${NS}Reason.${reason}`), reason);
      overview.remount();
    }
    const { root } = await mountOverview({
      task: task({ modeSwitchOff: marker }),
      switchOff: { mode: 'simple', ready: true, systemName: 'Herbs', marker },
    });
    const ready = root.querySelector('[data-gathering-task-switched-off-callout]').textContent;
    assert.ok(ready.includes(`${NS}Ready`) && !ready.includes(`${NS}Reason.`));
  });

  it('draws nothing new for an unmarked task, or a marked one with no stored mode', async () => {
    for (const shown of [task(), task({ modeSwitchOff: marker })]) {
      const { root, toggle } = await mountOverview({ task: shown, switchOff: null });
      assert.ok(
        root.querySelector('[data-gathering-task-switched-off-callout]') === null,
        'no callout'
      );
      assert.equal(toggle.getAttribute('aria-describedby'), null);
      assert.equal(toggle.getAttribute('aria-disabled'), null);
      assert.equal(toggle.dataset.validationTarget, undefined);
      overview.remount();
    }
  });

  it('describes a waiting row switch by its reason, and leaves others as they were', async () => {
    const toggled = [];
    const waiting = await cell.mount({
      task: task({ modeSwitchOff: marker }),
      switchOff: { ready: false, marker },
      name: 'Cut Icecap',
      onToggle: (enabled) => {
        toggled.push(enabled);
      },
    });
    const button = waiting.querySelector('[data-gathering-task-switch-waiting]');
    const reason = waiting.querySelector(`#${button.getAttribute('aria-describedby')}`);
    assert.ok(reason.textContent.includes(`${NS}Reason.otherMode`));
    assert.equal(button.dataset.tooltipText, reason.textContent, 'a mouse user sees it on hover');
    button.click();
    assert.deepEqual(toggled, []);
    cell.remount();
    const plain = await cell.mount({
      task: task(),
      name: 'Cut Icecap',
      onToggle: toggled.push.bind(toggled),
    });
    const toggle = plain.querySelector('button, [role="switch"]');
    assert.ok(plain.querySelector('[data-gathering-task-switch-waiting]') === null, 'not waiting');
    assert.equal(toggle.getAttribute('aria-describedby'), null);
    toggle.click();
    assert.deepEqual(toggled, [true]);
  });

  it('keeps a waiting row switch described by its reason through Foundry tooltips, read once', async () => {
    const restoreTooltips = installFakeTooltipManager(document);
    try {
      const root = await cell.mount(
        { task: task({ modeSwitchOff: marker }), switchOff: { ready: false, marker }, name: 'Cut' },
        { context: new Map([[Symbol.for('fabricate.appTooltips'), foundryTooltips]]) }
      );
      const button = root.querySelector('[data-gathering-task-switch-waiting]');
      const reason = button.dataset.tooltipText;
      assert.ok(reason.includes(`${NS}Reason.otherMode`), 'the tooltip says the reason');
      // What a reader says for the description: the tooltip's text for `tooltip`, else each element.
      const said = () =>
        (button.getAttribute('aria-describedby') ?? '')
          .split(/\s+/u)
          .filter(Boolean)
          .map((id) =>
            id === 'tooltip'
              ? reason
              : (root.ownerDocument.querySelector(`#${id}`)?.textContent ?? '')
          );
      const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
      const ways = [
        ['hover', 'pointerover', 'pointerout'],
        ['keyboard focus', 'focusin', 'focusout'],
      ];
      for (const [how, opening, closing] of ways) {
        button.dispatchEvent(new Event(opening, { bubbles: true }));
        await settle();
        assert.ok(globalThis.game.tooltip.element === button, `${how}: the tooltip is open`);
        assert.deepEqual(said(), [reason], `${how}: the reason, read once`);
        button.dispatchEvent(new Event(closing, { bubbles: true }));
        await settle();
        assert.deepEqual(said(), [reason], `${how}: still described after it closes`);
      }
    } finally {
      restoreTooltips();
    }
  });
});
