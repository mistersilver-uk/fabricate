/** The manager's ONE bulk edit panel chrome. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const SHELL_PATH = 'src/ui/svelte/apps/manager/BulkEditPanelShell.svelte';

const shell = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-bulk-edit-panel-shell-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES, ...LOCALIZE_OR_RAW_MODULES],
  compiledModules: [
    SHELL_PATH,
    'src/ui/svelte/apps/manager/InspectorPanel.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/Notice.svelte',
  ],
  componentPath: SHELL_PATH
});

const bulkCopy = (key, data = {}) => rendered(`FABRICATE.Admin.Manager.BulkEdit.${key}`, data);

let restoreI18n;
before(async () => {
  await shell.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  shell.teardown();
});
afterEach(() => {
  shell.remount();
});

/** A stand-in destructive action for the dock's foot. */
const dockFootSnippet = createRawSnippet(() => ({
  render: () => '<button type="button" data-danger="">Delete 3 components</button>'
}));

const BASE = Object.freeze({
  heading: '3 components selected',
  applyLabel: 'Apply to 3 components',
  canApply: true
});

describe('BulkEditPanelShell renders the shipped chrome when it is asked for nothing', () => {
  it('keeps the shipped Clear phrase, hero copy and single-child dock', async () => {
    const root = await shell.mount({ ...BASE });

    assert.equal(
      root.querySelector('[data-component-bulk-clear]').textContent.trim(),
      bulkCopy('ClearSelection'),
      'the shipped header action reads `Clear selection`, and three studios render it'
    );
    assert.equal(
      root.querySelector('.fab-bulk-edit-hero-hint').textContent.trim(),
      bulkCopy('SelectedHint'),
      'the shipped hero states the noun-free standing sentence'
    );

    const dock = root.querySelector('.fab-bulk-edit-dock');
    assert.ok(Boolean(dock), 'the dock still renders');
    assert.ok(
      !dock.classList.contains('has-foot'),
      'the dock claims a foot it has not been given, so it takes a column rhythm three studios never asked for'
    );
    assert.equal(
      dock.querySelectorAll('button, a').length,
      1,
      'the shipped dock holds Apply and nothing else'
    );
    assert.ok(
      !root.querySelector('[data-bulk-blocked], [data-bulk-report], .fab-notice'),
      'a panel given no blocked rows and no report drew a notice, so every bulk screen moved'
    );
    assert.equal(
      root.querySelector('[data-component-bulk-apply]').textContent.trim(),
      BASE.applyLabel,
      'the caller’s Apply label lost to a derived one'
    );
  });
});

/** Two rows Apply will skip, each with its already-localized reason. */
const BLOCKED = Object.freeze([
  { id: 'moonsilver', reason: 'Moonsilver is referenced by a locked compendium.' },
  { id: 'starmetal', reason: 'Starmetal is in use by a running craft.' },
]);

/** The records a bulk write names, and how many of them it changes. */
const SUBJECT = 4;
const CHANGED = 3;

describe('BulkEditPanelShell lists blocked rows and reports the write', () => {
  /** The rows a region lists, as `[id, reason]` pairs in order. */
  const listed = (region) =>
    [...region.querySelectorAll('[data-bulk-blocked-row]')].map((row) => [
      row.getAttribute('data-bulk-blocked-row'),
      row.textContent.trim(),
    ]);
  const pairs = (rows) => rows.map(({ id, reason }) => [id, reason]);
  const tone = (region) => region.getAttribute('data-notice-tone');
  const title = (region) => region.querySelector('.fab-notice-title')?.textContent.trim();

  it('lists every blocked row with its reason inside the notice, BEFORE Apply', async () => {
    const root = await shell.mount({ ...BASE, subjectCount: SUBJECT, blocked: BLOCKED });

    const region = root.querySelector('[data-bulk-blocked]');
    assert.ok(Boolean(region), 'the blocked rows rendered nothing');
    assert.ok(region.classList.contains('fab-notice'), 'the blocked hook is not on the notice');
    assert.equal(
      title(region),
      bulkCopy('BlockedTitle', { count: BLOCKED.length, total: SUBJECT }),
      'the notice does not state how many of the subject are skipped'
    );
    assert.deepEqual(
      listed(region),
      pairs(BLOCKED),
      'each blocked row is listed once, in order, with its own reason'
    );
    assert.ok(
      Boolean(region.querySelector('.fab-notice-evidence')?.querySelector('[data-bulk-blocked-row]')),
      'the reasons render outside the notice, so they do not share its warning edge and fill'
    );
    const apply = root.querySelector('[data-component-bulk-apply]');
    assert.ok(
      Boolean(region.compareDocumentPosition(apply) & Node.DOCUMENT_POSITION_FOLLOWING),
      'the blocked rows must precede Apply; rendered after it, the GM reads them only once the write is done'
    );
  });

  it('names Apply by the records it writes to when the caller passes no label', async () => {
    const root = await shell.mount({
      ...BASE,
      applyLabel: '',
      subjectCount: SUBJECT,
      blocked: BLOCKED.slice(0, 1),
    });
    const apply = root.querySelector('[data-component-bulk-apply]');
    assert.equal(apply.textContent.trim(), bulkCopy('ApplyTo', { count: SUBJECT - BLOCKED.slice(0, 1).length }), 'Apply counts the blocked row it skips');
    assert.ok(!apply.disabled, 'Apply is inert while three records still take the write');
  });

  it('keeps Apply inert and says so when every record in the subject is blocked', async () => {
    const root = await shell.mount({ ...BASE, subjectCount: 2, blocked: BLOCKED });
    const apply = root.querySelector('[data-component-bulk-apply]');
    assert.ok(
      apply.disabled,
      'Apply is live over a selection it cannot write to, so a no-op reads as success'
    );
    assert.equal(
      apply.textContent.trim(),
      bulkCopy('ApplyNone'),
      'an inert Apply over an all-blocked selection still reads as a write'
    );
  });

  it('reads a subjectCount smaller than its blocked list as that list', async () => {
    // A caller miscount: one record named, two blocked. The clamp keeps the title's arithmetic
    // whole and still holds Apply inert.
    const root = await shell.mount({ ...BASE, subjectCount: 1, blocked: BLOCKED });
    assert.equal(title(root.querySelector('[data-bulk-blocked]')), bulkCopy('BlockedTitle', { count: BLOCKED.length, total: BLOCKED.length }));
    assert.ok(
      root.querySelector('[data-component-bulk-apply]').disabled,
      'Apply is live over two blocked records'
    );
  });

  it('leaves Apply to canApply and the caller label when no subject is named', async () => {
    const root = await shell.mount({ ...BASE, blocked: BLOCKED.slice(0, 1) });
    const apply = root.querySelector('[data-component-bulk-apply]');
    assert.ok(!apply.disabled, 'a caller that names no subject had every record declared blocked');
    assert.equal(
      apply.textContent.trim(),
      BASE.applyLabel,
      'the caller’s Apply label lost to a derived one'
    );
    assert.equal(
      title(root.querySelector('[data-bulk-blocked]')),
      bulkCopy('BlockedCount', { count: BLOCKED.slice(0, 1).length }),
      'with no subject named, the notice invents a total'
    );
  });

  it('lists rows that share an id without throwing', async () => {
    const twins = [
      { id: 'moonsilver', reason: 'Moonsilver in Smithing is locked.' },
      { id: 'moonsilver', reason: 'Moonsilver in Alchemy is locked.' },
    ];
    const root = await shell.mount({ ...BASE, subjectCount: 3, blocked: twins });
    assert.deepEqual(listed(root.querySelector('[data-bulk-blocked]')), pairs(twins));
    shell.remount();
    const reported = await shell.mount({
      ...BASE,
      subjectCount: 3,
      report: { changed: 1, skipped: twins },
    });
    assert.deepEqual(listed(reported.querySelector('[data-bulk-report]')), pairs(twins));
  });

  it('reports what the write changed in place of the forecast, and states the skips', async () => {
    const report = { changed: CHANGED, skipped: BLOCKED.slice(1) };
    const root = await shell.mount({ ...BASE, subjectCount: SUBJECT, blocked: BLOCKED, report });

    const region = root.querySelector('[data-bulk-report]');
    assert.ok(Boolean(region), 'the report rendered nothing');
    assert.ok(!root.querySelector('[data-bulk-blocked]'), 'the stale forecast outlived the write');
    assert.equal(
      title(region),
      bulkCopy('ReportTitleSkipped', { count: report.changed, total: SUBJECT, skipped: report.skipped.length }),
      'the report title does not say what its list is'
    );
    assert.equal(tone(region), 'warning', 'a write that skipped a record reads as a clean success');
    assert.deepEqual(
      listed(region).map(([, reason]) => reason),
      [BLOCKED[1].reason],
      'the report lists the record the write skipped, with its reason'
    );
  });

  it('reports a clean write in the success tone, with or without an empty skip list', async () => {
    for (const report of [{ changed: CHANGED }, { changed: CHANGED, skipped: [] }]) {
      shell.remount();
      const root = await shell.mount({ ...BASE, subjectCount: CHANGED, report });
      const region = root.querySelector('[data-bulk-report]');
      assert.equal(tone(region), 'success', `${JSON.stringify(report)} is a clean write`);
      assert.equal(title(region), bulkCopy('ReportTitle', { count: report.changed, total: CHANGED }));
      assert.ok(!region.querySelector('[data-bulk-blocked-row]'), 'a clean write listed a skip');
    }
  });

  it('warns when the write fell short of the subject with nothing skipped', async () => {
    const root = await shell.mount({
      ...BASE,
      subjectCount: SUBJECT,
      blocked: BLOCKED.slice(0, 1),
      report: { changed: CHANGED },
    });
    const region = root.querySelector('[data-bulk-report]');
    assert.equal(title(region), bulkCopy('ReportTitle', { count: CHANGED, total: SUBJECT }));
    assert.equal(tone(region), 'warning', 'a record left unchanged reads as a clean success');
  });

  it('warns when the write changed nothing', async () => {
    const report = { changed: 0 };
    const root = await shell.mount({ ...BASE, report });
    const region = root.querySelector('[data-bulk-report]');
    assert.equal(title(region), bulkCopy('ReportTitle', { count: report.changed, total: 0 }));
    assert.equal(tone(region), 'warning', 'a no-op write reads as a success');
  });
});

describe('BulkEditPanelShell takes its per-site parameters', () => {
  it('renders the dock as the InspectorPanel foot, Apply first', async () => {
    // The sheet's danger rules, the published-component manifest and the pinning probe all key on
    // `.fab-bulk-edit-dock`, so the primitive's foot has to keep wearing it.
    const plain = await shell.mount({ ...BASE });
    const root = plain.querySelector('[data-component-bulk-panel]');
    assert.ok(
      root.classList.contains('fab-inspector-panel') && root.classList.contains('fab-bulk-edit-panel'),
      'the panel root is the primitive`s root wearing the shell`s own class'
    );
    const foot = root.lastElementChild;
    for (const name of ['fab-inspector-panel-foot', 'fab-bulk-edit-dock']) {
      assert.ok(foot.classList.contains(name), `the root's last child is not a ${name}`);
    }
    assert.ok(!foot.classList.contains('has-foot'), 'unasked, the foot claims no dockFoot');
    assert.ok(
      foot.firstElementChild === plain.querySelector('[data-component-bulk-apply]'),
      'Apply is the foot`s first control'
    );
    shell.remount();
    const footed = await shell.mount({ ...BASE, dockFoot: dockFootSnippet });
    const dock = footed.querySelector('.fab-inspector-panel-foot');
    assert.ok(
      dock.classList.contains('fab-bulk-edit-dock') && dock.classList.contains('has-foot'),
      'given a dockFoot, the primitive`s foot wears the dock and has-foot classes'
    );
    assert.ok(
      dock.firstElementChild === footed.querySelector('[data-component-bulk-apply]'),
      'Apply stays the foot`s first control'
    );
  });

  it('renders the caller Clear label over the shipped phrase', async () => {
    // The prototype reads `Clear` where this panel reads `Clear selection`.
    const root = await shell.mount({ ...BASE, clearLabel: 'Clear' });
    const clear = root.querySelector('[data-component-bulk-clear]');
    assert.equal(clear.textContent.trim(), 'Clear', 'the caller label was ignored');
    // THE GLYPH SURVIVES THE SWAP. Replacing a label and deleting the `<i>` beside it look alike
    // in a diff, and the prototype draws the xmark.
    assert.ok(Boolean(clear.querySelector('i.fa-xmark')), 'Clear lost its leading glyph');
  });

  it('renders the caller hero sentence over the shipped one', async () => {
    // The prototype names the staging that panel actually offers.
    const copy = 'Pick the systems to add them to, stage a category or tags, then commit below.';
    const root = await shell.mount({ ...BASE, hint: copy });
    assert.equal(root.querySelector('.fab-bulk-edit-hero-hint').textContent.trim(), copy);
    // AND THE HEADING IS UNTOUCHED BY IT: the hero's two lines are different facts.
    assert.equal(
      root.querySelector('[data-component-bulk-count]').textContent.trim(),
      BASE.heading,
      'the hero title is the caller’s count sentence and is not part of this parameter'
    );
  });

  it('renders a dockFoot snippet INSIDE the dock, under Apply', async () => {
    // The prototype puts the destructive action and its consequence note in the same bordered,
    // pinned foot as the primary action — not above it and not in the scrolling body. WHERE it
    // renders is the whole contract, so position is asserted rather than mere presence.
    const root = await shell.mount({
      ...BASE,
      dockFoot: dockFootSnippet
    });

    const dock = root.querySelector('.fab-bulk-edit-dock');
    const danger = root.querySelector('[data-danger]');
    assert.ok(Boolean(danger), 'the dockFoot snippet rendered nothing at all');
    assert.ok(dock.contains(danger), 'the snippet rendered outside the dock it names');

    // SIBLING, AND AFTER — both halves.
    const apply = root.querySelector('[data-component-bulk-apply]');
    assert.ok(!apply.contains(danger), 'the snippet rendered INSIDE Apply rather than beside it');
    assert.ok(
      Boolean(apply.compareDocumentPosition(danger) & Node.DOCUMENT_POSITION_FOLLOWING),
      'the destructive action renders BEFORE Apply, where the reference puts it after'
    );
    assert.ok(dock.firstElementChild === apply, 'Apply is no longer the dock’s first control');
    assert.ok(dock.lastElementChild === danger, 'the foot is no longer the dock’s last child');
    assert.ok(
      dock.classList.contains('has-foot'),
      'the dock takes no column rhythm, so its two children have no gap between them'
    );
  });

  it('stacks the foot`s two children on the 8px column rhythm', async () => {
    const root = await shell.mount({ ...BASE, dockFoot: dockFootSnippet });
    const sheet = Object.assign(document.createElement('style'), { textContent: readStylesheet() });
    document.head.append(sheet);
    try {
      const style = getComputedStyle(root.querySelector('.fab-bulk-edit-dock'));
      assert.equal(style.display, 'flex', 'the foot is a flex container');
      assert.equal(style.flexDirection, 'column', 'Apply and the delete stack');
      assert.equal(style.gap, '8px', 'the prototype draws the foot on an 8px column rhythm');
    } finally {
      sheet.remove();
    }
  });
});
