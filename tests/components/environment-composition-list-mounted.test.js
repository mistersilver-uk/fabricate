import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';
import { pathToFileURL } from 'node:url';

import { flushSync, mount, tick, unmount } from '../../node_modules/svelte/src/index-client.js';

// The raw `.js` closure of `SearchablePopover`.
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createSvelteCompiler,
} from '../helpers/svelte-component-harness.js';
import { setupDOM, teardownDOM } from '../helpers/svelte-dom.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const EDITOR = 'FABRICATE.Admin.Manager.EnvironmentEditor';
const copy = (name, data = {}) => rendered(`${EDITOR}.Composition.${name}`, data);
const inspector = (name, data = {}) => rendered(`${EDITOR}.Inspector.${name}`, data);
const menuTexts = (menu) =>
  [...menu.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent.trim());
const disabledNoteMenu = (kind) => [copy('LibraryDisabledNote'), copy(`OpenSource${kind}`)];
const openSourceEvent = (id) =>
  `[data-record-id="${id}"] .fabricate-icon-button[aria-label="${copy('OpenSourceEvent')}"]`;

let tempRoot;
let restoreCopy;
let Component;
let mounted;
let target;

const { writeCompiledSvelte } = createSvelteCompiler(repoRoot, () => tempRoot);

function copyModule(sourcePath) {
  const destination = join(tempRoot, sourcePath);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, readFileSync(resolve(repoRoot, sourcePath), 'utf8'));
}

async function renderComposition(props = {}) {
  // A `.fabricate-manager` host, not a bare div. The row menus are `<ActionMenu>`s
  // and each PORTALS its panel to the nearest application root, resolved by walking up from
  // the component. Mounting into a bare div would resolve no root, land every panel on
  // `document.body` — outside `target`, where nothing below could query it — and emit the
  // module's missing-host diagnostic on every render. This is the arrangement the product has.
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(Component, {
    target,
    props: {
      kind: 'task',
      mode: 'manual',
      records: sampleRecords(),
      onSelect: () => {},
      onInclude: () => {},
      onForceInclude: () => {},
      onExclude: () => {},
      onRestore: () => {},
      onOpenSource: () => {},
      ...props,
    },
  });
  flushSync();
  await tick();
  flushSync();
}

function sampleRecords() {
  return [
    record('included', 'Included', 'explicitlyIncluded', { runtimeState: 'available' }),
    record('disabled', 'Disabled', 'libraryDisabled', { libraryEnabled: false, matches: true }),
    record('candidate', 'Candidate', 'candidate', { matches: true }),
    record('excluded-nonmatching', 'Excluded Nonmatching', 'excluded', { matches: false }),
    record('excluded-matching', 'Excluded Matching', 'excluded', { matches: true }),
    record('nonmatching', 'Nonmatching', 'notMatching', { matches: false }),
  ];
}

function record(id, name, compositionState, overrides = {}) {
  return {
    id,
    compositionState,
    runtimeState: overrides.runtimeState || 'unavailable',
    libraryEnabled: overrides.libraryEnabled !== false,
    matches: overrides.matches === true,
    record: {
      name,
      img: `icons/${id}.webp`,
      description: `${name} description`,
    },
    ...overrides,
  };
}

function sectionNames() {
  return Array.from(target.querySelectorAll('[data-section]')).map((section) =>
    section.getAttribute('data-section')
  );
}

function rowIds(sectionName) {
  return Array.from(
    target.querySelectorAll(`[data-section="${sectionName}"] [data-record-id]`)
  ).map((row) => row.getAttribute('data-record-id'));
}

function quickAction(recordId, action) {
  return target.querySelector(
    `[data-record-id="${recordId}"] .manager-environment-comp-quick-action[data-action="${action}"]`
  );
}

/** Open one row's overflow menu and return the PORTALED panel. */
async function openRowMenu(recordId) {
  target
    .querySelector(`[data-record-id="${recordId}"] .fabricate-icon-button[aria-haspopup="menu"]`)
    .click();
  await tick();
  flushSync();
  const panels = target.querySelectorAll('[role="menu"]');
  assert.equal(panels.length, 1, 'exactly one row menu is open at a time');
  return panels[0];
}

// ── A row's overrides open in place in that row, whatever its section ───────────────────────────

/** Open one row through its own disclosure and return that row's override body. */
function openRow(recordId) {
  const row = target.querySelector(`[data-record-id="${recordId}"]`);
  const chevron = row.querySelector('.fab-row-disclosure');
  assert.ok(Boolean(chevron), `${recordId} draws a disclosure`);
  chevron.click();
  flushSync();
  const body = target.querySelector(`[id="${chevron.getAttribute('aria-controls')}"]`);
  assert.ok(Boolean(body) && !body.hidden, `${recordId} opens its body`);
  assert.ok(row.contains(body), `${recordId} opens its body in its own row`);
  return body.querySelector('[data-composition-override-body]');
}

// Sibling entries in every map, so a writer that drops or rebuilds the map is caught.
const SIBLINGS = Object.freeze({
  nodeRuntime: { other: { max: 2, current: 1 } },
  taskDropRateAdjustments: { other: { x: 5 } },
  taskDropRateAdjustmentsEnabled: { other: false },
  eventDropRateAdjustments: { other: 7 },
  eventDropRateAdjustmentsEnabled: { other: false },
});

function overrideRecord(kind, id, compositionState, enabled) {
  const shared = { runtimeState: 'available', dropRateAdjustmentsEnabled: enabled };
  if (kind === 'event') {
    return record(id, id, compositionState, {
      ...shared,
      dropRateAdjustment: 4,
      record: { name: id, dropRate: 10 },
    });
  }
  return record(id, id, compositionState, {
    ...shared,
    record: { name: id, nodes: { enabled: true, max: 5, current: 4 } },
    dropRateAdjustmentRows: [
      { id: 'drop-a', baseDropRate: 40, adjustment: 10, effectiveDropRate: 50 },
      { id: 'drop-b', baseDropRate: 30, adjustment: 6, effectiveDropRate: 36 },
    ],
  });
}

const STORED = Object.freeze({ 'drop-a': 10, 'drop-b': 6 });

function environmentFor(kind, id, enabled, stored) {
  const own = `${kind}DropRateAdjustmentsEnabled`;
  return {
    ...SIBLINGS,
    taskDropRateAdjustments: { ...SIBLINGS.taskDropRateAdjustments, [id]: stored },
    eventDropRateAdjustments: { ...SIBLINGS.eventDropRateAdjustments, [id]: 4 },
    [own]: enabled ? SIBLINGS[own] : { ...SIBLINGS[own], [id]: false },
  };
}

const adjustment = (row) =>
  `[data-drop-rate-adjustment="${row}"] [data-drop-rate-adjustment-input]`;
const clearButton = (row) =>
  `[data-drop-rate-adjustment="${row}"] .manager-environment-drop-adjustment-clear`;
const EVENT_INPUT = '[data-drop-rate-adjustment-input]';
const BODIES = '.manager-environment-comp-body, .fabricate-sortable-list-body';
const EVENT_CLEAR = '.manager-environment-drop-adjustment-clear';

/** A writer step: type into, blur, key or click the control `selector` names inside the body. */
const typed =
  (selector, value, type = 'input') =>
  (body, id) => {
    const element = body.querySelector(typeof selector === 'function' ? selector(id) : selector);
    element.value = value;
    element.dispatchEvent(new Event(type, { bubbles: true }));
  };
/** Returns the key event, so a row can assert the input took it from Foundry's keybindings. */
const keyed = (selector, key) => (body) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  body.querySelector(selector).dispatchEvent(event);
  return event;
};
const clicked = (selector) => (body) => body.querySelector(selector).click();

const taskAdjusted = (id, own) => ({
  taskDropRateAdjustments: { ...SIBLINGS.taskDropRateAdjustments, ...(own && { [id]: own }) },
});

// [name, kind, act, expected patch for the row id, whether the switch starts on, stored drop map]
const WRITERS = [
  [
    'nodeRuntime, seeded from the config',
    'task',
    typed((id) => `[data-node-count-input="${id}"]`, '2'),
    (id) => ({
      nodeRuntime: { ...SIBLINGS.nodeRuntime, [id]: { enabled: true, max: 5, current: 2 } },
    }),
  ],
  [
    'nodeRuntime, a typed fraction kept whole',
    'task',
    typed((id) => `[data-node-count-input="${id}"]`, '2.5'),
    (id) => ({
      nodeRuntime: { ...SIBLINGS.nodeRuntime, [id]: { enabled: true, max: 5, current: 2 } },
    }),
  ],
  [
    'a drop adjustment set',
    'task',
    typed(adjustment('drop-b'), '+5'),
    (id) => taskAdjusted(id, { 'drop-a': 10, 'drop-b': 5 }),
  ],
  [
    'a drop adjustment cleared to 0 deletes its key',
    'task',
    typed(adjustment('drop-b'), '0'),
    (id) => taskAdjusted(id, { 'drop-a': 10 }),
  ],
  [
    'the last drop row cleared deletes the task key',
    'task',
    clicked(clearButton('drop-a')),
    (id) => taskAdjusted(id, null),
    true,
    { 'drop-a': 10 },
  ],
  [
    'the blur clamp at +100',
    'task',
    typed(adjustment('drop-a'), '250', 'blur'),
    (id) => taskAdjusted(id, { ...STORED, 'drop-a': 100 }),
  ],
  [
    'the blur clamp at -100',
    'task',
    typed(adjustment('drop-a'), '-400', 'blur'),
    (id) => taskAdjusted(id, { ...STORED, 'drop-a': -100 }),
  ],
  [
    'ArrowUp',
    'task',
    keyed(adjustment('drop-a'), 'ArrowUp'),
    (id) => taskAdjusted(id, { ...STORED, 'drop-a': 11 }),
  ],
  [
    'ArrowDown',
    'task',
    keyed(adjustment('drop-a'), 'ArrowDown'),
    (id) => taskAdjusted(id, { ...STORED, 'drop-a': 9 }),
  ],
  [
    'the switch off writes false',
    'task',
    clicked('[data-task-drop-rate-adjustments-toggle]'),
    (id) => ({
      taskDropRateAdjustmentsEnabled: { ...SIBLINGS.taskDropRateAdjustmentsEnabled, [id]: false },
    }),
  ],
  [
    'the switch on deletes the key',
    'task',
    clicked('[data-task-drop-rate-adjustments-toggle]'),
    () => ({ taskDropRateAdjustmentsEnabled: { ...SIBLINGS.taskDropRateAdjustmentsEnabled } }),
    false,
  ],
  [
    'the adjustment set',
    'event',
    typed(EVENT_INPUT, '+12'),
    (id) => ({ eventDropRateAdjustments: { ...SIBLINGS.eventDropRateAdjustments, [id]: 12 } }),
  ],
  [
    'the adjustment cleared deletes its key',
    'event',
    clicked(EVENT_CLEAR),
    () => ({ eventDropRateAdjustments: { ...SIBLINGS.eventDropRateAdjustments } }),
  ],
  [
    'the blur clamp at +100',
    'event',
    typed(EVENT_INPUT, '101', 'blur'),
    (id) => ({ eventDropRateAdjustments: { ...SIBLINGS.eventDropRateAdjustments, [id]: 100 } }),
  ],
  [
    'ArrowDown',
    'event',
    keyed(EVENT_INPUT, 'ArrowDown'),
    (id) => ({ eventDropRateAdjustments: { ...SIBLINGS.eventDropRateAdjustments, [id]: 3 } }),
  ],
  [
    'the switch off writes false',
    'event',
    clicked('[data-event-drop-rate-adjustments-toggle]'),
    (id) => ({
      eventDropRateAdjustmentsEnabled: { ...SIBLINGS.eventDropRateAdjustmentsEnabled, [id]: false },
    }),
  ],
  [
    'the switch on deletes the key',
    'event',
    clicked('[data-event-drop-rate-adjustments-toggle]'),
    () => ({ eventDropRateAdjustmentsEnabled: { ...SIBLINGS.eventDropRateAdjustmentsEnabled } }),
    false,
  ],
];

describe('CompositionList mounted layout', () => {
  before(async () => {
    setupDOM();
    restoreCopy = installKeyedI18n({ fillSlots: true });
    tempRoot = mkdtempSync(join(tmpdir(), 'fabricate-composition-list-'));
    symlinkSync(resolve(repoRoot, 'node_modules'), join(tempRoot, 'node_modules'), 'junction');
    for (const component of [
      // THE manager's labelled push-button. Restore and the warning Force add
      // both render it. Omitting a rendered `.svelte` HANGS the suite (# cancelled).
      'src/ui/svelte/components/IconButton.svelte',
      // THE shared overflow action menu, and the eyebrow its heading renders.
      'src/ui/svelte/components/Kicker.svelte',
      'src/ui/svelte/components/ActionMenu.svelte',
      // The product's one ordered list and the disclosure it renders. This loop has no
      // dependency validator, so omitting either reports the file as `# cancelled`.
      'src/ui/svelte/components/RowDisclosure.svelte',
      'src/ui/svelte/components/SortableList.svelte',
      'src/ui/svelte/apps/manager/environment/CompositionList.svelte',
      'src/ui/svelte/apps/manager/environment/RuntimeStatePill.svelte',
      'src/ui/svelte/apps/manager/environment/CompositionStatePill.svelte',
      'src/ui/svelte/apps/manager/environment/OverrideIndicator.svelte',
      'src/ui/svelte/components/SegmentedControl.svelte',
      'src/ui/svelte/components/Pagination.svelte',
      // The shared numeric stepper: the blind-weight cell renders it.
      'src/ui/svelte/components/Stepper.svelte',
      // A row's overrides body, and the switch it draws.
      'src/ui/svelte/components/StatusToggle.svelte',
      'src/ui/svelte/apps/manager/environment/CompositionOverrideBody.svelte',
    ]) {
      writeCompiledSvelte(component);
    }
    // The shared `<Select>`'s whole compiled closure.
    for (const selectModule of SELECT_COMPILED_MODULES) {
      writeCompiledSvelte(selectModule);
    }
    for (const modulePath of [
      // The ONE answer to "does this record compose into this environment?",
      // which this component imports for the four-state included set, plus the match
      // evaluator it delegates to; the second is import-free, so the pair closes that
      // subgraph. `CompositionStatePill` reaches the third — the per-state tone / glyph /
      // copy map extracted out of its own `<script>` so the vocabulary can be asserted
      // against it — and that one is import-free too. This suite hand-rolls its compile
      // loop with NO dependency validator, so omitting any of the three does not fail a
      // test: the whole file is reported as `# cancelled` behind one ERR_MODULE_NOT_FOUND
      // in the hook. `tests/components/record-inspector-node-max.test.js` registers the
      // same map through `createMountedComponentHarness`, whose closure validator names
      // the missing file instead.
      'src/systems/gatheringComposition.js',
      'src/systems/gatheringMatch.js',
      // `gatheringMatch.js` imports the shared scalar helpers. This loop has no
      // dependency validator, so omitting it does not fail an assertion — the whole file is
      // reported as `# cancelled` behind one ERR_MODULE_NOT_FOUND in the hook.
      'src/utils/scalars.js',
      'src/systems/gatheringRules.js', // `isRankedSelection`, the rank controls' gate, and its imports
      'src/systems/gatheringEventVisibility.js',
      'src/systems/gatheringResolutionMode.js',
      'src/systems/gatheringTaskModes.js',
      'src/utils/exportVersion.js',
      'src/ui/svelte/apps/manager/environment/compositionStateMeta.js',
      ...FOUNDRY_BRIDGE_RAW_MODULES,
      ...LOCALIZE_OR_RAW_MODULES,
      'src/ui/svelte/util/listReorderAnnouncement.js',
      'src/ui/svelte/components/stepperLabels.js',
      'src/ui/svelte/actions/dismissOnOutsideClick.js',
      // `ActionMenu`'s own import-free leaves: the portal action, the overlay-host resolver and
      // the pure placement helper. All three are reached only through the menu, so they arrived
      // in this tree with it.
      'src/ui/svelte/actions/portal.js',
      'src/ui/svelte/actions/anchoredPopover.js',
      'src/ui/svelte/util/overlayHost.js',
      'src/ui/svelte/util/actionMenuLayout.js',
      'src/gatheringImageDefaults.js',
      'src/ui/svelte/apps/manager/environment/recordNodePool.js',
    ]) {
      copyModule(modulePath);
    }
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`,
    // spread from the harness's own roster rather than copied so it cannot drift from it. The
    // four this tree already carries above are re-copied harmlessly.
    for (const modulePath of SEARCHABLE_POPOVER_RAW_MODULES) {
      copyModule(modulePath);
    }
    Component = (
      await import(
        pathToFileURL(
          join(tempRoot, 'src/ui/svelte/apps/manager/environment/CompositionList.svelte.js')
        ).href
      )
    ).default;
  });

  afterEach(() => {
    if (mounted) {
      unmount(mounted);
      mounted = null;
    }
    target?.remove();
    target = null;
  });

  after(() => {
    restoreCopy();
    teardownDOM();
    if (tempRoot) rmSync(tempRoot, { recursive: true, force: true });
  });

  it('task manual mode renders Included plus Available to add with action menus wired', async () => {
    const calls = [];
    await renderComposition({
      onInclude: (kind, id) => calls.push(['include', kind, id]),
      onForceInclude: (kind, id) => calls.push(['forceInclude', kind, id]),
      onExclude: (kind, id) => calls.push(['exclude', kind, id]),
      onOpenSource: (kind, id) => calls.push(['openSource', kind, id]),
    });

    assert.deepEqual(sectionNames(), ['included', 'available-to-add']);
    assert.deepEqual(rowIds('included'), ['included']);
    assert.deepEqual(rowIds('available-to-add'), ['candidate', 'nonmatching', 'disabled']);
    assert.ok(target.querySelector('[data-section="excluded"]') === null);
    assert.ok(target.querySelector('[data-section="non-matching"]') === null);
    assert.ok(
      !target.querySelector('[data-record-id^="excluded"]'),
      'manual task mode does not present excluded task rows'
    );

    const excludeQuick = quickAction('included', 'exclude');
    assert.ok(excludeQuick, 'included manual task rows render a quick remove action');
    assert.equal(excludeQuick.getAttribute('data-tooltip-text'), copy('QuickRemove'));
    assert.equal(excludeQuick.getAttribute('aria-label'), copy('QuickRemove'));
    assert.ok(excludeQuick.querySelector('.fa-ban'), 'quick remove uses the ban icon');
    excludeQuick.click();
    assert.deepEqual(calls.at(-1), ['exclude', 'task', 'included']);

    let menu = await openRowMenu('included');
    const removeItem = menu.querySelector('[data-menu-item="exclude"]');
    assert.ok(removeItem, 'included manual task menu exposes the removal action');
    assert.equal(removeItem.textContent.trim(), copy('Remove'));
    removeItem.click();
    assert.deepEqual(calls.at(-1), ['exclude', 'task', 'included']);

    const includeQuick = quickAction('candidate', 'include');
    assert.ok(includeQuick, 'matching available task rows render a quick add action');
    assert.equal(includeQuick.getAttribute('data-tooltip-text'), copy('QuickAdd'));
    assert.equal(includeQuick.getAttribute('aria-label'), copy('QuickAdd'));
    assert.ok(includeQuick.querySelector('.fa-circle-plus'), 'quick add uses the circle-plus icon');
    includeQuick.click();
    assert.deepEqual(calls.at(-1), ['include', 'task', 'candidate']);

    // A non-matching row in MANUAL mode is plainly added.
    const nonMatchingQuick = quickAction('nonmatching', 'include');
    assert.ok(
      nonMatchingQuick,
      'non-matching available task rows render the same quick add action'
    );
    assert.equal(nonMatchingQuick.getAttribute('data-tooltip-text'), copy('QuickAdd'));
    assert.equal(nonMatchingQuick.getAttribute('aria-label'), copy('QuickAdd'));
    nonMatchingQuick.click();
    assert.deepEqual(calls.at(-1), ['include', 'task', 'nonmatching']);
    assert.ok(
      !target.querySelector('[data-action="force-include"],[data-menu-item="force-include"]'),
      'and manual mode renders no force add anywhere: not on this row, not in any menu'
    );
    assert.ok(
      !target.querySelector('.manager-environment-force-include'),
      'nor the labelled one, which lives in the automatic-mode Non-matching section'
    );

    assert.ok(
      !target.querySelector('[data-record-id="disabled"] .manager-environment-comp-quick-action'),
      'library-disabled rows do not render a quick composition action'
    );

    menu = await openRowMenu('candidate');
    menu.querySelector('[data-menu-item="include"]').click();
    assert.deepEqual(calls.at(-1), ['include', 'task', 'candidate']);

    menu = await openRowMenu('nonmatching');
    menu.querySelector('[data-menu-item="include"]').click();
    assert.deepEqual(calls.at(-1), ['include', 'task', 'nonmatching']);

    menu = await openRowMenu('disabled');
    assert.deepEqual(menuTexts(menu), disabledNoteMenu('Task'));
    assert.ok(
      !menu.querySelector('[data-menu-item="include"]'),
      'the library gate precedes both modes, so a disabled record cannot be added'
    );
    assert.ok(
      !menu.querySelector('[data-menu-item="force-include"]'),
      'and no force can reach past it either'
    );
    menu.querySelectorAll('button').item(1).click();
    assert.deepEqual(calls.at(-1), ['openSource', 'task', 'disabled']);
  });

  it('the selected and unavailable included rows keep their state paint through the primitive', async () => {
    // A row's family class with no matching rule is a silent loss of paint that only the capture
    // selector reds, so both halves are asserted: the class the row emits and the rule painting it.
    await renderComposition({ selectedId: 'included' });

    const row = target.querySelector('[data-record-id="included"]');
    assert.ok(
      row.classList.contains('manager-environment-comp-entry'),
      'the included row carries its own family class beside the primitive`s row class'
    );
    assert.ok(row.classList.contains('is-selected'), 'and the selected row says so');
    assert.ok(
      row.classList.contains('is-unavailable') === false,
      'while an available record is not marked unavailable'
    );
    unmount(mounted);
    mounted = null;
    target.remove();
    await renderComposition({
      records: sampleRecords().map((entry) =>
        entry.id === 'included' ? { ...entry, runtimeState: 'unavailable' } : entry
      ),
    });
    assert.ok(
      target.querySelector('[data-record-id="included"]').classList.contains('is-unavailable'),
      'and an unavailable record says so'
    );

    const sheet = readStylesheet();
    for (const state of ['is-selected', 'is-unavailable']) {
      assert.ok(
        sheet.includes(`.manager-environment-comp-entry.${state} {`),
        `styles/fabricate.css paints \`.manager-environment-comp-entry.${state}\`. The class the ` +
          'row emits with no rule behind it is exactly the defect this clause exists to catch.'
      );
    }
  });

  it('task automatic mode retains Excluded and standalone Non-matching sections, and force-adds from the row menu', async () => {
    const calls = [];
    await renderComposition({
      kind: 'task',
      mode: 'automatic',
      onForceInclude: (kind, id) => calls.push(['forceInclude', kind, id]),
      onRestore: (kind, id) => calls.push(['restore', kind, id]),
    });

    assert.deepEqual(sectionNames(), ['included', 'excluded', 'non-matching']);
    assert.ok(
      !target.querySelector('[data-section="available-to-add"]'),
      'automatic mode has no Available to add list'
    );
    assert.deepEqual(rowIds('excluded'), ['excluded-nonmatching', 'excluded-matching']);
    assert.deepEqual(rowIds('non-matching'), ['disabled', 'nonmatching']);
    assert.ok(
      !target.querySelector('.manager-environment-comp-quick-action'),
      'automatic rows carry no icon-only quick actions'
    );

    // The row menu's include action. A guard demanding `mode === 'manual'` inside a section gated
    // `mode !== 'manual'` would render it in NO state at all; rendering it is half the contract,
    // and CLICKING it is the other half — a control that renders and calls nothing is no control.
    const menu = await openRowMenu('nonmatching');
    const forceAdd = menu.querySelector('[data-menu-item="force-include"]');
    assert.ok(Boolean(forceAdd), 'the automatic-mode Non-matching row menu offers Force add');
    assert.equal(forceAdd.textContent.trim(), copy('ForceAdd'));
    forceAdd.click();
    assert.deepEqual(calls.at(-1), ['forceInclude', 'task', 'nonmatching']);

    const excludedMenu = await openRowMenu('excluded-nonmatching');
    const restore = excludedMenu.querySelector('[data-menu-item="restore"]');
    assert.ok(Boolean(restore), 'the excluded row menu offers Restore');
    restore.click();
    assert.deepEqual(calls.at(-1), ['restore', 'task', 'excluded-nonmatching']);

    const disabledMenu = await openRowMenu('disabled');
    assert.deepEqual(menuTexts(disabledMenu), disabledNoteMenu('Task'));
    assert.ok(
      !disabledMenu.querySelector('[data-menu-item="force-include"]'),
      'a force cannot revive a library-disabled record, so the row offers a note instead'
    );
  });

  it('event manual mode renders Included plus Available to add with task-style quick actions', async () => {
    const calls = [];
    await renderComposition({
      kind: 'event',
      mode: 'manual',
      onInclude: (kind, id) => calls.push(['include', kind, id]),
      onForceInclude: (kind, id) => calls.push(['forceInclude', kind, id]),
      onExclude: (kind, id) => calls.push(['exclude', kind, id]),
      onOpenSource: (kind, id) => calls.push(['openSource', kind, id]),
    });

    assert.deepEqual(sectionNames(), ['included', 'available-to-add']);
    assert.deepEqual(rowIds('included'), ['included']);
    assert.deepEqual(rowIds('available-to-add'), ['candidate', 'nonmatching', 'disabled']);
    assert.ok(target.querySelector('[data-section="candidates"]') === null);
    assert.ok(target.querySelector('[data-section="excluded"]') === null);
    assert.ok(target.querySelector('[data-section="non-matching"]') === null);
    assert.ok(
      !target.querySelector('[data-sortable-grip]'),
      'all-drops event mode does not render rank handles'
    );
    assert.equal(
      target.querySelector('[data-record-id="included"]').getAttribute('draggable'),
      null,
      'all-drops event rows are not draggable'
    );

    const removeQuick = quickAction('included', 'exclude');
    assert.ok(removeQuick, 'included manual event rows render a quick remove action');
    assert.equal(removeQuick.getAttribute('data-tooltip-text'), copy('QuickRemove'));
    removeQuick.click();
    assert.deepEqual(calls.at(-1), ['exclude', 'event', 'included']);
    assert.ok(
      !target.querySelector(openSourceEvent('included')),
      'included manual event rows do not render a standalone edit-source action'
    );

    const includeQuick = quickAction('candidate', 'include');
    assert.ok(includeQuick, 'matching available event rows render a quick add action');
    includeQuick.click();
    assert.deepEqual(calls.at(-1), ['include', 'event', 'candidate']);

    const nonMatchingQuick = quickAction('nonmatching', 'include');
    assert.ok(
      nonMatchingQuick,
      'non-matching available event rows render the same quick add action'
    );
    nonMatchingQuick.click();
    assert.deepEqual(calls.at(-1), ['include', 'event', 'nonmatching']);

    // The absence assertion this file has always carried.
    assert.ok(
      !target.querySelector('.manager-environment-force-include'),
      'the labelled Force add belongs to automatic mode and must not render in manual mode'
    );
    assert.ok(
      !target.querySelector('[data-action="force-include"],[data-menu-item="force-include"]'),
      'and neither does its row-menu twin: manual mode is plain add and remove'
    );

    assert.ok(
      !target.querySelector('[data-record-id="disabled"] .manager-environment-comp-quick-action'),
      'library-disabled event rows do not render a quick composition action'
    );

    const menu = await openRowMenu('disabled');
    assert.deepEqual(menuTexts(menu), disabledNoteMenu('Event'));
    menu.querySelectorAll('button').item(1).click();
    assert.deepEqual(calls.at(-1), ['openSource', 'event', 'disabled']);
  });

  it('event highest-ranked mode renders rank handles only on included rows', async () => {
    const calls = [];
    await renderComposition({
      kind: 'event',
      eventSelectionMode: 'highestRankedDrop',
      records: [
        record('first', 'First', 'explicitlyIncluded', { runtimeState: 'available' }),
        record('second', 'Second', 'explicitlyIncluded', { runtimeState: 'available' }),
        record('blocked', 'Blocked', 'explicitlyIncluded', {
          runtimeState: 'unavailable',
          conditionsMet: false,
        }),
        record('forced', 'Forced', 'forceIncluded', { runtimeState: 'unavailable' }),
        record('candidate', 'Candidate', 'candidate', { matches: true }),
        record('nonmatching', 'Nonmatching', 'notMatching', { matches: false }),
        record('disabled', 'Disabled', 'libraryDisabled', { libraryEnabled: false, matches: true }),
      ],
      onReorder: (kind, from, to) => calls.push(['reorder', kind, from, to]),
    });

    // The included rows are the shared list's, so the grip, badge and rocker carry
    // its hooks, and `reorderable` decides whether a row is ranked.
    const dragSource = (row) => row.querySelector('[data-sortable-grip][draggable="true"]');
    const includedRow = target.querySelector('[data-section="included"] [data-record-id="first"]');
    assert.ok(Boolean(dragSource(includedRow)), 'included ranked event rows have a drag source');
    assert.ok(
      includedRow.querySelector('[data-sortable-grip] .fa-grip-vertical'),
      'included ranked event rows render the grip handle'
    );
    assert.ok(
      includedRow.querySelector('.fabricate-sortable-list-ordinal').textContent.includes('1'),
      'included ranked event rows render the rank number'
    );
    // Rendered rather than pinned in source, and the drag source is the list's GRIP —
    // not the whole row, whose expanded body is not something a GM drags.
    assert.ok(
      [...target.querySelectorAll('[data-section="included"] [data-record-id]')].every((row) =>
        Boolean(dragSource(row))
      ),
      'reorder drag is enabled only when event rank controls are active, and then on every row'
    );
    assert.ok(
      [...target.querySelectorAll('[data-section="included"] [data-record-id]')].every(
        (row) => !row.hasAttribute('draggable')
      ),
      'and the row itself is not a drag source'
    );
    const forcedRow = target.querySelector('[data-section="included"] [data-record-id="forced"]');
    assert.ok(
      Boolean(dragSource(forcedRow)),
      'force-included ranked event rows have a drag source'
    );
    assert.ok(
      forcedRow.querySelector('.fabricate-sortable-list-ordinal').textContent.includes('4'),
      'force-included rows receive their visible rank'
    );
    const blockedRow = target.querySelector('[data-section="included"] [data-record-id="blocked"]');
    assert.ok(
      Boolean(dragSource(blockedRow)),
      'condition-blocked included event rows have a drag source'
    );
    assert.ok(
      blockedRow.querySelector('.fabricate-sortable-list-ordinal').textContent.includes('3'),
      'condition-blocked included rows receive their visible rank'
    );

    assert.ok(
      !target.querySelector('[data-section="available-to-add"] [data-sortable-grip]'),
      'available-to-add events do not reserve a blank handle placeholder'
    );

    // The rocker replaces the menu's two hidden copies of the same act.
    const menu = await openRowMenu('first');
    assert.deepEqual(menuTexts(menu), [copy('OpenSourceEvent'), copy('Remove')], 'no move items');
    includedRow.querySelector('[data-sortable-move="down"]').click();
    assert.deepEqual(calls.at(-1), ['reorder', 'event', 0, 1]);
  });

  // The rarest modes order by chance, rank only breaking ties, so like all drops they don't rank.
  for (const mode of ['allDrops', 'rarestDrop', 'limitedRarestDrops']) {
    it(`event ${mode} mode hides rank controls and move actions`, async () => {
      await renderComposition({
        kind: 'event',
        eventSelectionMode: mode,
        records: [
          record('included', 'Included', 'explicitlyIncluded', { runtimeState: 'available' }),
          record('forced', 'Forced', 'forceIncluded', { runtimeState: 'unavailable' }),
        ],
      });

      assert.ok(!target.querySelector('.manager-environment-comp-head.has-rank-controls'));
      assert.ok(
        !target.querySelector('[data-sortable-grip]'),
        'no grip where the list does not order'
      );
      assert.ok(!target.querySelector('[data-sortable-move]'), 'and no rocker either');
      assert.ok(!target.querySelector('[draggable="true"]'));

      const menu = await openRowMenu('included');
      assert.deepEqual(menuTexts(menu), [copy('OpenSourceEvent'), copy('Remove')]);
    });
  }

  it('event limited-drops mode walks the rank order, so it ranks every included row', async () => {
    const blocked = { runtimeState: 'unavailable', conditionsMet: false };
    await renderComposition({
      kind: 'event',
      eventSelectionMode: 'limitedDrops',
      records: [
        record('included', 'Included', 'explicitlyIncluded', { runtimeState: 'available' }),
        record('blocked', 'Blocked', 'explicitlyIncluded', blocked),
        record('forced', 'Forced', 'forceIncluded', { runtimeState: 'unavailable' }),
      ],
    });
    const rows = [...target.querySelectorAll(':scope [data-section="included"] [data-record-id]')];
    assert.ok(rows.length === 3 && rows.every((row) => row.querySelector('[data-sortable-grip]')));
  });

  it('event automatic mode retains Excluded and standalone Non-matching sections, and renders the labelled Force add', async () => {
    const calls = [];
    await renderComposition({
      kind: 'event',
      mode: 'automatic',
      onForceInclude: (kind, id) => calls.push(['forceInclude', kind, id]),
    });

    assert.deepEqual(sectionNames(), ['included', 'excluded', 'non-matching']);
    assert.ok(
      !target.querySelector('[data-section="available-to-add"]'),
      'automatic mode has no Available to add list'
    );
    assert.ok(
      !target.querySelector('[data-section="candidates"]'),
      'nor a separate candidates list'
    );
    assert.deepEqual(rowIds('excluded'), ['excluded-nonmatching', 'excluded-matching']);
    assert.deepEqual(rowIds('non-matching'), ['disabled', 'nonmatching']);
    assert.ok(
      !target.querySelector('[data-section="excluded"] [data-sortable-grip]'),
      'excluded rows reserve no rank handle'
    );
    assert.ok(
      !target.querySelector('[data-section="non-matching"] [data-sortable-grip]'),
      'non-matching rows reserve no rank handle'
    );

    // THE `warning` role's first reachable call site.
    const forceAdd = target.querySelector(
      '[data-record-id="nonmatching"] .manager-environment-force-include'
    );
    assert.ok(
      Boolean(forceAdd),
      'the automatic-mode Non-matching list renders the labelled Force add'
    );
    assert.equal(forceAdd.textContent.trim(), copy('ForceAdd'));
    assert.ok(
      forceAdd.classList.contains('fabricate-button'),
      `the labelled Force add renders through the Button primitive, got ${forceAdd.className}`
    );
    assert.ok(
      forceAdd.classList.contains('is-warning-action'),
      `and carries the amber class the sheet actually declares, got ${forceAdd.className}`
    );
    assert.ok(
      !/\bis-warning\b(?!-action)/.test(forceAdd.className),
      `and not the misspelling that matches no rule at all, got ${forceAdd.className}`
    );
    forceAdd.click();
    assert.deepEqual(calls.at(-1), ['forceInclude', 'event', 'nonmatching']);
    // The positive half of the manual-mode absence above: the same selector does find the
    // standalone edit-source action where the list renders one.
    assert.ok(
      Boolean(target.querySelector(`:scope ${openSourceEvent('nonmatching')}`)),
      'a non-matching event row renders the standalone edit-source action'
    );

    assert.ok(
      !target.querySelector('[data-record-id="disabled"] .manager-environment-force-include'),
      'a library-disabled row gets the enable-in-library note instead, because no force can revive it'
    );
    assert.ok(
      mentions(
        target.querySelector('[data-record-id="disabled"]').textContent,
        `${EDITOR}.Composition.LibraryDisabledNote`
      ),
      'and that note is what it renders'
    );
  });

  describe('CompositionList row overrides', () => {
    it('opens one row at a time in every section, and opening selects the row', async () => {
      for (const [mode, ids] of [
        ['manual', ['included', 'candidate', 'nonmatching', 'disabled']],
        ['automatic', ['included', 'excluded-matching', 'nonmatching', 'disabled']],
      ]) {
        const selected = [];
        await renderComposition({
          mode,
          onSelect: (_kind, id) => {
            selected.push(id);
          },
        });
        for (const id of ids) {
          assert.ok(Boolean(openRow(id)), `${id} opens the overrides body`);
          assert.equal(selected.at(-1), id, `opening ${id} selects it`);
          assert.equal(
            target.querySelectorAll('.fab-row-disclosure[aria-expanded="true"]').length,
            1,
            'one row is open at a time'
          );
          let shown = 0;
          for (const body of target.querySelectorAll(BODIES)) {
            if (!body.hidden) {
              shown += 1;
              continue;
            }
            assert.ok(body.inert, `${body.id} is closed, hidden and inert`);
            assert.ok(
              !body.querySelector('[data-composition-override-body]'),
              `${body.id} mounts no editor while closed`
            );
          }
          assert.equal(shown, 1, `${id}: one body shows`);
        }
        unmount(mounted);
        mounted = null;
        target.remove();
      }
    });

    it('closes the open row when another row is selected, and keeps it when its own is', async () => {
      const selected = [];
      await renderComposition({
        mode: 'automatic',
        onSelect: (_kind, id) => {
          selected.push(id);
        },
      });
      const expanded = () => target.querySelectorAll('.fab-row-disclosure[aria-expanded="true"]');
      const select = (id) => {
        target.querySelector(`[data-record-id="${id}"] [data-action="select"]`).click();
        flushSync();
      };
      for (const open of ['included', 'excluded-matching']) {
        openRow(open);
        select(open);
        assert.equal(expanded().length, 1, `selecting ${open} keeps its own row open`);
        select('nonmatching');
        assert.equal(selected.at(-1), 'nonmatching');
        assert.equal(expanded().length, 0, `selecting another row closes ${open}`);
      }
    });

    it('clears a drop row back to its input, and names each row`s controls by the row', async () => {
      await renderComposition({
        mode: 'automatic',
        records: [overrideRecord('task', 'kept', 'explicitlyIncluded', true)],
        environment: environmentFor('task', 'kept', true, STORED),
      });
      const body = openRow('kept');
      const input = body.querySelector(adjustment('drop-a'));
      const clear = body.querySelector(clearButton('drop-a'));
      const named = { name: Object.keys(STORED)[0] };
      assert.equal(input.getAttribute('aria-label'), inspector('DropRateAdjustmentNamed', named));
      assert.equal(clear.getAttribute('aria-label'), inspector('ClearAdjustmentNamed', named));
      clear.focus();
      clear.click();
      flushSync();
      assert.ok(document.activeElement === input, 'focus lands on the cleared row`s input');
      const toggle = body.querySelector('[data-task-drop-rate-adjustments-toggle]');
      assert.equal(toggle.getAttribute('aria-label'), inspector('ApplyDropRateAdjustments'));
    });

    it('holds ArrowUp at +100, inside the row', async () => {
      const patches = [];
      const capped = overrideRecord('task', 'kept', 'explicitlyIncluded', true);
      capped.dropRateAdjustmentRows[0].adjustment = 100;
      await renderComposition({
        mode: 'automatic',
        records: [capped],
        environment: environmentFor('task', 'kept', true, { ...STORED, 'drop-a': 100 }),
        onUpdateEnvironment: (patch) => {
          patches.push(patch);
        },
      });
      const body = openRow('kept');
      let leaked = false;
      const foundry = () => {
        leaked = true;
      };
      document.addEventListener('keydown', foundry);
      const event = keyed(adjustment('drop-a'), 'ArrowUp')(body);
      document.removeEventListener('keydown', foundry);
      flushSync();
      assert.ok(event.defaultPrevented && !leaked, 'the key never reaches Foundry');
      assert.deepEqual(patches, [taskAdjusted('kept', { ...STORED, 'drop-a': 100 })]);
      assert.equal(body.querySelector(adjustment('drop-a')).value, '+100');
    });

    for (const [name, kind, act, expected, enabled = true, stored = STORED] of WRITERS) {
      it(`${kind} row writer: ${name}, from an included row and an excluded row`, async () => {
        for (const [id, state] of [
          ['kept', 'explicitlyIncluded'],
          ['dropped', 'excluded'],
        ]) {
          const patches = [];
          await renderComposition({
            kind,
            mode: 'automatic',
            records: [
              overrideRecord(kind, 'kept', 'explicitlyIncluded', enabled),
              overrideRecord(kind, 'dropped', 'excluded', enabled),
            ],
            environment: environmentFor(kind, id, enabled, stored),
            onUpdateEnvironment: (patch) => {
              patches.push(patch);
            },
          });
          const event = act(openRow(id), id);
          flushSync();
          assert.deepEqual(patches, [expected(id)], `${state}: ${name}, in one patch`);
          if (event instanceof KeyboardEvent) {
            assert.ok(event.defaultPrevented, `${state}: ${name} keeps the key from Foundry`);
          }
          unmount(mounted);
          mounted = null;
          target.remove();
        }
      });
    }
  });
});
