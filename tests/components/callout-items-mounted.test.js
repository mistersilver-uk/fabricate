/** `Callout`'s `items` mounted: the folded explainer's glyph-led points. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { importedModules, lazilyImportedModules } from '../helpers/moduleAst.js';
import { sourceAstEntriesUnder } from '../helpers/parsedSource.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { rendersComponent } from '../helpers/svelteStructureContract.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const CALLOUT_PATH = 'src/ui/svelte/components/Callout.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-callout-items-',
  compiledModules: [CALLOUT_PATH],
  componentPath: CALLOUT_PATH,
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const ITEMS = [
  { icon: 'fas fa-cubes', lead: 'Lead one.', text: 'Text one.' },
  { icon: 'fas fa-code', lead: 'Lead two.', text: '' },
];

describe('Callout items', () => {
  it('renders each item as its glyph, its lead and its non-empty text in a note', async () => {
    const root = await harness.mount({ text: 'Body', items: ITEMS, 'data-x': true });
    const note = root.querySelector('[data-x]');
    assert.ok(Boolean(note), 'the hook lands on the root');
    assert.equal(note.tagName, 'DIV', 'items alone make the root structured');
    assert.equal(note.getAttribute('role'), 'note');
    assert.equal(note.getAttribute('data-x'), 'true');
    assert.equal(note.querySelector('.manager-callout-text').textContent, 'Body');

    const rows = [
      ...note.querySelectorAll(':scope .manager-callout-items > .manager-callout-item'),
    ];
    assert.equal(rows.length, 2, 'one row per item');
    assert.equal(note.querySelector('.manager-callout-items').getAttribute('role'), 'list');
    for (const [index, row] of rows.entries()) {
      assert.equal(row.getAttribute('role'), 'listitem');
      const glyph = row.querySelector(':scope > i');
      for (const token of ITEMS[index].icon.split(' ')) {
        assert.ok(glyph.classList.contains(token), `the item glyph wears ${token}`);
      }
      assert.equal(glyph.getAttribute('aria-hidden'), 'true');
      assert.equal(
        row.querySelector('.manager-callout-item-lead').textContent,
        ITEMS[index].lead,
        'the lead renders'
      );
    }
    assert.equal(
      rows[0].querySelector(':scope > span').textContent,
      'Lead one. Text one.',
      'the lead and its text read as one sentence pair, one space apart'
    );
    assert.ok(
      !rows[1].querySelector('.manager-callout-item-text'),
      'an empty text renders no line'
    );
  });

  it('draws no body line, glyph or lead that the caller did not pass', async () => {
    const root = await harness.mount({
      title: 'Title',
      items: [{ text: 'Bare point.' }],
      'data-x': true,
    });
    const note = root.querySelector('[data-x]');
    assert.ok(!note.querySelector('.manager-callout-text'), 'no text draws no body line');
    const row = note.querySelector('.manager-callout-item');
    assert.ok(!row.querySelector(':scope > i'), 'no icon draws no glyph box');
    assert.ok(!row.querySelector('.manager-callout-item-lead'), 'no lead draws no lead');
    assert.equal(row.querySelector('.manager-callout-item-text').textContent, 'Bare point.');
  });

  it('draws the same points when a member that is not an object sits among them', async () => {
    const clean = await harness.mount({ items: ITEMS, 'data-x': true });
    const drawn = clean.querySelector('[data-x]').outerHTML;
    harness.remount();
    const items = [null, ITEMS[0], 'x', 3, ITEMS[1]];
    const mixed = await harness.mount({ items, 'data-x': true });
    assert.equal(
      mixed.querySelector('[data-x]').outerHTML,
      drawn,
      'the valid points are unchanged'
    );
  });

  it('draws no leading glyph for a null icon, and keeps each item its own', async () => {
    const root = await harness.mount({ icon: null, items: ITEMS, 'data-x': true });
    const note = root.querySelector('[data-x]');
    assert.ok(!note.querySelector(':scope > i'), 'a null icon draws no leading glyph');
    const glyphs = [...note.querySelectorAll(':scope .manager-callout-item > i')];
    assert.equal(glyphs.length, 2, 'each item keeps its own glyph');
    const body = note.querySelector(':scope > .manager-callout-body');
    assert.ok(body.firstElementChild.matches('.manager-callout-items'), 'the items open the body');
    harness.remount();
    const plain = await harness.mount({ items: ITEMS, 'data-x': true });
    const leading = plain.querySelector(':scope [data-x] > i');
    assert.ok(leading?.classList.contains('fa-circle-info'), 'an absent icon keeps the default');
  });

  it('keeps the plain paragraph when there are no items', async () => {
    const root = await harness.mount({ text: 'Body', 'data-x': true });
    const note = root.querySelector('[data-x]');
    assert.equal(note.tagName, 'P', 'no title, actions or items is the plain form');
    assert.ok(!note.querySelector('.manager-callout-items'), 'and draws no list');
  });

  it('retires the explainer card: no file, import or render of it remains', () => {
    const retired = 'ExplainerCard';
    const namesIt = (specifier) => specifier.endsWith(`/${retired}.svelte`);
    const users = [...sourceAstEntriesUnder('src'), ...sourceAstEntriesUnder('scripts')]
      .filter(
        ([path, ast]) =>
          namesIt(path) ||
          [...importedModules(ast), ...lazilyImportedModules(ast)].some(namesIt) ||
          (ast.fragment !== undefined && rendersComponent(ast, retired))
      )
      .map(([path]) => path);
    assert.deepEqual(users, []);
  });
});
