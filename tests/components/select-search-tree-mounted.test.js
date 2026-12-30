/**
 * The Select's searchable form, its two-level option tree and its create row, mounted: focus on
 * open, Escape and Tab, the polite count, the create row as a focus stop, a level-1 row's
 * description naming its parent and its parent kept by the query, option glyphs and the indent
 * past them, and hint matching only on request.
 */

import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import {
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

/** A faction tree: two parents, each with children, and a glyph on every parent. */
const FACTIONS = Object.freeze([
  { value: 'guild', label: 'Ironwrights’ Guild', icon: 'fas fa-hammer' },
  { value: 'smiths', label: 'Smiths', level: 1, hint: 'Forge and anvil' },
  { value: 'miners', label: 'Miners', level: 1 },
  { value: 'court', label: 'Ember Court', icon: 'fas fa-crown' },
  { value: 'heralds', label: 'Heralds', level: 2 },
]);

const SEARCH = Object.freeze({
  showSearch: true,
  searchLabel: 'Search factions',
  searchPlaceholder: 'Search factions',
  noMatchesHint: 'No faction matches',
  filteredCountTemplate: '{matched}/{total}',
});

/** The View Lab specimen's faction tree, whose query "s" drops a parent and keeps its child. */
const SPECIMEN_FACTIONS = Object.freeze([
  { value: 'smithing', label: 'Smithing Guild', icon: 'fas fa-hammer' },
  { value: 'bladesmiths', label: 'Bladesmiths', level: 1 },
  { value: 'locksmiths', label: 'Locksmiths', level: 1 },
  { value: 'court', label: 'Ember Court', icon: 'fas fa-crown' },
  { value: 'heralds', label: 'Heralds', level: 1, hint: 'Criers and envoys' },
]);

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-select-search-tree-',
  rawModules: SEARCHABLE_POPOVER_RAW_MODULES,
  compiledModules: [
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/Select.svelte',
  ],
  componentPath: 'src/ui/svelte/components/Select.svelte',
});

const created = [];
const chosen = [];

async function mountSelect(props = {}) {
  created.length = 0;
  chosen.length = 0;
  return harness.mount({
    options: FACTIONS,
    ariaLabel: 'Faction',
    onChange: (value) => {
      chosen.push(value);
    },
    ...props,
  });
}

const trigger = () => harness.target.querySelector(':scope .fabricate-select button');
const panel = () => harness.target.querySelector('.fabricate-select-popover');
const query = () => panel()?.querySelector('input');
const rows = () => [...harness.target.querySelectorAll('[role="option"]')];
const rowNamed = (label) =>
  rows().find((row) => row.querySelector('.fabricate-select-label')?.textContent === label);
const createRow = () => panel()?.querySelector('[data-popover-offer="create"]');
const labels = () => rows().map((row) => row.querySelector('.fabricate-select-label').textContent);
const countText = () => panel().querySelector('[data-popover-filtered-count]').textContent;

/** A row's text as a screen reader reads it: no `hidden` or `aria-hidden` subtree. */
function accessibleText(node) {
  if (node.nodeType === 3) return node.textContent;
  if (node.hidden || node.getAttribute?.('aria-hidden') === 'true') return '';
  return [...node.childNodes].map(accessibleText).join('');
}

async function settle() {
  await tick();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}

async function open() {
  trigger().click();
  flushSync();
  await settle();
}

async function type(text) {
  const field = query();
  field.value = text;
  field.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
  flushSync();
  await settle();
}

function press(element, key, modifiers = {}) {
  const event = new globalThis.KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...modifiers,
  });
  element.dispatchEvent(event);
  flushSync();
  return event;
}

/** The text of the element a row's `aria-describedby` names, or `null` when it names none. */
function description(row) {
  const id = row.getAttribute('aria-describedby');
  return id ? (document.querySelector(`[id="${id}"]`)?.textContent ?? '') : null;
}

before(() => harness.setup());
after(() => harness.teardown());

describe('the searchable Select', () => {
  it('announces a dialog, takes focus into the query on open and returns it on Escape', async () => {
    await mountSelect(SEARCH);
    assert.equal(trigger().getAttribute('aria-haspopup'), 'dialog');
    assert.ok(!trigger().hasAttribute('role'), 'the trigger is no combobox');
    await open();
    assert.ok(document.activeElement === query(), 'focus is in the query');
    assert.equal(query().getAttribute('role'), 'combobox');
    assert.equal(query().getAttribute('aria-label'), SEARCH.searchLabel);
    assert.equal(query().getAttribute('placeholder'), SEARCH.searchPlaceholder);
    press(query(), 'Escape');
    await settle();
    assert.ok(!panel(), 'Escape closes the panel');
    assert.ok(document.activeElement === trigger(), 'focus returns to the trigger');
    assert.deepEqual(chosen, []);
  });

  it('keeps the non-searchable form for a falsy showSearch', async () => {
    for (const showSearch of [false, 0, '']) {
      await mountSelect({ ...SEARCH, showSearch });
      assert.equal(trigger().getAttribute('aria-haspopup'), 'listbox');
      assert.equal(trigger().getAttribute('role'), 'combobox');
      await open();
      assert.ok(!query(), `no query field for ${JSON.stringify(showSearch)}`);
      assert.ok(!panel().querySelector('[data-popover-filtered-count]'), 'and no count');
    }
  });

  it('chooses the active row from the query by arrow and Enter', async () => {
    await mountSelect(SEARCH);
    await open();
    await type('min');
    press(query(), 'ArrowDown');
    press(query(), 'Enter');
    await settle();
    assert.deepEqual(chosen, ['miners']);
  });

  it('counts the matched rows in a polite live region as the query narrows', async () => {
    await mountSelect(SEARCH);
    await open();
    const count = panel().querySelector('[data-popover-filtered-count]');
    assert.equal(count.getAttribute('role'), 'status');
    assert.equal(count.getAttribute('aria-live'), 'polite');
    assert.equal(count.textContent, `${FACTIONS.length}/${FACTIONS.length}`);
    await type('er');
    assert.equal(count.textContent, `3/${FACTIONS.length}`, 'the caller’s own template');
    assert.deepEqual(
      labels(),
      ['Ironwrights’ Guild', 'Miners', 'Ember Court', 'Heralds'],
      'a kept child’s parent is listed and not counted'
    );
  });

  it('leaves Enter to the closed trigger’s press, which opens it, and opens on no arrow or typed character', async () => {
    await mountSelect(SEARCH);
    trigger().focus();
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'm']) {
      press(trigger(), key);
      await settle();
      assert.ok(!panel(), `${key} on the closed trigger opens nothing`);
    }
    const enter = press(trigger(), 'Enter');
    assert.ok(!enter.defaultPrevented, 'Enter is left to the button, whose press it makes');
    trigger().click();
    flushSync();
    await settle();
    assert.ok(Boolean(panel()), 'the press opens the list');
  });

  it('closes on Shift+Tab from the query and returns focus to the trigger', async () => {
    await mountSelect(SEARCH);
    await open();
    const event = press(query(), 'Tab', { shiftKey: true });
    await settle();
    assert.ok(event.defaultPrevented, 'the panel moves focus itself');
    assert.ok(!panel(), 'the panel closes');
    assert.ok(document.activeElement === trigger(), 'focus returns to the trigger');
    assert.deepEqual(chosen, []);
  });

  it('closes on Tab from the query while no create row is drawn', async () => {
    await mountSelect(SEARCH);
    await open();
    const event = press(query(), 'Tab');
    await settle();
    assert.ok(!event.defaultPrevented, 'focus moves on as the browser does');
    assert.ok(!panel(), 'Tab from the last stop closes the panel');
    assert.deepEqual(chosen, []);
  });

  it('draws no count without a template', async () => {
    await mountSelect({ ...SEARCH, filteredCountTemplate: '' });
    await open();
    assert.ok(!panel().querySelector('[data-popover-filtered-count]'));
  });

  it('says the caller’s no-matches hint for a query matching nothing', async () => {
    await mountSelect(SEARCH);
    await open();
    await type('zzz');
    assert.equal(rows().length, 0);
    assert.ok(panel().textContent.includes(SEARCH.noMatchesHint));
  });
});

describe('the Select’s create row', () => {
  const CREATE = { ...SEARCH, createTemplate: 'New faction “{name}”' };
  const withCreate = (props = {}) =>
    mountSelect({
      ...CREATE,
      onCreate: (name) => {
        created.push(name);
      },
      ...props,
    });

  it('is offered for a query no label names, as a focus stop, and hands onCreate the trimmed query', async () => {
    await withCreate();
    await open();
    assert.ok(!createRow(), 'no row for an empty query');
    await type('  Tidewatch  ');
    const row = createRow();
    assert.ok(Boolean(row), 'the create row is offered');
    assert.equal(row.textContent.trim(), CREATE.createTemplate.replace('{name}', 'Tidewatch'));
    assert.ok(row.tabIndex >= 0 && !row.disabled, 'the row is a tab stop');
    const fromQuery = press(query(), 'Tab');
    assert.ok(!fromQuery.defaultPrevented, 'Tab from the query moves on as the browser does');
    assert.ok(Boolean(panel()), 'the panel stays open while a stop follows the query');
    row.click();
    flushSync();
    await settle();
    assert.deepEqual(created, ['Tidewatch']);
    assert.deepEqual(chosen, [], 'creating chooses nothing');
    assert.ok(!panel(), 'the press closes the panel');
    assert.ok(document.activeElement === trigger(), 'and focus returns to the trigger');
  });

  it('closes the panel on Tab from the create row, the last stop', async () => {
    await withCreate();
    await open();
    await type('Tidewatch');
    createRow().focus();
    press(createRow(), 'Tab');
    await settle();
    assert.ok(!panel(), 'Tab from the last stop closes the panel');
    assert.deepEqual(created, []);
  });

  it('closes on Escape from the create row and returns focus to the trigger', async () => {
    await withCreate();
    await open();
    await type('Tidewatch');
    createRow().focus();
    press(createRow(), 'Escape');
    await settle();
    assert.ok(!panel(), 'Escape closes the panel');
    assert.ok(document.activeElement === trigger(), 'focus returns to the trigger');
    assert.deepEqual(created, []);
  });

  it('keeps the panel open on Shift+Tab from the create row, whose stop before it is the query', async () => {
    await withCreate();
    await open();
    await type('Tidewatch');
    createRow().focus();
    const event = press(createRow(), 'Tab', { shiftKey: true });
    await settle();
    assert.ok(!event.defaultPrevented, 'focus moves back as the browser does');
    assert.ok(Boolean(panel()), 'the panel stays open');
    const stops = [...panel().querySelectorAll('input, button:not([tabindex="-1"])')];
    assert.ok(stops.at(-2) === query() && stops.at(-1) === createRow(), 'the query is before it');
  });

  for (const typed of [
    'ember court',
    'EMBER COURT',
    'Ember  Court',
    '  ember   court ',
    'Ember\tCourt',
    'Ember\u{A0}Court',
  ]) {
    it(`is not offered for ${JSON.stringify(typed)}, which names an option`, async () => {
      await withCreate();
      await open();
      await type(typed);
      assert.ok(!createRow());
    });
  }

  it('is not offered for a query naming a label written with outer white space', async () => {
    await withCreate({ options: [{ value: 'court', label: ' Ember Court ' }] });
    await open();
    await type('Ember Court');
    assert.ok(!createRow());
  });

  it('is not offered for a query naming a nested option under another parent', async () => {
    await withCreate();
    await open();
    await type('Miners');
    assert.ok(!createRow(), 'a label anywhere in the tree blocks the row');
  });

  it('leaves the panel open when onCreate throws, and Escape still closes it', async () => {
    await withCreate({
      onCreate: () => {
        throw new Error('the caller failed');
      },
    });
    await open();
    await type('Tidewatch');
    const view = document.defaultView;
    const onError = (event) => event.preventDefault?.();
    view.addEventListener('error', onError);
    try {
      createRow().click();
      flushSync();
      await settle();
    } finally {
      view.removeEventListener('error', onError);
    }
    assert.ok(Boolean(panel()), 'the panel stays open');
    press(query(), 'Escape');
    await settle();
    assert.ok(!panel(), 'Escape recovers');
    assert.ok(document.activeElement === trigger(), 'and returns focus to the trigger');
    assert.deepEqual(chosen, []);
  });

  for (const [why, props] of [
    ['without onCreate', { onCreate: undefined }],
    ['without a template', { createTemplate: '' }],
    ['with a template of white space alone', { createTemplate: ' '.repeat(3) }],
    ['without search', { showSearch: false }],
  ]) {
    it(`is not drawn ${why}`, async () => {
      await withCreate(props);
      await open();
      if (query()) await type('Tidewatch');
      assert.ok(!createRow());
    });
  }
});

describe('the Select’s two-level tree', () => {
  it('describes a level-1 row by the label of the level-0 row above it, and indents it', async () => {
    await mountSelect();
    await open();
    assert.equal(description(rowNamed('Smiths')), FACTIONS[0].label);
    assert.equal(description(rowNamed('Miners')), FACTIONS[0].label);
    assert.equal(description(rowNamed('Heralds')), FACTIONS[3].label, 'level 2 draws at 1');
    for (const label of ['Ironwrights’ Guild', 'Ember Court']) {
      assert.equal(description(rowNamed(label)), null, `${label} has no parent`);
      assert.ok(!rowNamed(label).querySelector('.fabricate-select-indent'));
    }
    assert.ok(Boolean(rowNamed('Smiths').querySelector('.fabricate-select-indent')));
  });

  it('draws a level-1 row with nothing above it at level 0', async () => {
    await mountSelect({ options: [{ value: 'stray', label: 'Stray', level: 1 }, ...FACTIONS] });
    await open();
    assert.equal(description(rowNamed('Stray')), null);
    assert.ok(!rowNamed('Stray').querySelector('.fabricate-select-indent'));
  });

  it('keeps a filtered child’s parent listed above it and in its description', async () => {
    await mountSelect(SEARCH);
    await open();
    await type('herald');
    assert.deepEqual(labels(), ['Ember Court', 'Heralds']);
    assert.equal(description(rowNamed('Heralds')), FACTIONS[3].label);
    assert.equal(countText(), `1/${FACTIONS.length}`, 'the parent is not counted');
  });

  it('marks the kept parent and skips it with the cursor, which a pointer can still choose', async () => {
    await mountSelect(SEARCH);
    await open();
    await type('herald');
    assert.ok(rowNamed('Ember Court').hasAttribute('data-filter-context'), 'the parent is marked');
    assert.ok(!rowNamed('Heralds').hasAttribute('data-filter-context'), 'the match is not');
    assert.ok(
      !rowNamed('Ember Court').hasAttribute('aria-disabled'),
      'the parent is context, not disabled'
    );
    const active = () => query().getAttribute('aria-activedescendant');
    for (const key of ['ArrowDown', 'ArrowUp']) {
      press(query(), key);
      assert.equal(active(), rowNamed('Heralds').id, `${key} lands on the match alone`);
    }
    press(query(), 'Enter');
    await settle();
    assert.deepEqual(chosen, ['heralds'], 'the arrows and Enter choose the match');
    await open();
    await type('herald');
    rowNamed('Ember Court').click();
    flushSync();
    await settle();
    assert.deepEqual(chosen, ['heralds', 'court'], 'a press chooses the parent');
  });

  it('unmarks the parent once a later query matches it', async () => {
    await mountSelect(SEARCH);
    await open();
    await type('herald');
    assert.ok(rowNamed('Ember Court').hasAttribute('data-filter-context'));
    await type('ember');
    assert.deepEqual(labels(), ['Ember Court']);
    assert.ok(
      !rowNamed('Ember Court').hasAttribute('data-filter-context'),
      'the match is unmarked'
    );
    assert.equal(countText(), `1/${FACTIONS.length}`);
  });

  it('keeps Ember Court above Heralds for a query that drops the parent alone', async () => {
    await mountSelect({ ...SEARCH, options: SPECIMEN_FACTIONS });
    await open();
    await type('s');
    assert.deepEqual(labels(), [
      'Smithing Guild',
      'Bladesmiths',
      'Locksmiths',
      'Ember Court',
      'Heralds',
    ]);
    assert.ok(Boolean(rowNamed('Heralds').querySelector('.fabricate-select-indent')));
    assert.equal(countText(), `4/${SPECIMEN_FACTIONS.length}`, 'the count is the matched number');
  });

  it('spans the parent’s glyph column in the indent only under a parent that draws a glyph', async () => {
    await mountSelect({
      options: [
        { value: 'guild', label: 'Guild', icon: 'fas fa-hammer' },
        { value: 'smiths', label: 'Smiths', level: 1 },
        { value: 'court', label: 'Court' },
        { value: 'heralds', label: 'Heralds', level: 1 },
      ],
    });
    await open();
    const indent = (label) => rowNamed(label).querySelector('.fabricate-select-indent');
    assert.ok(indent('Smiths').classList.contains('fabricate-select-indent-past-glyph'));
    assert.ok(!indent('Heralds').classList.contains('fabricate-select-indent-past-glyph'));
  });

  it('hides the indent and the parent’s label from the nested row’s own text', async () => {
    await mountSelect();
    await open();
    const row = rowNamed('Miners');
    assert.equal(row.querySelector('.fabricate-select-indent').getAttribute('aria-hidden'), 'true');
    const described = document.querySelector(`[id="${row.getAttribute('aria-describedby')}"]`);
    assert.ok(described.hidden, 'the description is hidden text');
    assert.equal(accessibleText(row).trim(), 'Miners', 'the row reads its own label alone');
  });

  it('draws an option’s glyph before its label, hidden from the name', async () => {
    await mountSelect({ showTick: false });
    await open();
    const glyph = rowNamed('Ember Court').firstElementChild;
    assert.ok(glyph.classList.contains('fabricate-select-icon'));
    assert.ok(glyph.classList.contains('fa-crown'));
    assert.equal(glyph.getAttribute('aria-hidden'), 'true');
    assert.ok(!rowNamed('Smiths').querySelector('.fabricate-select-icon'));
  });
});

describe('the Select’s hint matching', () => {
  it('leaves a query that matches only a hint unmatched while matchHint is unset', async () => {
    await mountSelect(SEARCH);
    await open();
    await type('anvil');
    assert.equal(rows().length, 0, 'the default filter reads the label alone');
  });

  it('matches the hint as well as the label for a truthy matchHint', async () => {
    await mountSelect({ ...SEARCH, matchHint: true });
    await open();
    await type('anvil');
    assert.deepEqual(labels(), ['Ironwrights’ Guild', 'Smiths']);
    assert.equal(countText(), `1/${FACTIONS.length}`);
    await type('ember');
    assert.deepEqual(labels(), ['Ember Court'], 'the label still matches');
  });
});

describe('the Select’s valueLabel', () => {
  /** Each nested option named by its path from the level-0 option above it. */
  const parentOf = (index) => FACTIONS.slice(0, index).findLast((option) => !option.level);
  const PATHS = FACTIONS.map((option, index) =>
    option.level ? { ...option, valueLabel: `${parentOf(index).label} › ${option.label}` } : option
  );
  const shown = () => trigger().querySelector('.fabricate-select-value').textContent;

  for (const [why, options, path] of [
    ['writes the chosen option’s valueLabel on the trigger', PATHS, PATHS[1].valueLabel],
    ['writes the label on the trigger for an option without one', FACTIONS, FACTIONS[1].label],
  ]) {
    it(`${why}, and lists the label`, async () => {
      await mountSelect({ ...SEARCH, options, value: 'smiths' });
      assert.equal(shown(), path);
      await open();
      assert.deepEqual(
        labels(),
        FACTIONS.map((option) => option.label)
      );
    });
  }

  it('matches a query against valueLabel too, so a parent’s name finds its children', async () => {
    for (const [options, matched] of [
      [PATHS, FACTIONS.slice(0, 3)],
      [FACTIONS, FACTIONS.slice(0, 1)],
    ]) {
      await mountSelect({ ...SEARCH, options });
      await open();
      await type('ironwrights');
      assert.deepEqual(
        labels(),
        matched.map((option) => option.label)
      );
    }
  });
});
