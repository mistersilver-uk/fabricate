// ratchet-exempt(file-size): the rise is prettier formatting the base's unformatted source (387 of its 389 new lines); no case was added
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';
import { createRawSnippet } from 'svelte';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { assertMatchesBaseline, normalizedMarkup } from '../helpers/markupBaseline.js';
import { ruleBody } from '../helpers/ruleBody.js';
import { ESSENCE_SLOT, OPEN_FACE_SLOTS } from '../helpers/runPrimitivesFixtures.js';
import { styleSourcesOf } from '../helpers/splitComponentStyles.js';
import {
  createMountedComponentHarness,
  OUTCOME_LADDER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const component = (name) => `src/ui/svelte/components/${name}.svelte`;
const RUN_ACTION_BAR_BASELINE = resolve(
  import.meta.dirname,
  '../fixtures/runActionBarBaseline.json'
);

function createHarness(name, dependencies = [], rawModules = []) {
  return createMountedComponentHarness({
    repoRoot,
    tmpPrefix: `fabricate-${name.toLowerCase()}-`,
    rawModules,
    compiledModules: [component(name), ...dependencies],
    componentPath: component(name),
  });
}

const runActionHarness = createHarness(
  'RunActionBar',
  [
    component('Button'),
    component('IconButton'),
    component('Kicker'),
    'src/ui/svelte/components/SegmentedControl.svelte',
  ],
  [...FOUNDRY_BRIDGE_RAW_MODULES, ...LOCALIZE_OR_RAW_MODULES, 'src/ui/svelte/util/appLocalizer.js']
);
const worldClockHarness = createHarness('WorldClockChip', [component('Chip')]);
const listRowHarness = createHarness('ListRow', [component('Medallion')]);
const chipHarness = createHarness('Chip');
const FOCUS_WHEN_ENABLED = ['src/ui/svelte/util/focusWhenEnabled.js'];
const slotRowHarness = createHarness(
  'SlotRow',
  [
    component('SlotTile'),
    component('ChoiceOptionList'),
    component('Medallion'),
    component('Kicker'),
  ],
  FOCUS_WHEN_ENABLED
);
const choiceListHarness = createHarness(
  'ChoiceOptionList',
  [component('Medallion'), component('Kicker')],
  FOCUS_WHEN_ENABLED
);
const essenceHarness = createHarness('EssencePool', [
  component('FillBar'),
  component('Meter'),
  component('Medallion'),
  component('Stepper'),
]);
const progressHarness = createHarness(
  'RunProgress',
  [component('FillBar'), component('Kicker'), component('StageBars')],
  [...FOUNDRY_BRIDGE_RAW_MODULES]
);
const stageNavHarness = createHarness(
  'StageNav',
  [component('IconButton'), component('Button')],
  ['src/ui/svelte/util/appLocalizer.js']
);
const resultModules = ['ListRow', 'Medallion', 'Chip'].map(component);
const stageCardHarness = createHarness('StageCard', [...resultModules, component('Kicker')]);
const yieldHarness = createHarness('YieldScale', [...resultModules, component('Kicker')]);
const outcomeHarness = createHarness(
  'OutcomeLadder',
  ['Medallion', 'Chip', 'Kicker'].map(component),
  OUTCOME_LADDER_RAW_MODULES
);
const pagerHarness = createHarness('Pagination', PAGINATION_COMPILED_MODULES, [
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/util/appLocalizer.js',
]);
const harnesses = [
  runActionHarness,
  worldClockHarness,
  listRowHarness,
  chipHarness,
  slotRowHarness,
  choiceListHarness,
  essenceHarness,
  progressHarness,
  stageNavHarness,
  stageCardHarness,
  yieldHarness,
  outcomeHarness,
  pagerHarness,
];

function flushRender() {
  return new Promise((done) => setTimeout(done, 0));
}

function sourceOf(name) {
  return styleSourcesOf(component(name))
    .map((path) => readFileSync(resolve(repoRoot, path), 'utf8'))
    .join('\n')
    .replaceAll('\r\n', '\n')
    .replaceAll(/\/\*[\s\S]*?\*\//gu, '');
}

function expectGeometry(name, selector, declarations) {
  const body = ruleBody(sourceOf(name), selector);
  assert.notEqual(body, null, `${name} declares ${selector}`);
  for (const declaration of declarations) {
    assert.match(body, declaration, `${name} ${selector} keeps ${declaration}`);
  }
}

describe('run primitives mounted behavior', () => {
  before(async () => {
    for (const harness of harnesses) await harness.setup();
  });

  after(async () => {
    for (const harness of harnesses) harness.remount();
    await flushRender();
    for (const harness of harnesses) harness.teardown();
  });

  it('opts out of the shared cut without coercing unknown row outcomes or losing recorded fields', async () => {
    yieldHarness.remount();
    const props = {
      roll: 12,
      entries: [
        { id: 'known', name: 'Known', chance: 90, qty: 0, rawRoll: 12, cleared: true },
        { id: 'unknown', name: 'Unknown', chance: null, qty: null, rawRoll: 94, cleared: null },
      ],
      labels: {
        evidence: (entry) => `Raw ${entry.rawRoll}`,
        quantity: (entry) => entry.qty ?? 'Not recorded',
      },
    };
    const target = await yieldHarness.mount({ ...props, rollModel: 'perRow' });
    assert.ok(!target.querySelector('[data-yield-cut]'));
    assert.match(target.querySelector('[data-yield-entry="known"]').textContent, /Raw 12.*0/);
    assert.match(
      target.querySelector('[data-yield-entry="unknown"]').textContent,
      /Raw 94.*Not recorded/
    );
    assert.equal(
      target.querySelector('[data-yield-entry="unknown"]').classList.contains('is-missed'),
      false
    );
    await yieldHarness.setProps({ ...props, rollModel: 'unknown' });
    assert.ok(!target.querySelector('[data-yield-cut]'));
    await yieldHarness.setProps({ ...props, rollModel: 'shared' });
    assert.equal(target.querySelector('[data-yield-shared-roll]').textContent.trim(), '12');
    assert.ok(!target.querySelector('[data-yield-cut]'));
    await yieldHarness.setProps({
      ...props,
      entries: props.entries.map((entry) => ({ ...entry, cleared: true })),
      rollModel: 'shared',
    });
    assert.equal(target.querySelectorAll('[data-yield-cut]').length, 1);
  });

  it('keeps the default pager face and opts into compact without changing its named controls', async () => {
    const props = {
      totalCount: 12,
      pageSize: 4,
      pageSizeOptions: [4, 6, 12],
      persistent: true,
      ariaLabel: 'Finished runs',
      navLabel: 'Finished pages',
    };
    const target = await pagerHarness.mount(props);
    assert.ok(!target.querySelector('[data-pagination-compact], .manager-pagination-hidden'));
    const page = target.querySelector('[data-pagination-page]').textContent;
    await pagerHarness.setProps({ ...props, density: 'compact' });
    assert.equal(target.querySelector('[data-pagination-page]').textContent, page);
    assert.equal(target.querySelector('section').getAttribute('aria-label'), props.ariaLabel);
    assert.equal(target.querySelector('nav').getAttribute('aria-label'), props.navLabel);
    assert.equal(target.querySelector('[data-pagination-prev]').disabled, true);
    assert.equal(target.querySelector('[data-pagination-next]').disabled, false);
    const caption = target.querySelector('[data-pagination-size]').getAttribute('aria-labelledby');
    assert.ok(target.querySelector(`[id="${caption}"]`)?.textContent.trim());
    pagerHarness.remount();
  });

  it('draws the pager default copy by key and fills its range and page slots from the counts', async () => {
    const restore = installKeyedI18n({ fillSlots: true });
    try {
      const { APP_LOCALIZER } = await pagerHarness.loadRawModule(
        'src/ui/svelte/util/appLocalizer.js'
      );
      const context = new Map([[APP_LOCALIZER, (key) => game.i18n.localize(key)]]);
      const target = await pagerHarness.mount(
        {
          totalCount: 14,
          pageSize: 4,
          pageSizeOptions: [4, 6, 14],
          pageIndex: 2,
          persistent: true,
        },
        { context }
      );
      const copy = (key) => `FABRICATE.Admin.Manager.Pagination.${key}`;
      assert.equal(
        target.querySelector('section').getAttribute('aria-label'),
        rendered(copy('Label'))
      );
      assert.equal(
        target.querySelector('nav').getAttribute('aria-label'),
        rendered(copy('Navigation'))
      );
      assert.equal(
        target.querySelector('[data-pagination-summary]').textContent.trim(),
        rendered(copy('Range'), { first: 9, last: 12, total: 14 })
      );
      assert.equal(
        target.querySelector('[data-pagination-page]').textContent.trim(),
        rendered(copy('PageOf'), { page: 3, total: 4 })
      );
      assert.equal(
        target.querySelector('[data-pagination-prev]').getAttribute('aria-label'),
        rendered(copy('Previous'))
      );
      assert.equal(
        target.querySelector('[data-pagination-next]').getAttribute('aria-label'),
        rendered(copy('Next'))
      );
      const caption = target
        .querySelector('[data-pagination-size]')
        .getAttribute('aria-labelledby');
      assert.equal(
        target.querySelector(`[id="${caption}"]`).textContent.trim(),
        rendered(copy('PerPage'))
      );
      pagerHarness.remount();
    } finally {
      restore();
    }
  });

  it('acts on completion, busy primary, pause, and the in-bar cancellation decision', async () => {
    const calls = [];
    const common = {
      run: { id: 'run-1', paused: false },
      runLabel: 'Forge Iron Rivets',
      cancel: {
        ariaLabel: 'Cancel Forge Iron Rivets',
        prompt: 'Cancel this run?',
        confirmLabel: 'Cancel the whole run',
        keepLabel: 'Keep it',
      },
      pause: { label: 'Pause', ariaLabel: 'Pause Forge Iron Rivets', enabled: true },
      resume: { label: 'Resume', ariaLabel: 'Resume Forge Iron Rivets' },
      primary: { label: 'Roll check', icon: 'fas fa-dice-d20', enabled: true },
      completion: {
        label: 'Complete',
        ariaLabel: 'How Forge Iron Rivets completes',
        value: 'manual',
        options: [
          { value: 'manual', label: 'By hand', icon: 'fas fa-hand-pointer' },
          { value: 'worldTime', label: 'As time passes', icon: 'fas fa-bolt' },
        ],
        onChange: (value) => {
          calls.push(['completion', value]);
        },
      },
      onPrimary: () => {
        calls.push(['primary']);
      },
      onPause: () => {
        calls.push(['pause']);
      },
      onResume: () => {
        calls.push(['resume']);
      },
      onCancel: () => {
        calls.push(['cancel']);
      },
    };

    const target = await runActionHarness.mount(common);
    assert.deepEqual(
      [
        ...target.querySelectorAll(
          '[data-run-action-bar] > [data-run-action], [data-run-action-bar] > [data-run-completion]'
        ),
      ].map((control) => control.getAttribute('data-run-action') || 'completion'),
      ['cancel-arm', 'pause', 'completion', 'primary'],
      'the four action families keep their fixed order'
    );
    const completionRow = target.querySelector('[data-run-completion]');
    assert.equal(
      completionRow.querySelector(':scope > .fab-kicker').textContent,
      common.completion.label
    );
    assert.equal(
      completionRow.querySelectorAll(':scope > :not(.fab-kicker):not([data-run-completion-switch])')
        .length,
      0,
      'the completion holds only the shared kicker and the switch'
    );
    assert.deepEqual(
      [
        ...target
          .querySelector('[data-run-completion-switch]')
          .querySelectorAll('.manager-segment-label'),
      ].map((label) => label.textContent),
      common.completion.options.map((option) => option.label),
      'the completion switch draws each option’s already-localized label'
    );
    const completion = target.querySelector('input[value="worldTime"]');
    completion.click();
    await flushRender();
    assert.deepEqual(calls.shift(), ['completion', 'worldTime']);

    target.querySelector('[data-run-action="primary"]').click();
    assert.deepEqual(calls.shift(), ['primary']);

    target.querySelector('[data-run-action="pause"]').click();
    assert.deepEqual(calls.shift(), ['pause']);

    const cancelArm = target.querySelector('[data-run-action="cancel-arm"]');
    assert.equal(cancelArm.getAttribute('data-tooltip-text'), common.cancel.ariaLabel);
    assert.ok(!cancelArm.hasAttribute('title'), 'the cancel’s name is its tooltip');
    cancelArm.click();
    await flushRender();
    assert.ok(
      target.querySelector('[data-run-cancel-decision]'),
      'cancel decision appears in the bar'
    );
    assert.ok(
      !target.querySelector('[data-run-action="primary"]'),
      'primary withdraws while cancel is armed'
    );
    assert.ok(
      !target.querySelector('[data-run-action="pause"]'),
      'pause withdraws while cancel is armed'
    );
    assert.ok(
      !target.querySelector('[data-run-completion]'),
      'completion switch withdraws while armed'
    );

    target.querySelector('[data-run-action="cancel-keep"]').click();
    await flushRender();
    assert.ok(
      target.querySelector('[data-run-action="primary"]'),
      'keeping restores sibling actions'
    );

    target.querySelector('[data-run-action="cancel-arm"]').click();
    await flushRender();
    target.querySelector('[data-run-action="cancel-confirm"]').click();
    assert.deepEqual(calls.shift(), ['cancel']);
    runActionHarness.remount();

    const busy = await runActionHarness.mount({
      ...common,
      primary: { ...common.primary, busy: true, busyLabel: 'Rolling check…' },
    });
    const busyPrimary = busy.querySelector('[data-run-action="primary"]');
    // Busy keeps the tab stop: aria-disabled, never `disabled`, and the press no-ops.
    assert.equal(busyPrimary.disabled, false);
    assert.equal(busyPrimary.getAttribute('aria-disabled'), 'true');
    assert.equal(busyPrimary.getAttribute('aria-busy'), 'true');
    assert.match(busyPrimary.textContent, /Rolling check/u);
    busyPrimary.click();
    assert.equal(calls.length, 0, 'a busy primary swallows the press');
    runActionHarness.remount();

    const paused = await runActionHarness.mount({
      ...common,
      run: { id: 'run-1', paused: true },
    });
    assert.deepEqual(
      [...paused.querySelectorAll('[data-run-action-bar] > [data-run-action]')].map((control) =>
        control.getAttribute('data-run-action')
      ),
      ['cancel-arm', 'resume'],
      'a paused run exposes only cancel and resume'
    );
    paused.querySelector('[data-run-action="resume"]').click();
    assert.deepEqual(calls.shift(), ['resume']);
    runActionHarness.remount();

    const waiting = await runActionHarness.mount({
      ...common,
      pause: { ...common.pause, enabled: false, reason: 'Nothing is counting down' },
      primary: {
        ...common.primary,
        enabled: false,
        reason: 'The clock has not reached this stage',
      },
    });
    const waitingPrimary = waiting.querySelector('[data-run-action="primary"]');
    assert.equal(waitingPrimary.disabled, true);
    assert.equal(waitingPrimary.hasAttribute('aria-busy'), false);
    assert.equal(waitingPrimary.title, 'The clock has not reached this stage');
    assert.equal(waiting.querySelector('[data-run-action="pause"]').disabled, true);

    for (const control of waiting.querySelectorAll('button')) {
      assert.equal(control.getAttribute('data-keyboard-focus'), 'true');
    }
    expectGeometry(
      'RunActionBar',
      '.fab-run-action-bar,\n  .fab-run-begin-decision,\n  .fab-run-cancel-decision',
      [/gap:\s*var\(--fab-space-2\)/u]
    );
    expectGeometry('RunActionBar', ':global(.fab-run-action-control)', [
      /height:\s*34px/u,
      /border-radius:\s*9px/u,
    ]);
    // The controls cluster at the end of the line, Cancel beside the begin or primary control.
    expectGeometry('RunActionBar', '.fab-run-action-bar', [/justify-content:\s*flex-end/u]);
    assert.equal(
      ruleBody(sourceOf('RunActionBar'), '.fab-run-begin-decision,\n  .fab-run-cancel-decision'),
      null,
      'no decision carries an auto margin of its own'
    );
    // An unbounded prompt sentence would size the header as a `flex: 0 1 auto` item and push
    // the Begin/Cancel button off the card's right edge. Taking its own line keeps the buttons
    // — not the prose — in control of the bar's width.
    expectGeometry('RunActionBar', '.fab-run-begin-prompt,\n  .fab-run-cancel-prompt', [
      /flex:\s*1 1 100%/u,
      /border:\s*1px solid var\(--fab-border\)/u,
      /background:\s*var\(--fab-bg-1\)/u,
    ]);
  });

  it('routes `cancel.title` to the cancel’s tooltip rather than a native title', async () => {
    const target = await runActionHarness.mount({
      run: { id: 'run-1' },
      runLabel: 'Minor Elixir of Mending',
      primary: { label: 'Roll check', enabled: true },
      cancel: { title: 'Cancel and refund the stamina' },
    });
    const cancelArm = target.querySelector('[data-run-action="cancel-arm"]');
    assert.equal(cancelArm.getAttribute('data-tooltip-text'), 'Cancel and refund the stamina');
    assert.equal(cancelArm.getAttribute('aria-label'), 'Minor Elixir of Mending');
    assert.ok(!cancelArm.hasAttribute('title'));
  });

  /** Arming unmounts the control that was activated and replaces the whole row. */
  it('moves focus to the safe default on arming, announces the pair, and disarms on Escape', async () => {
    const target = await runActionHarness.mount({
      run: { id: 'run-1' },
      runLabel: 'Minor Elixir of Mending',
      primary: { label: 'Roll check', enabled: true },
      cancel: { confirmLabel: 'Yes, cancel', keepLabel: 'Keep crafting' },
    });
    target.querySelector('[data-run-action="cancel-arm"]').click();
    await flushRender();

    const decision = target.querySelector('[data-run-cancel-decision]');
    const keep = target.querySelector('[data-run-action="cancel-keep"]');
    assert.equal(decision.getAttribute('role'), 'group', 'the confirmation announces itself');
    assert.equal(decision.getAttribute('aria-label'), 'Yes, cancel');
    assert.ok(
      target.ownerDocument.activeElement === keep,
      'and focus is on the non-destructive default, never on the body'
    );

    const view = target.ownerDocument.defaultView;
    keep.dispatchEvent(
      new view.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    await flushRender();
    assert.ok(
      !target.querySelector('[data-run-cancel-decision]'),
      'Escape disarms the confirmation'
    );
    assert.ok(target.querySelector('[data-run-action="cancel-arm"]'), 'and the row comes back');
  });

  it('renders the armed cancel prompt beneath its controls, not inside the decision', async () => {
    // The prompt takes its own line beneath `Yes, cancel` / `Keep crafting` rather than sitting
    // inside the decision.
    const target = await runActionHarness.mount({
      run: { id: 'run-1' },
      runLabel: 'Minor Elixir of Mending',
      primary: { label: 'Roll check', enabled: false },
      cancel: {
        confirmLabel: 'Yes, cancel',
        keepLabel: 'Keep crafting',
        prompt: 'The consumed ingredients and currency will be returned.',
      },
      armed: true,
    });
    const decision = target.querySelector('[data-run-cancel-decision]');
    const prompt = target.querySelector('[data-run-cancel-prompt]');
    assert.ok(decision, 'the cancel decision renders');
    assert.ok(prompt, 'the prompt renders');
    assert.equal(decision.contains(prompt), false, 'the prompt is not inside the decision');
    assert.deepEqual(
      [...decision.querySelectorAll('[data-run-action]')].map((node) => node.dataset.runAction),
      ['cancel-confirm', 'cancel-keep'],
      'so the decision is the two controls and nothing else, on one line'
    );
    const bar = target.querySelector('[data-run-action-bar]');
    const order = [...bar.children];
    assert.ok(
      order.indexOf(prompt) > order.indexOf(decision),
      'and it follows the decision, so it reads as a callout beneath the controls'
    );
  });

  it('renders the begin prompt beneath the controls, not inside the decision', async () => {
    // The prompt sits outside `.fab-run-begin-decision`: inside it, the prompt would wrap above
    // the button and the controls would stay bunched left. DOM order is what this asserts, since
    // a geometry pin alone would pass on that shape too.
    const target = await runActionHarness.mount({
      run: { id: 'run-1' },
      runLabel: 'Minor Elixir of Mending',
      primary: { label: 'Roll check', enabled: false },
      begin: { label: 'Begin step', enabled: true, prompt: 'Begins the step now.' },
    });
    const decision = target.querySelector('[data-run-begin]');
    const prompt = target.querySelector('[data-run-begin-prompt]');
    assert.ok(decision, 'the begin decision renders');
    assert.ok(prompt, 'the prompt renders');
    assert.equal(decision.contains(prompt), false, 'the prompt is not inside the decision');
    const bar = target.querySelector('[data-run-action-bar]');
    const order = [...bar.children];
    assert.ok(
      order.indexOf(prompt) > order.indexOf(decision),
      'and it follows the decision, so it reads as a callout beneath the controls'
    );
  });

  it('adds repeated essence needs before evaluating a shared physical allocation', async () => {
    const target = await essenceHarness.mount({
      thresholds: [2, 2].map((amount) => ({
        essence: 'fire',
        amount,
        sources: [{ id: 'ember', label: 'Ember' }],
      })),
      allocation: { ember: 1 },
      yield: () => 2,
      spare: () => 1,
      held: () => 2,
      incrementLabel: () => 'More ember',
    });
    assert.equal(target.querySelectorAll('[data-essence-total="fire"]').length, 1);
    assert.match(target.querySelector('[data-essence-total="fire"]').textContent, /2 \/ 4/);
    assert.equal(target.querySelector('[aria-label="More ember"]').disabled, false);
    target.querySelector('[aria-label="More ember"]').click();
    await flushRender();
    assert.match(target.querySelector('[data-essence-total="fire"]').textContent, /4 \/ 4/);
    assert.equal(target.querySelector('[aria-label="More ember"]').disabled, true);
    essenceHarness.remount();
  });

  it('states the world clock as a read-only 28px info chip', async () => {
    const target = await worldClockHarness.mount({ label: 'World clock', value: 'Day 14 · 08:00' });
    const chip = target.querySelector('[data-world-clock]');
    assert.equal(chip.textContent.replaceAll(/\s+/gu, ' ').trim(), 'World clock Day 14 · 08:00');
    assert.ok(!chip.querySelector('button'), 'the player clock has no control');
    assert.ok(chip.classList.contains('is-clock'));
    // One flex child holds one line box, and that line holds the glyph and its text spans.
    assert.deepEqual(
      [...chip.children].map((node) => node.tagName),
      ['SPAN']
    );
    const line = chip.querySelector('.fab-world-clock-line');
    assert.deepEqual(
      [...line.children].map((node) => node.tagName),
      ['I', 'SPAN', 'SPAN']
    );
    expectGeometry('WorldClockChip', '.fab-world-clock-line', [
      /display:\s*flex/u,
      /align-items:\s*baseline/u,
      /gap:\s*var\(--fab-space-2\)/u,
    ]);
    expectGeometry('Chip', '.manager-chip.is-clock', [
      /height:\s*28px/u,
      /min-height:\s*28px/u,
      /border-radius:\s*7px/u,
      /padding:\s*0 var\(--fab-space-2\)/u,
      /gap:\s*var\(--fab-space-2\)/u,
    ]);
  });

  it('uses canonical list line-height across bordered, bare and icon-only chip siblings', async () => {
    for (const props of [
      { tone: 'positive' },
      { tone: 'danger' },
      { emphasis: 'bare' },
      { iconOnly: true, 'aria-label': 'Blocked' },
    ]) {
      chipHarness.remount();
      const children = props.iconOnly
        ? undefined
        : createRawSnippet(() => ({ render: () => '<span>Recorded status</span>' }));
      const target = await chipHarness.mount({
        density: 'list',
        icon: 'fas fa-check',
        children,
        ...props,
      });
      assert.ok(target.querySelector('.manager-chip.is-list'));
      if (!props.iconOnly) assert.match(target.textContent, /Recorded status/);
    }
    expectGeometry('Chip', '.manager-chip.is-list', [
      /line-height:\s*1\.6/u,
      /font-size:\s*9px/u,
      /font-weight:\s*600/u,
    ]);
    expectGeometry('Chip', '.manager-chip.is-icon-only.is-list', [
      /width:\s*15px/u,
      /height:\s*15px/u,
    ]);
    chipHarness.remount();
  });

  it('opts dense cards into truncation while retaining full names and occurrence evidence', async () => {
    const name = 'A long hammer name with a distinct physical source'.repeat(3);
    const detail = 'Stage 1: ×1; Stage 3: ×2 · Broken';
    const target = await listRowHarness.mount({ name, detail, quantity: null });
    assert.ok(!target.querySelector('.is-truncated'));
    await listRowHarness.setProps({ name, detail, quantity: null, truncateName: true });
    assert.ok(target.querySelector('.fabricate-list-row.is-truncated'));
    assert.equal(target.querySelector('.fabricate-list-row-name').title, name);
    assert.equal(target.querySelector('.fabricate-list-row-detail').title, detail);
    assert.equal(target.querySelector('.fabricate-list-row-detail').textContent, detail);
    assert.ok(!target.querySelector('.fabricate-list-row-quantity'));
    listRowHarness.remount();
  });

  it('opens one choice below the slot row, chooses spare stock, and locks to images', async () => {
    const choices = [];
    const requirements = [
      {
        id: 'fixed',
        kind: 'fixed',
        componentId: 'charcoal',
        label: 'Charcoal',
        needed: 1,
        icon: 'fas fa-fire',
      },
      {
        id: 'binder',
        kind: 'choice',
        label: 'Any binder',
        needed: 1,
        openLabel: 'Choose a binder',
        affordanceLabel: '1 of 3',
        candidates: [
          { id: 'resin', label: 'Pine Resin', icon: 'fas fa-leaf' },
          { id: 'glass', label: 'Duskglass', icon: 'fas fa-flask' },
          { id: 'ash', label: 'Bone Ash', icon: 'fas fa-bone' },
        ],
      },
    ];
    const held = (id) => ({ charcoal: 4, resin: 3, glass: 2 })[id] ?? 0;
    const claimed = (id) => (id === 'glass' ? 2 : 0);
    const target = await slotRowHarness.mount({
      requirements,
      held,
      claimed,
      openSlot: '',
      onOpen: () => {},
      onChoose: (slotId, componentId) => {
        choices.push([slotId, componentId]);
      },
      slotLabel: (slot) => slot.openLabel || slot.label,
      choiceLabel: 'Choose a component',
      candidateSummary: (count) => `${count} can fill this slot`,
      candidateReading: ({ held: count, needed, spare }) =>
        `${count} held · needs ${needed}${spare < needed ? ' · none spare' : ''}`,
    });

    target.querySelector(':scope [data-slot-id="binder"] button').click();
    await flushRender();
    assert.ok(target.querySelector('[data-choice-options="binder"]'), 'the chooser opens in flow');
    const unavailable = target.querySelector('[data-choice-id="glass"]');
    assert.equal(unavailable.disabled, true, 'stage claims, not held stock, disable a candidate');
    const short = target.querySelector('[data-choice-id="ash"]');
    assert.equal(short.disabled, false, 'a candidate held short of the need is still offered');
    assert.equal(
      target.querySelectorAll(
        ':scope [data-choice-options="binder"] [role="radiogroup"] [role="radio"]'
      ).length,
      3
    );
    target.querySelector('[data-choice-id="resin"]').click();
    assert.deepEqual(choices, [['binder', 'resin']]);
    assert.equal(
      target.querySelectorAll('[data-choice-options]').length,
      1,
      'only one chooser is rendered'
    );
    expectGeometry('SlotTile', '.fab-slot-tile-shell', [/width:\s*56px/u]);
    expectGeometry('SlotTile', '.fab-slot-tile', [
      /width:\s*56px/u,
      /height:\s*56px/u,
      /border-radius:\s*11px/u,
    ]);
    expectGeometry('ChoiceOptionList', '.fab-choice-option', [
      /height:\s*44px/u,
      /border-radius:\s*11px/u,
    ]);
    slotRowHarness.remount();

    const locked = await slotRowHarness.mount({
      requirements: [...requirements, ESSENCE_SLOT],
      held,
      claimed,
      locked: true,
      slotLabel: (slot) => slot.label,
    });
    assert.equal(locked.querySelectorAll(':scope [data-slot-id] [role="img"]').length, 3);
    assert.ok(!locked.querySelector('button'), 'rolled slots expose no controls');
  });

  it('paints a partly delivered essence with the partial face, never short', async () => {
    const essence = (id, poolsMet, poolsRequired, poolsStarted) => ({
      ...ESSENCE_SLOT,
      id,
      poolsMet,
      poolsRequired,
      poolsStarted,
      available: poolsMet >= poolsRequired,
    });
    const target = await slotRowHarness.mount({
      requirements: [
        essence('met', 1, 1, 1),
        essence('started', 0, 1, 1),
        // A caller that counts only met pools still paints one of two partial.
        essence('one-of-two', 1, 2, undefined),
        essence('untouched', 0, 1, 0),
      ],
      slotLabel: (slot) => slot.label,
    });
    const shells = [...target.querySelectorAll(':scope [data-slot-id] .fab-slot-tile-shell')];
    assert.deepEqual(
      shells.map((shell) => shell.dataset.slotState),
      ['met', 'partial', 'partial', 'short']
    );
    for (const shell of shells.slice(1, 3)) {
      const tile = shell.querySelector('.fab-slot-tile');
      assert.ok(tile.classList.contains('is-partial') && !tile.classList.contains('is-short'));
      assert.ok(shell.querySelector('.fab-slot-pip').classList.contains('is-ratio'));
    }
  });

  const mountOpenFaces = () =>
    slotRowHarness.mount({
      requirements: OPEN_FACE_SLOTS,
      held: () => 1,
      slotLabel: (slot) => slot.label,
    });
  const slotTile = (target, id) =>
    target.querySelector(`:scope [data-slot-id="${id}"] .fab-slot-tile`);

  it('rings an unchosen slot with no glyph, and keeps every supplied glyph', async () => {
    const target = await mountOpenFaces();
    const open = slotTile(target, 'unchosen');
    const ring = open.querySelector(':scope .fab-medallion i');
    assert.ok(ring.matches('.fa-regular.fa-circle') && !ring.matches('.fas'), ring.className);
    assert.ok(open.classList.contains('is-unpicked'));
    const medallionStyle = open.querySelector(':scope .fab-medallion').getAttribute('style');
    assert.match(medallionStyle, /--fab-medallion-glyph:\s*15px/u);

    const iconic = slotTile(target, 'iconic');
    assert.equal(iconic.closest('[data-slot-state]').dataset.slotState, 'open');
    assert.ok(iconic.querySelector(':scope .fab-medallion i').matches('.fas.fa-leaf'));
    assert.ok(
      !iconic.classList.contains('is-unpicked'),
      "the caller's own glyph keeps its ink and size"
    );

    const fixed = slotTile(target, 'fixed');
    assert.ok(
      fixed.querySelector(':scope .fab-medallion i').matches('.fas.fa-circle'),
      'only the open face draws the ring'
    );
    assert.ok(!fixed.classList.contains('is-unpicked'));
    slotRowHarness.remount();
  });

  it('inks the empty ring --fab-accent-text and a met default glyph --fab-accent', async () => {
    const target = await mountOpenFaces();
    const styles = [...globalThis.document.head.querySelectorAll('style')].map(
      (node) => node.textContent
    );
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.setContent(`<!doctype html><html><head><meta charset="utf-8">
        <style>${readStylesheet()}</style>
        <style>${styles.join('\n')}</style></head>
        <body><div class="fabricate fabricate-app" data-fabricate-theme="fabricate">
        ${target.innerHTML}
        <span data-probe="accent-text" style="color:var(--fab-accent-text)"></span>
        <span data-probe="accent" style="color:var(--fab-accent)"></span></div></body></html>`);
      const ink = await page.evaluate(() => {
        const color = (selector) => getComputedStyle(document.querySelector(selector)).color;
        return {
          ring: color('[data-slot-id="unchosen"] .fab-medallion i'),
          met: color('[data-slot-id="fixed"] .fab-medallion i'),
          accentText: color('[data-probe="accent-text"]'),
          accent: color('[data-probe="accent"]'),
        };
      });
      assert.equal(ink.ring, ink.accentText);
      assert.equal(ink.met, ink.accent);
      assert.notEqual(ink.accentText, ink.accent, 'the probes tell the two inks apart');
    } finally {
      await browser.close();
      slotRowHarness.remount();
    }
  });

  // The library's candidate list (library.html §SlotRow): held stylus, chalk; Duskglass held but
  // claimed elsewhere by the stage; ash held short of the need.
  const binderStock = { stylus: 2, chalk: 5, dusk: 2, ash: 0 };
  function mountBinderChoices(chosen, selectedId = 'stylus') {
    return choiceListHarness.mount({
      slotId: 'binder',
      options: ['stylus', 'chalk', 'dusk', 'ash'].map((id) => ({ id, label: `${id} stock` })),
      needed: 1,
      selectedId,
      held: (id) => binderStock[id] ?? 0,
      claimed: (id) => (id === 'dusk' ? 2 : 0),
      onChoose: (slotId, id) => {
        chosen.push([slotId, id]);
      },
      label: 'Choose a component',
      candidateReading: ({ held, needed }) => `${held} held · needs ${needed}`,
    });
  }

  it('is one single-select radiogroup that disables only a candidate claimed elsewhere', async () => {
    const chosen = [];
    const target = await mountBinderChoices(chosen);
    const group = target.querySelector(':scope [data-choice-options="binder"] [role="radiogroup"]');
    assert.equal(group.getAttribute('aria-label'), 'Choose a component');
    const [stylus, chalk, dusk, ash] = group.querySelectorAll('[role="radio"]');
    assert.deepEqual(
      [stylus, chalk, dusk, ash].map((radio) => [
        radio.getAttribute('aria-checked'),
        radio.getAttribute('tabindex'),
        radio.disabled,
        radio.dataset.keyboardFocus,
      ]),
      [
        ['true', '0', false, 'true'],
        ['false', '-1', false, 'true'],
        ['false', '-1', true, 'true'],
        ['false', '-1', false, 'true'],
      ],
      'only the held candidate the stage claims elsewhere is disabled; the short one is offered'
    );
    assert.equal(target.querySelectorAll('[aria-pressed]').length, 0, 'a radio, not a toggle');
    assert.ok(ash.classList.contains('is-short') && !chalk.classList.contains('is-short'));
    const describedBy = ash.getAttribute('aria-describedby');
    assert.ok(describedBy, 'the short candidate is described by its reading');
    assert.equal(target.querySelector(`[id="${describedBy}"]`).textContent, '0 held · needs 1');
    const labelledBy = ash.getAttribute('aria-labelledby');
    assert.equal(target.querySelector(`[id="${labelledBy}"]`).textContent, 'ash stock');
    assert.ok(!chalk.hasAttribute('aria-describedby'), 'a met candidate names its reading instead');
    ash.click();
    assert.deepEqual(chosen, [['binder', 'ash']], 'a short candidate is pressable');
    choiceListHarness.remount();
  });

  it('moves selection and focus with the arrows, Home and End, skipping a disabled candidate', async () => {
    const chosen = [];
    const target = await mountBinderChoices(chosen);
    const radios = [...target.querySelectorAll('[role="radio"]')];
    const press = (index, key) =>
      radios[index].dispatchEvent(
        new globalThis.window.KeyboardEvent('keydown', { key, bubbles: true })
      );
    const focusedId = () => globalThis.document.activeElement?.dataset?.choiceId;
    press(0, 'ArrowRight');
    assert.deepEqual([chosen.at(-1)[1], focusedId()], ['chalk', 'chalk']);
    press(1, 'ArrowDown');
    assert.deepEqual([chosen.at(-1)[1], focusedId()], ['ash', 'ash'], 'the claimed one is skipped');
    press(3, 'ArrowRight');
    assert.deepEqual([chosen.at(-1)[1], focusedId()], ['stylus', 'stylus'], 'it wraps');
    press(0, 'ArrowLeft');
    assert.deepEqual([chosen.at(-1)[1], focusedId()], ['ash', 'ash']);
    press(3, 'Home');
    assert.deepEqual([chosen.at(-1)[1], focusedId()], ['stylus', 'stylus']);
    press(0, 'End');
    assert.deepEqual([chosen.at(-1)[1], focusedId()], ['ash', 'ash']);
    press(1, ' ');
    assert.equal(chosen.at(-1)[1], 'chalk', 'Space checks the focused candidate');
    const count = chosen.length;
    press(1, 'Tab');
    assert.equal(chosen.length, count, 'a key outside the model chooses nothing');
    choiceListHarness.remount();

    const unchosen = await mountBinderChoices([], '');
    assert.deepEqual(
      [...unchosen.querySelectorAll('[role="radio"]')].map((radio) =>
        radio.getAttribute('tabindex')
      ),
      ['0', '-1', '-1', '-1'],
      'with nothing chosen the first offered candidate is the tab stop'
    );
    choiceListHarness.remount();

    const chalkChosen = await mountBinderChoices([], 'chalk');
    assert.deepEqual(
      [...chalkChosen.querySelectorAll('[role="radio"]')].map((radio) =>
        radio.getAttribute('tabindex')
      ),
      ['-1', '0', '-1', '-1'],
      'the checked candidate is the tab stop'
    );
    choiceListHarness.remount();
  });

  // [held, claimed, needed] per candidate: spare is held less claimed.
  const fluxStock = { full: [3, 1, 3], spare: [2, 1, 1], exact: [1, 0, 1], refused: [5, 0, 1] };
  function mountFluxChoices(chosen) {
    return choiceListHarness.mount({
      slotId: 'flux',
      options: Object.entries(fluxStock).map(([id, stock]) => ({
        id,
        label: `${id} flux`,
        needed: stock[2],
        reason: id === 'exact' ? 'kept for the forge' : undefined,
        disabled: id === 'refused',
      })),
      selectedId: 'full',
      held: (id) => fluxStock[id][0],
      claimed: (id) => fluxStock[id][1],
      onChoose: (...args) => {
        chosen.push(args);
      },
      candidateReading: ({ held, claimed, spare, needed }) =>
        `${held}/${claimed}/${spare}/${needed}`,
    });
  }

  it('locks a candidate only when its spare falls below the need, and keeps the tab stop offered', async () => {
    const target = await mountFluxChoices([]);
    const [full, spare, exact, refused] = target.querySelectorAll('[role="radio"]');
    assert.deepEqual(
      [full, spare, exact, refused].map((radio) => radio.disabled),
      [true, false, false, true],
      'two spare of three needed is locked; one spare of one needed is offered; a refusal locks'
    );
    assert.equal(
      target.querySelector(`[id="${full.getAttribute('aria-describedby')}"]`).textContent,
      '3/1/2/3'
    );
    assert.deepEqual(
      [full, spare, exact, refused].map((radio) => radio.getAttribute('tabindex')),
      ['-1', '0', '-1', '-1'],
      'a checked candidate claimed elsewhere passes the tab stop to the first offered one'
    );
    assert.ok(!exact.classList.contains('is-short'), 'held exactly the need is met');
    assert.ok(!exact.hasAttribute('aria-describedby'));
    assert.equal(
      exact.getAttribute('title'),
      'kept for the forge',
      "the caller's reason is the title"
    );
    assert.ok(!spare.hasAttribute('title'));
    choiceListHarness.remount();
  });

  it('marks an arrow choice as arrow-originated and consumes only the keys it models', async () => {
    const chosen = [];
    const target = await mountFluxChoices(chosen);
    const [, spare, exact] = target.querySelectorAll('[role="radio"]');
    const press = (radio, key) =>
      radio.dispatchEvent(
        new globalThis.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      );
    assert.equal(press(spare, 'ArrowUp'), false, 'an arrow is consumed');
    assert.deepEqual(
      chosen.at(-1),
      ['flux', 'exact', { via: 'arrow' }],
      'ArrowUp wraps to the last offered'
    );
    assert.equal(press(exact, 'Enter'), false, 'Enter is consumed');
    assert.deepEqual(chosen.at(-1), ['flux', 'exact'], 'activation carries no arrow origin');
    exact.click();
    assert.deepEqual(chosen.at(-1), ['flux', 'exact']);
    const count = chosen.length;
    assert.equal(press(exact, 'Tab'), true, 'a key outside the model is left to the browser');
    assert.equal(chosen.length, count);
    choiceListHarness.remount();
  });

  it('truncates a long name inside its list, inks a locked candidate disabled and keeps a short reading', async () => {
    const stock = { long: [4, 0], locked: [2, 2], short: [0, 0] };
    const target = await choiceListHarness.mount({
      slotId: 'binder',
      options: [
        { id: 'long', label: 'Everburning Salamander Scale of the Ninth Furnace, Twice Tempered' },
        { id: 'locked', label: 'Duskglass', icon: 'fas fa-flask' },
        { id: 'short', label: 'Bone Ash', icon: 'fas fa-bone' },
      ],
      needed: 1,
      held: (id) => stock[id][0],
      claimed: (id) => stock[id][1],
      candidateReading: ({ held, needed }) => `${held} held · needs ${needed}`,
    });
    const styles = [...globalThis.document.head.querySelectorAll('style')].map(
      (node) => node.textContent
    );
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.setContent(`<!doctype html><html><head><meta charset="utf-8">
        <style>${readStylesheet()}</style>
        <style>${styles.join('\n')}</style></head>
        <body><div class="fabricate fabricate-app" data-fabricate-theme="fabricate">
        <div data-rail style="width:200px">${target.innerHTML}</div>
        <span data-probe style="color:var(--fab-text-disabled)"></span></div></body></html>`);
      const measured = await page.evaluate(() => {
        const part = (id, selector) =>
          document.querySelector(`[data-choice-id="${id}"] ${selector}`);
        const name = part('long', '.fab-choice-option-name');
        const style = (element) => getComputedStyle(element);
        const right = (selector) => document.querySelector(selector).getBoundingClientRect().right;
        return {
          // Against the width the caller gives, not the list, which could grow with its content.
          overflow:
            Math.max(right('[data-choice-id="long"]'), right('.fab-choice-option-list')) -
            right('[data-rail]'),
          truncated: name.scrollWidth > name.clientWidth,
          textOverflow: style(name).textOverflow,
          disabledInk: style(document.querySelector('[data-probe]')).color,
          locked: [part('locked', '.fab-choice-option-name'), part('locked', '.fab-medallion')].map(
            (element) => style(element).color
          ),
          short: [
            document.querySelector('[data-choice-id="short"]'),
            part('short', '.fab-medallion'),
            part('short', '.fab-choice-option-name'),
            part('short', '.fab-choice-option-reading'),
          ].map((element) => style(element).opacity),
        };
      });
      assert.ok(
        measured.overflow <= 0,
        `the long candidate stays inside its rail (${measured.overflow}px over)`
      );
      assert.ok(measured.truncated, 'the long name is cut');
      assert.equal(measured.textOverflow, 'ellipsis');
      assert.deepEqual(
        measured.locked,
        [measured.disabledInk, measured.disabledInk],
        'name and glyph'
      );
      assert.deepEqual(
        measured.short,
        ['1', '0.6', '0.6', '1'],
        'the short reading keeps full opacity'
      );
    } finally {
      await browser.close();
      choiceListHarness.remount();
    }
  });

  it('uses one stage allocation for every essence threshold and states overshoot below sources', async () => {
    const steps = [];
    const thresholds = [
      {
        essence: 'radiant',
        amount: 4,
        icon: 'fas fa-star',
        tint: 'butter',
        sources: [{ id: 'duskglass', label: 'Duskglass', icon: 'fas fa-flask', tint: 'aqua' }],
      },
      {
        essence: 'shadow',
        amount: 3,
        icon: 'fas fa-droplet',
        tint: 'mauve',
        sources: [{ id: 'duskglass', label: 'Duskglass', icon: 'fas fa-flask', tint: 'aqua' }],
      },
    ];
    const target = await essenceHarness.mount({
      thresholds,
      allocation: { duskglass: 2 },
      onStep: (id, delta) => {
        steps.push([id, delta]);
      },
      yield: (_id, essence) => (essence === 'radiant' ? 2 : 2),
      held: () => 3,
      spare: () => 1,
      essenceLabel: (essence) => `${essence} channelled`,
      meterValueLabel: (got, need) => `${got} of ${need}`,
      sourceReading: (_source, contributions, held, spare) =>
        `${contributions.map((entry) => `+${entry.amount} ${entry.label}`).join(' · ')} each · ${held} held · ${spare} spare`,
      overshootLabel: (essence, amount) => `${essence} is ${amount} over the requirement`,
      allocationLabel: (source) => `${source.label} spent on this stage`,
      decrementLabel: (source) => `Use one fewer ${source.label}`,
      incrementLabel: (source) => `Use one more ${source.label}`,
    });

    assert.equal(
      target.querySelectorAll('[data-essence-source="duskglass"]').length,
      1,
      'shared carrier renders once'
    );
    assert.equal(
      target.querySelector('[data-essence-total="radiant"]').textContent.trim(),
      '4 / 4'
    );
    assert.equal(target.querySelector('[data-essence-total="shadow"]').textContent.trim(), '4 / 3');
    assert.equal(
      target
        .querySelector(':scope [data-essence-threshold="shadow"] [role="meter"]')
        .getAttribute('aria-valuenow'),
      '3',
      'overshoot does not put the meter value beyond its maximum'
    );
    const radiant = target.querySelector('[data-essence-threshold="radiant"]');
    const head = radiant.querySelector('.fab-essence-name');
    const radiantMeter = radiant.querySelector('[role="meter"]');
    assert.ok(head.id, 'the drawn essence name carries an id');
    assert.equal(radiantMeter.getAttribute('aria-labelledby'), head.id, 'and names the meter');
    assert.ok(!radiantMeter.querySelector('.fab-meter-hidden'), 'no second copy of the name');
    assert.equal(
      radiantMeter.getAttribute('aria-valuetext'),
      '4 of 4',
      'the caller words the reading'
    );
    const overshoot = target.querySelector('.fab-essence-overshoots');
    assert.match(overshoot.textContent, /shadow channelled is 1 over/u);
    assert.ok(
      target.querySelector('[data-essence-sources]').compareDocumentPosition(overshoot) & 4,
      'overshoot follows the source list'
    );
    const increment = target.querySelector(
      ':scope [data-essence-source="duskglass"] [data-stepper-increment]'
    );
    assert.equal(increment.disabled, true, 'all pools met disables further allocation');
    const decrement = target.querySelector(
      ':scope [data-essence-source="duskglass"] [data-stepper-decrement]'
    );
    decrement.click();
    await flushRender();
    assert.deepEqual(steps, [['duskglass', -1]], 'one physical allocation is stepped once');
    assert.equal(
      target.querySelector('[data-essence-total="radiant"]').textContent.trim(),
      '2 / 4',
      'the bindable allocation updates before the callback returns control'
    );
    expectGeometry('EssencePool', '.fab-essence-pool', [
      /border-radius:\s*9px/u,
      /padding:\s*var\(--fab-space-3\)/u,
    ]);
  });

  // Crafting's adapter opts into `capAtHeld`; the Journal keeps the freeze-when-met cap.
  it('caps at held stock on request, passes per-item hooks through and reports the new count', async () => {
    const steps = [];
    const props = (capAtHeld) => ({
      thresholds: [
        {
          essence: 'fire',
          amount: 2,
          props: { 'data-meter': 'fire' },
          sources: [
            {
              id: 'ember',
              label: 'Ember',
              props: { 'data-carrier': 'ember' },
              inputProps: { 'data-allocation': 'ember' },
            },
          ],
        },
      ],
      allocation: { ember: 1 },
      yield: () => 2,
      spare: () => 2,
      held: () => 3,
      capAtHeld,
      onStep: (...args) => {
        steps.push(args);
      },
      incrementLabel: () => 'More ember',
    });
    const capped = await essenceHarness.mount(props(true));
    assert.equal(capped.querySelector('[data-meter="fire"]').dataset.essenceThreshold, 'fire');
    const input = capped.querySelector(
      ':scope [data-carrier="ember"][data-essence-source="ember"] [data-allocation="ember"]'
    );
    assert.equal(input.getAttribute('max'), '3', 'a met pool still steps up to the held count');
    capped.querySelector('[aria-label="More ember"]').click();
    await flushRender();
    assert.deepEqual(steps, [['ember', 1, 2]]);
    essenceHarness.remount();

    const journal = await essenceHarness.mount(props(false));
    assert.equal(
      journal.querySelector('[data-allocation="ember"]').getAttribute('max'),
      '1',
      'met freezes it'
    );
    essenceHarness.remount();
  });

  it('caps an unmet pool at the held count, not at allocation plus spare', async () => {
    const target = await essenceHarness.mount({
      thresholds: [
        {
          essence: 'fire',
          amount: 10,
          sources: [{ id: 'ember', label: 'Ember', inputProps: { 'data-allocation': 'ember' } }],
        },
      ],
      allocation: { ember: 1 },
      yield: () => 1,
      spare: () => 2,
      held: () => 5,
      capAtHeld: true,
    });
    assert.equal(target.querySelector('[data-allocation="ember"]').getAttribute('max'), '5');
    essenceHarness.remount();
  });

  it('adds fractional requirements for one essence before comparing', async () => {
    const target = await essenceHarness.mount({
      thresholds: [
        { essence: 'fire', amount: 0.1, sources: [{ id: 'ember', label: 'Ember' }] },
        { essence: 'fire', amount: 0.2, sources: [{ id: 'ember', label: 'Ember' }] },
      ],
      allocation: { ember: 3 },
      yield: () => 0.1,
    });
    assert.equal(
      target.querySelector('[data-essence-total="fire"]').textContent.trim(),
      '0.3 / 0.3'
    );
    assert.ok(target.querySelector('[data-essence-total="fire"]').classList.contains('is-met'));
    essenceHarness.remount();
  });

  it('renders progress separately from a five-number viewed-stage window', async () => {
    const stages = Array.from({ length: 8 }, (_, index) => ({
      id: `s${index + 1}`,
      name: `Stage ${index + 1}`,
    }));
    const viewed = [];
    const progress = await progressHarness.mount({
      stages,
      current: 3,
      progress: 64,
      blocker: 'Materials needed',
      label: 'Progress',
    });
    assert.equal(progress.querySelectorAll('[data-stage-bars-stage]').length, 8);
    assert.equal(
      progress.querySelector('[data-run-progress-blocker]').textContent,
      'Materials needed'
    );
    const group = progress.querySelector('[role="group"]');
    const label = progress.querySelector(`[id="${group.getAttribute('aria-labelledby')}"]`);
    assert.ok(
      label?.parentElement?.classList.contains('fab-run-progress-heading'),
      'the group is named by the heading'
    );
    assert.deepEqual(
      [...label.children].map((child) => child.classList[0]),
      ['fab-kicker'],
      'the id wrapper holds only the shared kicker'
    );
    assert.equal(label.textContent, 'Progress');
    assert.equal(
      [
        ...label.parentElement.querySelectorAll(
          ':scope > :not(.fab-kicker):not([data-run-progress-blocker])'
        ),
      ].filter((child) => child !== label).length,
      0,
      'the heading holds only the kicker wrapper and the blocker'
    );
    assert.ok(!group.hasAttribute('aria-label'), 'exactly one naming route');
    assert.ok(!group.querySelector('.fab-stage-bars-caption'), 'the run heading draws no captions');
    expectGeometry('StageBars', '.fab-stage-bars-track', [
      /height:\s*6px/u,
      /border-radius:\s*999px/u,
    ]);

    const nav = await stageNavHarness.mount({
      stages,
      current: 3,
      view: 2,
      window: 9,
      onView: (index) => {
        viewed.push(index);
      },
      stageLabel: (_stage, index) => `Show stage ${index + 1}`,
      previousLabel: 'Show the previous stage',
      nextLabel: 'Show the next stage',
      positionLabel: (view, total) => `Stage ${view + 1} of ${total}`,
      returnLabel: (current) => `Back to stage ${current + 1}`,
    });
    assert.equal(nav.querySelectorAll('[data-stage-nav-index]').length, 5);
    assert.equal(
      nav.querySelector('[aria-pressed="true"]').getAttribute('data-stage-nav-index'),
      '2'
    );
    assert.equal(
      nav.querySelector('[data-stage-nav-index="3"]').getAttribute('data-current'),
      'true'
    );
    nav.querySelector('[data-stage-nav-index="4"]').click();
    nav.querySelector('[data-stage-nav-return]').click();
    assert.deepEqual(viewed, [4, 3]);
    // Named as the WHOLE selector list.
    expectGeometry(
      'StageNav',
      ':global(.fabricate-icon-button.fabricate-icon-button.fab-stage-nav-arrow),\n  .fab-stage-nav-number',
      [/width:\s*26px/u, /height:\s*26px/u, /border-radius:\s*7px/u]
    );
    stageNavHarness.remount();
    const single = await stageNavHarness.mount({ stages: stages.slice(0, 1), current: 0, view: 0 });
    assert.ok(
      single.querySelector('[data-stage-nav]') === null,
      'one stage needs no navigation control'
    );
  });

  it('keeps inactive stage cards inert and uses worked-stage geometry only for current', async () => {
    const future = await stageCardHarness.mount({
      stage: { name: 'Quench and temper', summary: 'Needs 6 hours once reached' },
      index: 4,
      current: false,
      state: 'future',
    });
    const card = future.querySelector('[data-stage-card]');
    assert.equal(card.getAttribute('data-stage-state'), 'future');
    assert.ok(card.querySelector('.fab-stage-card-heading'), 'headings remain on by default');
    assert.ok(!card.querySelector('button'), 'a future stage is inert');
    expectGeometry('StageCard', '.fab-stage-card', [/border-radius:\s*9px/u]);
    expectGeometry('StageCard', '.fab-stage-card.is-inactive', [
      /background:\s*transparent/u,
      /border:\s*1px dashed/u,
    ]);

    stageCardHarness.remount();
    const headingless = await stageCardHarness.mount({
      stage: { name: 'Only stage' },
      current: true,
      state: 'current',
      showHeading: false,
    });
    assert.ok(
      !headingless.querySelector('.fab-stage-card-heading'),
      'a single-stage caller can suppress redundant numbering'
    );
  });

  it('keeps explicitly unrecorded outcomes neutral instead of applying the default comparison', async () => {
    const target = await yieldHarness.mount({
      entries: [{ id: 'unknown', name: 'Unknown', chance: 100, cleared: null }],
      roll: 1,
      labels: { threshold: () => 'Not recorded' },
    });
    assert.ok(!target.querySelector('.is-cleared, .is-missed, [data-yield-cut]'));
    assert.match(target.textContent, /Not recorded/);
    yieldHarness.remount();
  });

  it('renders dense stage result identity, artwork, zero and unknown quantity without chip labels', async () => {
    stageCardHarness.remount();
    const name =
      'A very long recorded component name with several words and an unbrokenSuffix'.repeat(2);
    const target = await stageCardHarness.mount({
      io: [
        {
          kind: 'produced',
          label: 'Produced',
          items: [
            {
              id: 'actual',
              name,
              img: 'icons/commodities/metal/ingot-stamped-steel.webp',
              quantityText: '×0',
            },
            { id: 'unknown', name: 'Unknown material', quantityText: 'Not recorded' },
          ],
        },
      ],
    });
    const rows = [...target.querySelectorAll('[data-list-row="dense"]')];
    assert.equal(rows.length, 2);
    assert.equal(rows[0].querySelector('.fabricate-list-row-name').textContent, name);
    assert.equal(
      rows[0].querySelector('img').getAttribute('src'),
      'icons/commodities/metal/ingot-stamped-steel.webp'
    );
    assert.equal(rows[0].querySelector('[data-medallion]').style.width, '22px');
    assert.equal(rows[0].querySelector('.fabricate-list-row-quantity').textContent, '×0');
    assert.ok(rows[1].querySelector('[data-medallion="glyph"]'));
    assert.equal(rows[1].querySelector('.fabricate-list-row-quantity').textContent, 'Not recorded');
    assert.ok(!target.querySelector('.manager-chip, button, input'));
    stageCardHarness.remount();
  });

  it('sorts the d100 scale commonest first and inserts exactly one roll cut', async () => {
    const entries = [
      {
        id: 'rare',
        name: 'Skyfall Shard',
        icon: 'fas fa-star',
        tint: 'lavender',
        qty: 1,
        chance: 5,
      },
      {
        id: 'sure',
        name: 'Greyfell Scree',
        icon: 'fas fa-hammer',
        tint: 'slate',
        qty: 3,
        chance: 100,
      },
      { id: 'mid', name: 'Iron Nodule', icon: 'fas fa-hammer', tint: 'mist', qty: 2, chance: 70 },
    ];
    const labels = {
      threshold: (entry) =>
        entry.chance >= 100 ? 'always comes back' : `comes back on ${entry.chance} or less`,
      cleared: () => 'came back',
      missed: (entry) => `needed ${entry.chance} or less`,
      chance: (entry) => `${entry.chance}%`,
      quantity: (entry) => `×${entry.qty}`,
      cut: (roll) => `Rolled ${roll}`,
      cutNote: () => 'anything rarer than this fell short',
      topCutNote: () => 'over every chance on the scale',
      bottomCutNote: () => 'every find on the scale cleared it',
    };
    const target = await yieldHarness.mount({ entries, roll: 41, labels });
    assert.deepEqual(
      [...target.querySelectorAll('[data-yield-entry]')].map((row) =>
        row.getAttribute('data-yield-entry')
      ),
      ['sure', 'mid', 'rare']
    );
    assert.equal(target.querySelectorAll('[data-yield-cut]').length, 1);
    assert.equal(target.querySelectorAll('button').length, 0, 'the scale is read-only');
    assert.equal(target.querySelectorAll('[data-yield-entry] [data-list-row="dense"]').length, 3);
    yieldHarness.remount();

    const top = await yieldHarness.mount({ entries, roll: 101, labels });
    assert.match(top.querySelector('[data-yield-cut]').textContent, /over every chance/u);
    yieldHarness.remount();
    const bottom = await yieldHarness.mount({ entries, roll: 1, labels });
    assert.match(
      bottom.querySelector('[data-yield-cut]').textContent,
      /every find on the scale cleared it/u
    );
    yieldHarness.remount();

    // An authored-rank caller keeps entry order and never cuts, even given a roll.
    const authored = await yieldHarness.mount({ entries, roll: 41, labels, order: 'authored' });
    const ids = [...authored.querySelectorAll('[data-yield-entry]')].map((row) =>
      row.getAttribute('data-yield-entry')
    );
    assert.deepEqual(ids, ['rare', 'sure', 'mid'], 'entry order, not chance order');
    assert.ok(!authored.querySelector('[data-yield-cut]'), 'no cut through an unsorted scale');
    assert.equal(
      authored.querySelector('[data-yield-shared-roll]').textContent.trim(),
      'Rolled 41'
    );
    assert.ok(authored.querySelector('[data-yield-entry="rare"]').classList.contains('is-missed'));
    assert.ok(authored.querySelector('[data-yield-entry="mid"]').classList.contains('is-cleared'));
  });

  it('states the complete routed outcome ladder including failure without controls', async () => {
    const target = await outcomeHarness.mount({
      tiers: [
        { name: 'Bountiful', band: '20+', yields: [{ name: 'Iron Nodule', quantity: '×4' }] },
        { name: 'Barren', band: '<14', fail: true, yields: [] },
      ],
      emptyTierText: 'nothing — the trail goes cold',
    });
    assert.equal(target.querySelectorAll('[data-outcome-tier]').length, 2);
    assert.equal(
      target.querySelector('[data-outcome-tier].is-failure').textContent.includes('Barren'),
      true
    );
    assert.match(target.querySelector('[data-outcome-empty]').textContent, /trail goes cold/u);
    assert.equal(target.querySelectorAll('button, input, select').length, 0);
    assert.equal(
      target.querySelectorAll('[data-outcome-yield]').length,
      1,
      'empty tier never gains a result'
    );
    assert.equal(target.querySelector('.fab-outcome-yield-quantity').textContent, '×4');
    expectGeometry('OutcomeLadder', '.fab-outcome-tier', [
      /border-radius:\s*9px/u,
      /background:\s*var\(--fab-bg-2\)/u,
    ]);
  });

  it('draws no primary for a null primary, with and without begin', async () => {
    const actionsOf = (target) =>
      [...target.querySelectorAll('[data-run-action]')].map((control) => control.dataset.runAction);
    const bar = { run: { id: 'run-1' }, runLabel: 'Forge a Longsword', pause: null, primary: null };
    assert.deepEqual(actionsOf(await runActionHarness.mount(bar)), ['cancel-arm']);
    runActionHarness.remount();
    const begin = { enabled: true, label: 'Start step 2', icon: 'fas fa-forward-step' };
    const target = await runActionHarness.mount({ ...bar, begin });
    assert.deepEqual(actionsOf(target), ['cancel-arm', 'begin']);
    assert.equal(target.querySelectorAll('.is-primary').length, 1, 'begin is the one primary');
    runActionHarness.remount();
  });

  it('draws neither pause nor resume for a null pause, whatever the run says, and keeps begin and completion', async () => {
    const completion = {
      label: 'Complete',
      value: 'manual',
      options: [{ value: 'manual', label: 'By hand' }],
    };
    const begin = { enabled: true, label: 'Start step 2' };
    for (const run of [
      { id: 'run-1', paused: true },
      { id: 'run-1', pauseState: { reason: 'gm' } },
      { id: 'run-1' },
    ]) {
      const target = await runActionHarness.mount({
        run,
        runLabel: 'Forge a Longsword',
        pause: null,
        resume: { label: 'Resume' },
        primary: null,
        begin,
        completion,
      });
      assert.ok(
        !target.querySelector('[data-run-action="pause"], [data-run-action="resume"]'),
        JSON.stringify(run)
      );
      assert.ok(target.querySelector('[data-run-completion]'), 'the completion switch stays');
      assert.ok(target.querySelector('[data-run-action="begin"]'), 'begin stays');
      runActionHarness.remount();
    }
  });

  it('draws neither the cancel nor its armed decision for a null cancel, and keeps begin and completion', async () => {
    const completion = {
      label: 'Complete',
      value: 'manual',
      options: [{ value: 'manual', label: 'By hand' }],
    };
    const begin = { enabled: true, label: 'Start step 2' };
    const bar = {
      run: { id: 'run-1' },
      runLabel: 'Forge a Longsword',
      cancel: null,
      pause: null,
      primary: null,
    };
    const actionsOf = (target) =>
      [...target.querySelectorAll('[data-run-action]')].map((control) => control.dataset.runAction);
    const empty = await runActionHarness.mount(bar);
    assert.deepEqual(actionsOf(empty), [], 'a resting bar holds nothing');
    assert.ok(empty.querySelector('[data-run-action-bar]'), 'the bar itself is still drawn');
    runActionHarness.remount();
    const kept = await runActionHarness.mount({ ...bar, begin, completion });
    assert.deepEqual(actionsOf(kept), ['begin'], 'begin stays and no cancel is drawn');
    assert.ok(kept.querySelector('[data-run-completion]'), 'the completion switch stays');
    runActionHarness.remount();
  });

  it('never arms a null cancel, even when the bar is told it is armed', async () => {
    const bar = {
      run: { id: 'run-1' },
      runLabel: 'Forge a Longsword',
      cancel: null,
      pause: null,
      primary: null,
    };
    const target = await runActionHarness.mount({ ...bar, armed: true });
    assert.ok(target.querySelector('[data-run-action-bar]'), 'the bar is drawn');
    assert.ok(
      !target.querySelector('[data-run-cancel-decision], [data-run-cancel-prompt]'),
      'no decision'
    );
    assert.ok(
      !target.querySelector('[data-run-action^="cancel"]'),
      'no cancel control of either kind'
    );
    runActionHarness.remount();
    const live = await runActionHarness.mount({
      ...bar,
      cancel: { ariaLabel: 'Cancel', confirmLabel: 'Cancel run', keepLabel: 'Keep it' },
      armed: true,
    });
    assert.ok(
      live.querySelector('[data-run-cancel-decision]'),
      'a cancel that is passed still arms'
    );
    runActionHarness.remount();
  });

  it('disarms when the cancel goes away, so it returning does not spring a stale decision', async () => {
    const cancel = { ariaLabel: 'Cancel', confirmLabel: 'Cancel run', keepLabel: 'Keep it' };
    const bar = {
      run: { id: 'run-1' },
      runLabel: 'Forge a Longsword',
      cancel,
      pause: null,
      primary: null,
    };
    const target = await runActionHarness.mount(bar);
    target.querySelector('[data-run-action="cancel-arm"]').click();
    await runActionHarness.setProps({});
    assert.ok(target.querySelector('[data-run-cancel-decision]'), 'the decision is armed');
    await runActionHarness.setProps({ cancel: null });
    assert.ok(
      !target.querySelector('[data-run-cancel-decision]'),
      'no decision while there is no cancel'
    );
    await runActionHarness.setProps({ cancel });
    assert.ok(
      !target.querySelector('[data-run-cancel-decision]'),
      'the returning cancel is not armed'
    );
    assert.ok(
      target.querySelector('[data-run-action="cancel-arm"]'),
      'it is the arm control again'
    );
    assert.ok(
      !target.contains(target.ownerDocument.activeElement),
      'nothing inside the bar took focus'
    );
    runActionHarness.remount();
  });

  it('draws every shipped ActionsPanel state as it drew before a null primary or pause', async () => {
    const bar = {
      run: { id: 'run-1' },
      runLabel: 'Forge Iron Rivets',
      cancel: {
        ariaLabel: 'Cancel craft',
        title: 'Cancel craft',
        prompt: 'Cancel this run?',
        confirmLabel: 'Cancel run',
        keepLabel: 'Keep it',
      },
      pause: { enabled: true, label: 'Pause', reason: '' },
      resume: { disabled: false, label: 'Resume', title: '' },
      primary: {
        enabled: true,
        busy: false,
        label: 'Roll check',
        busyLabel: 'Working…',
        icon: 'fas fa-dice-d20',
        reason: '',
      },
      begin: null,
    };
    const states = {
      ready: bar,
      busy: { ...bar, primary: { ...bar.primary, busy: true } },
      begin: {
        ...bar,
        begin: {
          enabled: true,
          label: 'Begin step',
          busyLabel: 'Working…',
          icon: 'fas fa-play',
          prompt: 'Begin now?',
          reason: '',
        },
      },
      paused: { ...bar, run: { id: 'run-1', pauseState: { reason: 'gm' } } },
      waiting: {
        ...bar,
        pause: { enabled: false, label: 'Pause', reason: 'Nothing counts down' },
        completion: {
          label: 'Complete',
          value: 'manual',
          options: [{ value: 'manual', label: 'By hand' }],
        },
      },
      armed: { ...bar, armed: true },
    };
    const found = {};
    for (const [state, props] of Object.entries(states)) {
      found[state] = normalizedMarkup(await runActionHarness.mount(props));
      runActionHarness.remount();
    }
    assertMatchesBaseline(RUN_ACTION_BAR_BASELINE, found);
  });
});
