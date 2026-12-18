/**
 * The Select's searchable form, its two-level option tree and its create row, mounted: focus on
 * open, Escape and Tab, the polite count, the create row as a focus stop, a level-1 row's
 * description naming its parent, option glyphs, and hint matching only on request.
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
  filteredCountTemplate: '{matched} of {total}',
});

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
    assert.equal(count.textContent, `${FACTIONS.length} of ${FACTIONS.length}`);
    await type('er');
    assert.equal(count.textContent, `${rows().length} of ${FACTIONS.length}`);
    assert.ok(rows().length < FACTIONS.length, 'the query narrowed the list');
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

  it('is not offered for a query that names an option, in any case', async () => {
    await withCreate();
    await open();
    await type('ember court');
    assert.ok(!createRow());
  });

  for (const [why, props] of [
    ['without onCreate', { onCreate: undefined }],
    ['without a template', { createTemplate: '' }],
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

  it('keeps a filtered child’s parent in its description', async () => {
    await mountSelect(SEARCH);
    await open();
    await type('herald');
    assert.equal(rows().length, 1);
    assert.equal(description(rows()[0]), FACTIONS[3].label);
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
    assert.deepEqual(
      rows().map((row) => row.querySelector('.fabricate-select-label').textContent),
      ['Smiths']
    );
    await type('miners');
    assert.equal(rows().length, 1, 'the label still matches');
  });
});
