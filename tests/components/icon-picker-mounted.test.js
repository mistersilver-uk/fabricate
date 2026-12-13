/** IconPicker selection semantics for the one-row-per-glyph vocabulary. */
import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import {
  APP_LOCALIZER_RAW_MODULES,
  FOUNDRY_BRIDGE_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ICON_PICKER = 'src/ui/svelte/components/IconPicker.svelte';

/** `src/utils/categoryIcons.js`'s `DEFAULT_CATEGORY_ICON`, restated rather than imported. */
const STORED_BUT_NOT_OFFERED = 'fas fa-folder';

/** The picker's own no-matches sentence, as a KEY. */
const NO_ICONS_FOUND = 'FABRICATE.Admin.Features.Essences.NoIconsFound';

/** A context localizer that brackets each key, so a drawn key is the localizer's own answer. */
const bracketKey = (key) => `[${key}]`;

/** The Svelte context an app root mounts its tree with, carrying `localize`. */
async function localizerContext(localize = bracketKey) {
  const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
  return new Map([[APP_LOCALIZER, localize]]);
}

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-icon-picker-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    ...APP_LOCALIZER_RAW_MODULES,
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
  ],
  // The picker renders through the shared primitive, so its panel components are listed here.
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    ICON_PICKER,
  ],
  componentPath: ICON_PICKER,
});

before(async () => {
  await harness.setup();
  // The popover binds `resize` to its own `document.defaultView`, happy-dom's real Window, so it
  // needs no stub on the flattened `globalThis`.
});
after(() => harness.teardown());
afterEach(() => harness.remount());

function settle() {
  flushSync();
  return tick().then(flushSync);
}

function optionRows(root) {
  return [...root.querySelectorAll('.essence-icon-picker-option')];
}

function pinnedRows(root) {
  return [...root.querySelectorAll('.essence-icon-picker-option.pinned')];
}

function selectedRows(root) {
  return [...root.querySelectorAll('.essence-icon-picker-option[aria-selected="true"]')];
}

function rowIconClass(row) {
  return row?.querySelector('.essence-icon-picker-preview i')?.className ?? '';
}

function rowLabel(row) {
  return row?.querySelector('span:last-child')?.textContent?.trim() ?? '';
}

async function openPicker(value, options = {}) {
  const root = await harness.mount({ value }, options);
  const trigger = root.querySelector('.essence-icon-picker-trigger');
  assert.ok(trigger, 'the picker trigger renders');
  trigger.click();
  await settle();

  return { root, trigger, selected: selectedRows(root) };
}

async function search(root, term) {
  const input = root.querySelector('.essence-icon-picker-search input');
  assert.ok(input, 'the picker search box renders');
  input.value = term;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
  return input;
}

function selectedIconClass(selected) {
  assert.equal(selected.length, 1, 'opening the picker exposes exactly one selected row');
  return rowIconClass(selected[0]);
}

describe('IconPicker canonical row selection', () => {
  it('selects the preferred row when the stored class uses an alias', async () => {
    const { trigger, selected } = await openPicker('fas fa-cog');

    assert.match(
      rowIconClass(trigger),
      /\bfa-gear\b/,
      'the trigger resolves the stored alias to the preferred glyph row'
    );
    assert.equal(selectedIconClass(selected), 'fas fa-gear');
  });

  it('selects the solid row for a stored regular class without rewriting its trigger preview', async () => {
    const { trigger, selected } = await openPicker('far fa-bell');

    assert.equal(
      rowIconClass(trigger),
      'far fa-bell',
      'a persisted regular value remains renderable as the value the GM originally chose'
    );
    assert.equal(
      selectedIconClass(selected),
      'fas fa-bell',
      'the one offered row for that glyph is selected even though its weight differs'
    );
  });
});

describe('IconPicker pinned resolved row', () => {
  it('renders the resolved row first so the selection needs no scrolling', async () => {
    const { root, selected } = await openPicker('fas fa-cog');
    const rows = optionRows(root);

    assert.ok(rows.length > 1, 'the picker renders the full alphabetical list');
    assert.equal(
      rowIconClass(rows[0]),
      'fas fa-gear',
      'the resolved row is the FIRST row, not wherever the alphabet puts it'
    );
    assert.equal(rows[0].getAttribute('aria-selected'), 'true');
    assert.equal(pinnedRows(root).length, 1, 'exactly one row is pinned');
    assert.equal(pinnedRows(root)[0], rows[0]);
    assert.equal(selected.length, 1, 'the pinned row is the only selected row');
    assert.equal(selected[0], rows[0]);
  });

  it('renders the resolved row once, not twice', async () => {
    const { root } = await openPicker('fas fa-cog');
    const gearRows = optionRows(root).filter((row) => rowIconClass(row) === 'fas fa-gear');

    assert.equal(gearRows.length, 1, 'the pinned row is removed from the list beneath it');
  });

  it('pins a stored value the list no longer offers, and keeps it selectable', async () => {
    const { root, selected } = await openPicker(STORED_BUT_NOT_OFFERED);
    const rows = optionRows(root);

    assert.equal(
      rowIconClass(rows[0]),
      STORED_BUT_NOT_OFFERED,
      'the picker is honest about what is persisted rather than opening with no selection'
    );
    assert.equal(rowLabel(rows[0]), 'Folder', 'the pinned fallback row is named, not a bare class');
    assert.equal(selected.length, 1, 'exactly one row is selected');
    assert.equal(selected[0], rows[0]);
    assert.equal(
      rows[0].disabled,
      false,
      'the pinned fallback row is a live option, so re-choosing it is possible'
    );
  });

  it('drops the pinned row once a query is typed, and restores it when the query clears', async () => {
    const { root } = await openPicker('fas fa-cog');
    const unfilteredCount = optionRows(root).length;
    assert.equal(pinnedRows(root).length, 1, 'the resolved row is pinned before any query');

    // `gear` rather than a term picked for scarcity.
    await search(root, 'gear');
    const filtered = optionRows(root);
    assert.ok(filtered.length > 0, 'the query matches at least one row');
    assert.ok(filtered.length < unfilteredCount, 'the query actually filtered the list');
    assert.equal(pinnedRows(root).length, 0, 'no row is pinned above a filtered list');

    await search(root, '');
    assert.equal(pinnedRows(root).length, 1, 'clearing the query restores the pinned row');
    assert.equal(rowIconClass(optionRows(root)[0]), 'fas fa-gear');
  });

  it('says NO ICONS MATCHED when a query matches nothing, in the primitive`s own empty branch', async () => {
    const { root } = await openPicker('fas fa-cog', { context: await localizerContext() });
    await search(root, 'zzzznotaglyph');

    assert.equal(optionRows(root).length, 0, 'nothing matched');
    assert.equal(pinnedRows(root).length, 0, 'and no pinned row masks that');

    // The `<p class="hint">` this picker used to draw is gone, and so is the defect it carried:
    const empty = root.querySelector('.manager-travel-popover-empty');
    assert.ok(Boolean(empty), 'the shared empty branch renders in the list`s place');
    assert.equal(empty.getAttribute('role'), 'status');
    assert.equal(empty.getAttribute('aria-live'), 'polite');
    assert.ok(
      !root.querySelector('[role="listbox"]'),
      'the list is REPLACED, not filled: an empty listbox with a sentence inside it is what the ' +
        'shared branch exists to stop'
    );

    // WHICH EMPTINESS. `NoIconsFound` is the FILTERED sentence and belongs to `noMatchesHint`:
    const line = empty.textContent.replaceAll(/\s+/g, ' ').trim();
    assert.equal(line, `[${NO_ICONS_FOUND}]`);
    assert.doesNotMatch(
      line,
      /No matches/,
      'the picker`s own sentence reaches `noMatchesHint`, so the primitive`s generic default is ' +
        'never the one a GM reads here'
    );
  });

  it('labels a row with its name alone, with no weight in the tooltip', async () => {
    const { root } = await openPicker('fas fa-cog');
    const rows = optionRows(root);

    assert.equal(rows[0].getAttribute('title'), 'Gear');
    assert.equal(
      rows.some((row) => (row.getAttribute('title') ?? '').includes('(')),
      false,
      'no row implies the weight choice the picker no longer offers'
    );
  });
});

describe('IconPicker trigger, across the primitive`s spread', () => {
  /** What a spread may do to a caller's own button, and what it must never do. */
  it('keeps the caller`s own name, class, style and context menu, and gains the primitive`s contract', async () => {
    const root = await harness.mount({
      value: 'fas fa-cog',
      ariaLabel: 'Change icon',
      iconOnly: true,
      triggerClass: 'manager-vocabulary-icon-trigger',
      triggerStyle: 'color: rgb(1, 2, 3)',
    });
    const trigger = root.querySelector('.essence-icon-picker-trigger');
    assert.ok(Boolean(trigger), 'the picker trigger renders');

    assert.equal(
      trigger.getAttribute('aria-label'),
      'Change icon',
      'the accessible name is the CALLER`s localized string; the primitive renders no button of ' +
        'its own in this shape, so nothing else can name it'
    );
    assert.equal(trigger.getAttribute('title'), 'Change icon');
    assert.ok(
      trigger.classList.contains('manager-vocabulary-icon-trigger'),
      '`triggerClass` still lands on this button — it is a no-op only for the primitive`s own'
    );
    assert.ok(trigger.classList.contains('icon-only'), 'and so does the icon-only variant');
    assert.match(trigger.getAttribute('style') ?? '', /rgb\(1, 2, 3\)/);

    assert.equal(trigger.getAttribute('type'), 'button');
    assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog');
    assert.equal(
      trigger.getAttribute('aria-expanded'),
      'false',
      'the spread ADDS the primitive`s contract, which is why it goes last'
    );
  });

  it('names the trigger from the picker`s own vocabulary when the caller passes no title', async () => {
    const root = await harness.mount(
      { value: 'fas fa-cog' },
      { context: await localizerContext() }
    );
    const trigger = root.querySelector('.essence-icon-picker-trigger');
    const name = '[FABRICATE.Admin.Features.Essences.ChooseIcon], Gear';

    assert.equal(trigger.getAttribute('aria-label'), name, 'and by the caption it shows');
    assert.equal(trigger.getAttribute('title'), name);
  });

  it('states `type="button"` and the keyboard-focus mark on the trigger itself', async () => {
    const root = await harness.mount({ value: 'fas fa-cog' });
    const trigger = root.querySelector('.essence-icon-picker-trigger');

    assert.equal(trigger.getAttribute('type'), 'button');
    assert.equal(
      trigger.dataset.keyboardFocus,
      'true',
      'the open-list shape spreads no mark, so the trigger must state it to keep Foundry key-ups off'
    );
  });

  it('keeps a caller`s disabled trigger disabled, so no panel opens mid-save', async () => {
    const root = await harness.mount({ value: 'fas fa-cog', disabled: true });
    const trigger = root.querySelector('.essence-icon-picker-trigger');

    assert.equal(
      trigger.disabled,
      true,
      'three shipped surfaces disable this trigger while a save is in flight ' +
        '(`disabled={saving}`, `disabled={inert}`), and the refusal is the native attribute on ' +
        'the caller`s own button'
    );
    trigger.click();
    await settle();
    assert.ok(
      !root.querySelector('.fabricate-icon-picker-popover'),
      'so the click opens nothing: a spread that overrode `disabled` with its own `false` would ' +
        'give the GM an editable picker over a saving essence'
    );
  });
});

describe('IconPicker popover repositioning', () => {
  it('ignores scrolling inside the popover and still follows a scroll outside it', async () => {
    const { root } = await openPicker('fas fa-cog');
    const trigger = root.querySelector('.essence-icon-picker-trigger');
    const options = root.querySelector('.essence-icon-picker-options');
    assert.ok(options, 'the options list renders');

    // Repositioning is measured by the one call it cannot avoid making. The scroll listener is
    // registered on `document` in CAPTURE, so the options list's own scrolling reaches it — and
    // recomputing there costs two `closest()` traversals and a forced reflow per event to arrive
    // at the position already applied, because scrolling inside the popover moves neither the
    // popover nor the trigger it is anchored to.
    let measurements = 0;
    const measure = trigger.getBoundingClientRect.bind(trigger);
    trigger.getBoundingClientRect = () => {
      measurements += 1;
      return measure();
    };

    options.dispatchEvent(new Event('scroll'));
    await settle();
    assert.equal(measurements, 0, 'scrolling the options list re-measures nothing');

    root.dispatchEvent(new Event('scroll'));
    await settle();
    assert.ok(measurements > 0, 'scrolling an ancestor still repositions the popover');
  });
});

/** The drawn copy of an open picker: the trigger, the dialog, the list, the field and its hint. */
function drawnCopy(root) {
  const trigger = root.querySelector('.essence-icon-picker-trigger');
  const input = root.querySelector('.essence-icon-picker-search').querySelector('input');
  return {
    trigger: trigger.getAttribute('aria-label'),
    title: trigger.getAttribute('title'),
    dialog: root.querySelector('[role="dialog"]')?.getAttribute('aria-label'),
    list: root.querySelector('[role="listbox"]')?.getAttribute('aria-label'),
    search: input.getAttribute('aria-label'),
    placeholder: input.getAttribute('placeholder'),
  };
}

async function openWith(props, options = {}) {
  const root = await harness.mount({ value: 'fas fa-cog', ...props }, options);
  root.querySelector('.essence-icon-picker-trigger').click();
  await settle();
  return root;
}

async function noMatchLine(root) {
  await search(root, 'zzzznotaglyph');
  return root
    .querySelector('.manager-travel-popover-empty')
    .textContent.replaceAll(/\s+/g, ' ')
    .trim();
}

describe('IconPicker copy', () => {
  it('draws each label prop in place of its fallback', async () => {
    const root = await openWith(
      {
        ariaLabel: 'Reagent icon',
        listLabel: 'Reagent icons',
        searchLabel: 'Search reagent icons',
        searchPlaceholder: 'Search icons',
        noMatchesText: 'No reagent icon matches.',
      },
      { context: await localizerContext() }
    );
    assert.deepEqual(drawnCopy(root), {
      trigger: 'Reagent icon, Gear',
      title: 'Reagent icon, Gear',
      dialog: 'Reagent icons',
      list: 'Reagent icons',
      search: 'Search reagent icons',
      placeholder: 'Search icons',
    });
    assert.equal(await noMatchLine(root), 'No reagent icon matches.');
  });

  it("draws the context localizer's copy", async () => {
    const root = await openWith({}, { context: await localizerContext() });
    const key = (name) => `[FABRICATE.Admin.Features.Essences.${name}]`;
    assert.deepEqual(drawnCopy(root), {
      trigger: `${key('ChooseIcon')}, Gear`,
      title: `${key('ChooseIcon')}, Gear`,
      dialog: key('IconDialogLabel'),
      list: key('IconDialogLabel'),
      search: key('SearchIconLabel'),
      placeholder: key('SearchIconPlaceholder'),
    });
  });

  it('draws readable fallbacks and no placeholder under no context, and asks game.i18n for nothing', async () => {
    const { game } = globalThis;
    const saved = game.i18n;
    const calls = [];
    const record = (key) => {
      calls.push(key);
      return key;
    };
    game.i18n = { localize: record, format: record, has: () => true };
    try {
      const root = await openWith({});
      const copy = drawnCopy(root);
      const fallbacks = [copy.trigger, copy.dialog, copy.search, await noMatchLine(root)];
      assert.ok(
        fallbacks.every((text) => text?.trim() && !text.includes('FABRICATE.')),
        `each is copy, never a raw key: ${fallbacks.join(' | ')}`
      );
      assert.ok(copy.trigger.endsWith(', Gear'), 'the trigger names the held glyph');
      assert.deepEqual([copy.title, copy.list, copy.placeholder], [copy.trigger, copy.dialog, '']);
      assert.deepEqual(calls, []);
    } finally {
      game.i18n = saved;
    }
  });
});
