/** The post-import reference report. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { assertTrapsFocus } from '../helpers/modalTrapContract.js';
import { pressPointer } from '../helpers/pointerPress.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-import-report-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/util/modalFocus.js',
    'src/ui/svelte/actions/scrim.js',
    // The shared portal-host resolver.
    'src/ui/svelte/util/overlayHost.js',
    'src/utils/localizeWithFallback.js',
    'src/utils/fillPlaceholders.js',
    'src/ui/svelte/util/localizeOr.js',
    'src/ui/svelte/util/localizeOrWith.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Well.svelte',
    // The manager's one chip. A `.svelte` the tree renders but the
    // harness omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/Modal.svelte',
    // The manager's labelled push-button. The footer Close renders it.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/Pagination.svelte',
    'src/ui/svelte/components/DataTable.svelte',
    'src/ui/svelte/apps/manager/ReferenceTable.svelte',
    'src/ui/svelte/apps/manager/ImportReportModal.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/ImportReportModal.svelte',
});

// Shaped exactly like `buildImportReportContent` output (see src/ui/presenters/importReportContent.js).
const REPORTED_CONTENT = {
  title: 'Import report',
  headline: 'Import succeeded — 3 reference(s) need attention.',
  hasReported: true,
  reportedCount: 3,
  handledCount: 8,
  emptyStateLabel: 'Nothing needs your attention.',
  handledLine: '8 reference(s) resolved automatically.',
  groups: [
    {
      kind: 'sourceItem',
      kindLabel: 'Component source items',
      issueLabel: 'Component source item',
      count: 1,
      rows: [
        {
          ownerType: 'component',
          ownerTypeLabel: 'Component',
          ownerName: 'Smoke Orphan Reagent',
          referenceValue: 'Item.fabricateSmokeMissing0001',
        },
      ],
    },
    {
      kind: 'recipeItem',
      kindLabel: 'Recipe item links',
      issueLabel: 'Recipe item link',
      count: 2,
      rows: [
        {
          ownerType: 'recipeItem',
          ownerTypeLabel: 'Book or scroll',
          ownerName: 'Tome of Brewing',
          referenceValue: 'N8ZXIFg6nBP6fJRF',
        },
        {
          ownerType: 'recipeItem',
          ownerTypeLabel: 'Book or scroll',
          ownerName: '',
          referenceValue: 'N8ZXIFg6nBP6fJRG',
        },
      ],
    },
  ],
};

const RESOLVED_CONTENT = {
  title: 'Import report',
  headline: 'Import succeeded — all references resolved.',
  hasReported: false,
  reportedCount: 0,
  handledCount: 0,
  emptyStateLabel: 'Nothing needs your attention.',
  handledLine: '0 reference(s) resolved automatically.',
  groups: [],
};

// A gathering switch-off that needs attention and a conversion that only tells: each reference is a
// sentence, the longest reason the editor gives, under a long task name.
const GATHERING_CONTENT = {
  ...RESOLVED_CONTENT,
  headline: 'Import succeeded — 1 reference(s) need attention.',
  hasReported: true,
  reportedCount: 1,
  groups: [
    {
      kind: 'gatheringTaskSwitchedOff',
      kindLabel: 'Gathering tasks switched off',
      issueLabel: 'Gathering task switched off',
      count: 1,
      rows: [
        {
          ownerType: 'task',
          ownerTypeLabel: 'Task',
          ownerName: 'Thoroughly Investigate the Abandoned Dwarven Mithril Excavation',
          referenceValue:
            'It awarded every item with no roll, and d100 awards only the drops its reward rule allows, so converting it would have changed what players get. Open it to see what it needs, then switch it back on.',
          sentence: true,
        },
      ],
    },
  ],
  changedCount: 1,
  changedHeading: 'Changed on import',
  changedGroups: [
    {
      kind: 'gatheringTaskConverted',
      kindLabel: 'Gathering tasks moved onto d100 drop rows',
      issueLabel: 'Gathering task moved onto d100 drop rows',
      count: 1,
      rows: [
        {
          ownerType: 'task',
          ownerTypeLabel: 'Task',
          ownerName: 'Pick',
          referenceValue: 'Players now roll d100 for the same items.',
          sentence: true,
        },
      ],
    },
  ],
};

function modal() {
  return document.querySelector('[data-import-report]');
}
function groups() {
  return [...document.querySelectorAll('[data-import-report-group]')];
}
function rows() {
  return [...document.querySelectorAll('[data-reference-row]')];
}

let restoreI18n = null;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('ImportReportModal (mounted)', () => {
  it('renders nothing when closed', async () => {
    await harness.mount({ open: false, content: REPORTED_CONTENT });
    assert.equal(modal(), null);
  });

  it('renders through the shared Modal chrome, not a bare dialog', async () => {
    await harness.mount({ open: true, content: REPORTED_CONTENT });
    const root = modal();
    assert.ok(root, 'expected the report to be portaled');
    assert.ok(root.hasAttribute('data-manager-modal'), 'wears the shared modal chrome');
    assert.equal(root.getAttribute('role'), 'dialog');
    assert.equal(root.getAttribute('aria-modal'), 'true', 'it traps focus, so it is modal');
    assert.ok(document.querySelector('[data-manager-modal-close]'), 'has the round close control');
  });

  it('shows the headline as the modal subtitle rather than a serif page heading', async () => {
    await harness.mount({ open: true, content: REPORTED_CONTENT });
    const heading = modal().querySelector('h3');
    assert.equal(heading.textContent.trim(), REPORTED_CONTENT.title);
    assert.equal(
      modal().querySelector('.manager-modal-subtitle').textContent.trim(),
      REPORTED_CONTENT.headline
    );
    assert.ok(modal().querySelector('h2') === null);
  });

  it('renders every reference as one row of the References table, keeping its kind', async () => {
    await harness.mount({ open: true, content: REPORTED_CONTENT });
    assert.equal(document.querySelectorAll('[data-import-report-references]').length, 1);
    assert.deepEqual(
      groups().map((row) => row.getAttribute('data-import-report-group')),
      ['sourceItem', 'recipeItem', 'recipeItem']
    );
    assert.ok(groups().every((row) => row.hasAttribute('data-reference-row')));
    const issues = rows().map((row) =>
      row.querySelector('[data-reference-kind]').textContent.trim()
    );
    const [source, recipe] = REPORTED_CONTENT.groups;
    assert.deepEqual(issues, [source.issueLabel, recipe.issueLabel, recipe.issueLabel]);
  });

  it('names each reference by its owner over the owner type, and shows the raw value', async () => {
    await harness.mount({ open: true, content: REPORTED_CONTENT });
    const [source, recipe] = REPORTED_CONTENT.groups;
    const item = (row) => row.querySelector('th').textContent.replaceAll(/\s+/g, ' ').trim();
    assert.deepEqual(rows().map(item), [
      `${source.rows[0].ownerName} ${source.rows[0].ownerTypeLabel}`,
      `${recipe.rows[0].ownerName} ${recipe.rows[0].ownerTypeLabel}`,
      recipe.rows[1].ownerTypeLabel,
    ]);
    const reference = document.querySelector('[data-reference-ref]');
    assert.equal(reference.textContent.trim(), source.rows[0].referenceValue);
  });

  it('copies a reference only when given a copy action', async () => {
    await harness.mount({ open: true, content: REPORTED_CONTENT });
    assert.ok(!document.querySelector('[data-reference-copy]'), 'no copy action by default');
    await harness.remount();
    const copied = [];
    await harness.mount({
      open: true,
      content: REPORTED_CONTENT,
      copy: (text) => {
        copied.push(text);
      },
    });
    document.querySelector('[data-reference-copy]').click();
    assert.deepEqual(copied, [REPORTED_CONTENT.groups[0].rows[0].referenceValue]);
  });

  it('never renders a raw localization key for a supplied label', async () => {
    await harness.mount({ open: true, content: REPORTED_CONTENT });
    const shown = modal().textContent;
    assert.ok(shown.includes('⟦FABRICATE.'), 'the report draws keyed copy of its own');
    assert.ok(
      !shown.replaceAll(/⟦[^⟧]*⟧/g, '').includes('FABRICATE.'),
      'a raw FABRICATE.* key leaked into the rendered report'
    );
  });

  it('shows the handled-count footnote only when references were handled', async () => {
    await harness.mount({ open: true, content: REPORTED_CONTENT });
    assert.equal(
      document.querySelector('[data-import-report-handled]').textContent.trim(),
      REPORTED_CONTENT.handledLine
    );
    await harness.setProps({ content: RESOLVED_CONTENT });
    assert.ok(document.querySelector('[data-import-report-handled]') === null);
  });

  it('uses the shared EmptyState primitive when nothing needs attention', async () => {
    await harness.mount({ open: true, content: RESOLVED_CONTENT });
    assert.equal(groups().length, 0);
    const empty = document.querySelector('[data-import-report-empty]');
    assert.ok(empty, 'expected the shared no-state panel');
    assert.ok(empty.classList.contains('manager-empty'));
    assert.equal(
      empty.querySelector('h3').textContent.trim(),
      rendered('FABRICATE.Admin.ImportReport.EmptyStateTitle')
    );
    assert.equal(empty.querySelector('p').textContent.trim(), RESOLVED_CONTENT.emptyStateLabel);
  });

  it('draws a gathering sentence as wrapping text with no copy action, and lists a conversion apart', async () => {
    await harness.mount({ open: true, content: GATHERING_CONTENT, copy: () => {} });
    const attention = document.querySelector('[data-import-report-references]');
    const changed = document.querySelector('[data-import-report-changed]');
    assert.ok(attention && changed, 'a table for each');
    assert.equal(attention.querySelectorAll('[data-reference-row]').length, 1);
    assert.equal(changed.querySelectorAll('[data-reference-row]').length, 1);
    assert.ok(!document.querySelector('[data-import-report-empty]'));
    assert.ok(!document.querySelector('[data-reference-copy]'), 'a sentence has nothing to copy');
    const refs = [...document.querySelectorAll('[data-reference-ref]')];
    assert.ok(refs.every((ref) => ref.classList.contains('is-sentence')));
    const moduleSheet = document.createElement('style');
    moduleSheet.textContent = readStylesheet();
    document.head.append(moduleSheet);
    for (const ref of refs) {
      const paint = getComputedStyle(ref);
      assert.notEqual(paint.wordBreak, 'break-all', 'a word is never split');
      assert.notEqual(paint.overflowWrap, 'anywhere');
    }
    moduleSheet.remove();
  });

  it('keeps the copy action on an id reference', async () => {
    await harness.mount({ open: true, content: REPORTED_CONTENT, copy: () => {} });
    const refs = [...document.querySelectorAll('[data-reference-ref]')];
    assert.ok(refs.every((ref) => !ref.classList.contains('is-sentence')));
    assert.equal(document.querySelectorAll('[data-reference-copy]').length, refs.length);
    const moduleSheet = document.createElement('style');
    moduleSheet.textContent = readStylesheet();
    document.head.append(moduleSheet);
    // The measure has teeth: an id still breaks anywhere in the mono face.
    assert.equal(getComputedStyle(refs[0]).wordBreak, 'break-all');
    moduleSheet.remove();
  });

  it('calls onClose from both the header control and the footer button', async () => {
    let closed = 0;
    await harness.mount({
      open: true,
      content: REPORTED_CONTENT,
      onClose: () => (closed += 1),
    });
    document.querySelector('[data-manager-modal-close]').click();
    document.querySelector('[data-import-report-close]').click();
    assert.equal(closed, 2);
  });

  it('traps focus: in on open at the close control, Tab wraps, Escape closes, focus returns', async () => {
    await assertTrapsFocus({
      open: (onClose) => harness.mount({ open: true, content: REPORTED_CONTENT, onClose }),
      close: () => harness.setProps({ open: false }),
      dialog: '[data-import-report]',
      landing: '[data-manager-modal-close]',
      last: '[data-import-report-close]',
    });
  });

  it('returns focus to the manager window on close when nothing held focus as it opened', async () => {
    await new Promise((settle) => document.defaultView.requestAnimationFrame(settle));
    document.activeElement?.blur?.();
    assert.ok(document.activeElement === document.body, 'nothing holds focus');
    let closed = 0;
    const root = await harness.mount({
      open: true,
      content: REPORTED_CONTENT,
      onClose: () => (closed += 1),
    });
    document.activeElement.dispatchEvent(
      new document.defaultView.KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );
    assert.equal(closed, 1);
    await harness.setProps({ open: false });
    await new Promise((settle) => document.defaultView.requestAnimationFrame(settle));
    assert.ok(document.activeElement === root, 'focus is on the manager root, not on the page');
  });

  it("keeps the chrome the roll prompt's additive Modal props leave at their defaults, trapFocus aside", async () => {
    let closed = 0;
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    await harness.mount({ open: true, content: REPORTED_CONTENT, onClose: () => (closed += 1) });
    const root = modal();
    assert.ok(!root.querySelector('form'), 'no form wraps body and footer without onSubmit');
    assert.ok(!root.querySelector('.manager-modal-footer').classList.contains('is-equal'));
    // Modal draws one frame, the library's banded Modal.
    assert.ok(
      root.querySelector('.manager-modal-body > .manager-import-report-list'),
      'in a padded body'
    );
    const close = root.querySelector('[data-manager-modal-close]');
    assert.ok(close.classList.contains('is-size-26'), 'the banded frame’s 26px close');
    // The 26px box is IconButton's rung in the module sheet, so the sheet is loaded to measure it.
    const moduleSheet = document.createElement('style');
    moduleSheet.textContent = readStylesheet();
    document.head.append(moduleSheet);
    const paint = getComputedStyle(close);
    assert.equal(paint.width, '26px', 'a 26px square');
    assert.equal(paint.height, '26px', 'a 26px square');
    assert.equal(paint.borderRadius, '7px', 'on the radius ladder’s 26-32px corner');
    assert.equal(paint.backgroundColor, 'transparent', 'unfilled');
    assert.equal(paint.fontSize, '11px', 'with an 11px glyph');
    moduleSheet.remove();
    assert.ok(document.activeElement === close, 'trapFocus moves focus onto the close control');
    const seen = [];
    const onWindowKey = (event) => seen.push([event.key, event.defaultPrevented]);
    document.defaultView.addEventListener('keydown', onWindowKey);
    try {
      root.querySelector('[data-manager-modal-close]').dispatchEvent(
        new document.defaultView.KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        })
      );
    } finally {
      document.defaultView.removeEventListener('keydown', onWindowKey);
    }
    assert.equal(closed, 1, 'Escape on a control in the dialog closes once');
    assert.deepEqual(seen, [], 'and stops at the dialog');
    pressPointer(document.body);
    assert.equal(closed, 2, 'an outside click still dismisses the report');
    opener.remove();
  });
});
