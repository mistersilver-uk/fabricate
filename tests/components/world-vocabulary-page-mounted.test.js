/** Mounted coverage for the world Tags & Categories screen. */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  openSelectPanel,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const WORLD_VOCABULARY = 'FABRICATE.Admin.Manager.Scoped.WorldVocabulary';
/** One panel's shipped string, `group` being its lang group under the world vocabulary root. */
const panelCopy = (group, field, data = {}) => rendered(`${WORLD_VOCABULARY}.${group}.${field}`, data);

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-world-vocabulary-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    // IconPicker positions its panel through the shared action.
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/model/managerBrowserViewState.js',
    // The page's own pure leaf and the World Vocabulary core it imports. Omitting either does
    // not fail a test: it HANGS the whole file behind one ERR_MODULE_NOT_FOUND, which
    // `node --test` reports as `# cancelled`.
    'src/ui/svelte/apps/manager/scoped/worldVocabularyStudio.js',
    // The shared shell's own pure leaf, imported by the studio AND by the panel, and
    // the scalar helper its `inputNormalizer` folds tags with.
    'src/ui/svelte/apps/manager/vocabularyShell.js',
    'src/utils/scalars.js',
    'src/systems/worldVocabulary.js',
    'src/utils/componentCategories.js',
    // The ONE implementation behind both category shims; imports nothing.
    'src/utils/categoryNormalization.js',
    'src/utils/recipeCategories.js',
  ],
  compiledModules: [
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/IconPicker.svelte',
    'src/ui/svelte/apps/manager/InlineVocabularyAdd.svelte',
    'src/ui/svelte/apps/manager/VocabularyPanel.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/FilterBar.svelte',
    'src/ui/svelte/apps/manager/VocabularyShell.svelte',
    'src/ui/svelte/apps/manager/VocabularyShellPanel.svelte',
    'src/ui/svelte/apps/manager/scoped/WorldVocabularyPage.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/scoped/WorldVocabularyPage.svelte',
});

/** A projected row, in the shape `projectWorldVocabulary` publishes. */
function row(id, name, totalUsage, confirmTokens, silentlyDeletable) {
  return { id, name, totalUsage, confirmTokens, silentlyDeletable };
}

/** The three affordance states, in ONE panel. */
function vocabulary() {
  return {
    available: true,
    total: 5,
    componentCategories: [
      // REFERENCED. Confirm-gated, reference chip, neutral delete.
      row('reagent', 'Reagent', 3, { defaults: 0, inheriting: 0 }, false),
      // GENUINELY UNUSED. `Unused` chip, destructive delete, one click.
      row('spare', 'Spare', 0, { defaults: 0, inheriting: 0 }, true),
      // ZERO REFERENCES AND STILL NOT SILENTLY DELETABLE. The row the conjunction exists for.
      row('curios', 'Curios', 0, { defaults: 2, inheriting: 4 }, false),
    ],
    componentTags: [row('herb', 'herb', 2, { components: 1 }, false)],
    recipeCategories: [row('potions', 'Potions', 4, {}, false)],
  };
}

function mountProps(overrides = {}) {
  return {
    vocabulary: vocabulary(),
    actions: { addEntry: async () => true, removeEntry: async () => true },
    systems: [{ id: 'sys-a', name: 'Alpha' }],
    ...overrides,
  };
}

const panelSelector = (kind) => `[data-vocabulary-panel="${kind}"]`;
const categoryCard = (root, id) =>
  root.querySelector(`${panelSelector('componentCategories')} [data-component-category-id="${id}"]`);

/** The fixture row `id` of one vocabulary kind, so an expectation reads the test's own input. */
const fixtureRow = (kind, id) => vocabulary()[kind].find((entry) => entry.id === id);

/** The confirm sentence's own slots for a fixture row, as the panel fills them. */
const confirmSlots = ({ name, totalUsage }, extra = {}) => ({ name, count: String(totalUsage), ...extra });

describe('the world Tags & Categories screen', () => {
  let restoreCopy;
  before(async () => {
    await harness.setup();
    // AFTER `setup()`, which installs its own two-label stub. The studio localizes first and
    // fills each `{slot}` itself.
    restoreCopy = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreCopy();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('renders one child of <main>, an accessible name, and all three panels', async () => {
    const root = await harness.mount(mountProps());
    const main = root.querySelector('main.manager-main[data-scoped-page="world-vocabulary"]');
    assert.ok(Boolean(main), 'the page renders its own route hook');
    assert.equal(
      main.getAttribute('aria-label'),
      rendered('FABRICATE.Admin.Manager.Scoped.VocabularyTitle'),
      'the released full-width main keeps the accessible name the placeholder supplied'
    );
    // ONE CHILD, because `.manager-main` is `grid-template-rows: minmax(0, 1fr)` on this route:
    assert.equal(main.children.length, 1, '<main> renders exactly one element child');
    for (const kind of ['componentCategories', 'componentTags', 'recipeCategories']) {
      assert.ok(Boolean(root.querySelector(panelSelector(kind))), `${kind} panel renders`);
    }
  });

  it('drives all THREE renderings of the one-click delete from the same per-row predicate', async () => {
    const root = await harness.mount(mountProps());

    // ROW 1 — referenced. Reference chip, no destructive tone, and a click opens the confirm.
    const referenced = categoryCard(root, 'reagent');
    assert.ok(
      Boolean(referenced.querySelector('.manager-chip i.fas.fa-link')),
      'a referenced row states its count on the reference chip'
    );
    assert.ok(
      !referenced.querySelector('.manager-vocabulary-chip-unused'),
      'a referenced row is never marked Unused'
    );
    assert.equal(
      referenced.querySelector('.fabricate-icon-button').className.includes('is-danger'),
      false,
      'a referenced row does not wear the immediate-delete treatment'
    );
    referenced.querySelector('.fabricate-icon-button').click();
    flushSync();
    assert.ok(
      Boolean(root.querySelector('[data-vocabulary-confirm="reagent"]')),
      'a referenced row opens the two-step confirm'
    );
    root.querySelector('[data-vocabulary-cancel-remove]').click();
    flushSync();

    // ROW 2 — the POSITIVE CONTROL. A "confirm everything" fix.
    const unused = categoryCard(root, 'spare');
    assert.ok(
      Boolean(unused.querySelector('.manager-vocabulary-chip-unused')),
      'an entry nothing names and whose deletion rewrites nothing is marked Unused'
    );
    assert.ok(
      unused.querySelector('.fabricate-icon-button').className.includes('is-danger'),
      'and it wears the immediate-delete treatment'
    );
    const removed = [];
    harness.remount();
    const secondRoot = await harness.mount(
      mountProps({
        actions: {
          addEntry: async () => true,
          removeEntry: async (kind, id) => {
            removed.push(`${kind}:${id}`);
            return true;
          },
        },
      })
    );
    categoryCard(secondRoot, 'spare').querySelector('.fabricate-icon-button').click();
    flushSync();
    assert.deepEqual(removed, ['componentCategories:spare'], 'and it deletes in ONE click');
    assert.ok(
      !secondRoot.querySelector('[data-vocabulary-confirm="spare"]'),
      'with no confirm strip at all'
    );

    // ROW 3 — zero references, four inheriting systems. Every rendering must agree.
    const gated = categoryCard(secondRoot, 'curios');
    assert.ok(
      !gated.querySelector('.manager-vocabulary-chip-unused'),
      'a zero-reference row whose deletion rewrites a world default is NOT marked Unused'
    );
    assert.ok(
      Boolean(gated.querySelector('.manager-chip i.fas.fa-link')),
      'it renders its honest reference count instead'
    );
    assert.equal(
      gated.querySelector('.fabricate-icon-button').className.includes('is-danger'),
      false,
      'and it does not wear the immediate-delete treatment'
    );
    gated.querySelector('.fabricate-icon-button').click();
    flushSync();
    assert.ok(
      Boolean(secondRoot.querySelector('[data-vocabulary-confirm="curios"]')),
      'it opens the confirm even though nothing references it'
    );
    assert.deepEqual(removed, ['componentCategories:spare'], 'and it deletes NOTHING on one click');
  });

  it('substitutes every token in every confirm sentence, per kind', async () => {
    const root = await harness.mount(mountProps());
    const sentences = [];
    for (const [kind, attribute, id] of [
      ['componentCategories', 'data-component-category-id', 'curios'],
      ['componentTags', 'data-component-tag-id', 'herb'],
      ['recipeCategories', 'data-recipe-category-id', 'potions'],
    ]) {
      const card = root.querySelector(`${panelSelector(kind)} [${attribute}="${id}"]`);
      card.querySelector('.fabricate-icon-button').click();
      flushSync();
      const copy = root.querySelector(`[data-vocabulary-confirm="${id}"] .manager-vocabulary-confirm-copy`);
      assert.ok(Boolean(copy), `${kind} opens a confirm strip carrying its sentence`);
      sentences.push(copy.textContent);
      root.querySelector('[data-vocabulary-cancel-remove]').click();
      flushSync();
    }
    // `confirmSentence` merges the row's own tokens over `{name}` and `{count}`, and the cascade
    // clause is substituted from the row's tokens before it lands in `{cascade}`; a token left
    // unfilled would break the equality.
    const curios = fixtureRow('componentCategories', 'curios');
    const herb = fixtureRow('componentTags', 'herb');
    const potions = fixtureRow('recipeCategories', 'potions');
    const { defaults, inheriting } = curios.confirmTokens;
    assert.deepEqual(sentences, [
      panelCopy(
        'ComponentCategories',
        'RemoveConfirm',
        confirmSlots(curios, {
          cascade: panelCopy('ComponentCategories', 'CascadeSome', {
            defaults: String(defaults),
            inheriting: String(inheriting),
          }),
        })
      ),
      panelCopy(
        'ComponentTags',
        'RemoveConfirm',
        confirmSlots(herb, {
          cascade: panelCopy('ComponentTags', 'CascadeSome', {
            components: String(herb.confirmTokens.components),
          }),
        })
      ),
      panelCopy('RecipeCategories', 'RemoveConfirm', confirmSlots(potions)),
    ]);
  });

  it('gives each panel its own row hook, input id and sort label id', async () => {
    const root = await harness.mount(mountProps());
    const rowAttributes = ['data-recipe-category-id', 'data-component-category-id', 'data-component-tag-id'];
    // THREE PANELS ARE MOUNTED AT ONCE.
    for (const attribute of rowAttributes) {
      assert.equal(
        root.querySelectorAll(`[${attribute}]`).length > 0,
        true,
        `${attribute} resolves rows`
      );
    }
    const inputIds = [...root.querySelectorAll('input[id^="world-vocabulary-"]')].map((el) => el.id);
    assert.equal(new Set(inputIds).size, inputIds.length, 'no two add fields share an id');
    assert.equal(inputIds.length, 3, 'one add field per panel');

    const labels = [...root.querySelectorAll('.manager-vocabulary-shell-sort-label')];
    assert.equal(labels.length, 3, 'one Sort by label per panel');
    assert.equal(
      new Set(labels.map((label) => label.id)).size,
      3,
      'three copies of one hardcoded id would send every aria-labelledby to the first'
    );
    const triggers = [...root.querySelectorAll('[data-vocabulary-sort]')];
    assert.equal(triggers.length, 3, 'one sort trigger per panel');
    for (const trigger of triggers) {
      const target = root.querySelector(`#${trigger.getAttribute('aria-labelledby')}`);
      assert.ok(Boolean(target), 'each sort trigger names a label that exists');
      assert.equal(
        target.closest('[data-vocabulary-panel]'),
        trigger.closest('[data-vocabulary-panel]'),
        'and it is the label inside its OWN panel'
      );
    }
  });

  it('renders the direction control as a real toggle that reverses the order', async () => {
    const root = await harness.mount(mountProps());
    const panel = root.querySelector(panelSelector('componentCategories'));
    const toggle = panel.querySelector('button[data-vocabulary-direction]');
    assert.equal(toggle.getAttribute('type'), 'button', 'a bare <button> would submit nothing');
    assert.equal(toggle.getAttribute('aria-pressed'), 'true', 'ascending is the resting state');
    assert.ok(Boolean(toggle.getAttribute('title')), 'the toggle states what it does');

    const namesNow = () =>
      [...panel.querySelectorAll('[data-component-category-id] .manager-vocabulary-main strong')].map(
        (el) => el.textContent
      );
    assert.deepEqual(namesNow(), ['Curios', 'Reagent', 'Spare'], 'Name A-Z is the resting order');
    toggle.click();
    flushSync();
    assert.equal(
      panel.querySelector('button[data-vocabulary-direction]').getAttribute('aria-pressed'),
      'false'
    );
    assert.deepEqual(namesNow(), ['Spare', 'Reagent', 'Curios'], 'and the toggle reverses it');
  });

  it('reports a deletion that did not land, from a live region that existed before it', async () => {
    const root = await harness.mount(
      mountProps({ actions: { addEntry: async () => true, removeEntry: async () => false } })
    );
    // THE REGION IS IN THE DOCUMENT AT MOUNT.
    const before = root.querySelector('[data-vocabulary-status]');
    assert.ok(Boolean(before), 'the live region exists before there is anything to announce');
    assert.equal(before.textContent.trim(), '', 'and it is empty until then');
    assert.equal(
      before.getAttribute('role'),
      'alert',
      'a deletion the GM asked for and did not get is an interruption, not a progress note'
    );

    categoryCard(root, 'spare').querySelector('.fabricate-icon-button').click();
    await Promise.resolve();
    await Promise.resolve();
    flushSync();
    const status = root.querySelector('[data-vocabulary-status]');
    assert.equal(status, before, 'the SAME element is filled, never a replacement one');
    assert.equal(
      status.textContent.trim(),
      rendered(`${WORLD_VOCABULARY}.RemoveFailed`),
      'a refused deletion is stated on the page'
    );
  });

  it('states the reference count ALONE when a deletion rewrites nothing', async () => {
    // The common case for both component vocabularies is that nothing cascades.
    const root = await harness.mount(mountProps());
    categoryCard(root, 'reagent').querySelector('.fabricate-icon-button').click();
    flushSync();
    const copy = root
      .querySelector('[data-vocabulary-confirm="reagent"] .manager-vocabulary-confirm-copy')
      .textContent.trim();
    assert.equal(
      copy,
      panelCopy(
        'ComponentCategories',
        'RemoveConfirm',
        confirmSlots(fixtureRow('componentCategories', 'reagent'), {
          cascade: panelCopy('ComponentCategories', 'CascadeNone'),
        })
      ),
      'the reference count, then the clause for a deletion that rewrites nothing, never a zero'
    );
  });

  it('drives the add form: a duplicate is blocked, a valid value is normalized', async () => {
    const added = [];
    const root = await harness.mount(
      mountProps({
        actions: {
          addEntry: async (kind, value) => {
            added.push(`${kind}:${value}`);
            return true;
          },
          removeEntry: async () => true,
        },
      })
    );
    const panel = root.querySelector(panelSelector('componentTags'));
    const input = panel.querySelector('input#world-vocabulary-component-tag-add');
    assert.ok(Boolean(input), 'the tag panel owns its own add field');

    const type = (value) => {
      input.value = value;
      input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
      flushSync();
    };

    // A DUPLICATE, in the OTHER case. De-duplication is on the derived id.
    type('HERB');
    const blockedHint = panel.querySelector('.manager-vocabulary-hint');
    assert.ok(Boolean(blockedHint), 'the add form states a hint');
    assert.equal(
      blockedHint.textContent.trim(),
      panelCopy('ComponentTags', 'DuplicateFeedback'),
      'a duplicate is refused before submit'
    );
    panel.querySelector('[data-inline-vocabulary-add]')?.dispatchEvent(
      new globalThis.Event('submit', { bubbles: true, cancelable: true })
    );
    flushSync();
    assert.deepEqual(added, [], 'and a blocked hint refuses the submit');

    // A VALID VALUE, submitted, and handed over LOWERCASED — the tag vocabulary's own rule.
    type('  Moss  ');
    panel.querySelector('[data-inline-vocabulary-add]').dispatchEvent(
      new globalThis.Event('submit', { bubbles: true, cancelable: true })
    );
    await Promise.resolve();
    await Promise.resolve();
    flushSync();
    assert.deepEqual(
      added,
      ['componentTags:moss'],
      'the value reaching the write path is the NORMALIZED one, not the raw input'
    );
  });

  it('draws each vocabulary’s OWN empty state when it has no entries', async () => {
    const root = await harness.mount(
      mountProps({
        vocabulary: {
          available: true,
          total: 0,
          componentCategories: [],
          componentTags: [],
          recipeCategories: [],
        },
      })
    );
    const empties = [
      ['componentCategories', 'ComponentCategories'],
      ['componentTags', 'ComponentTags'],
      ['recipeCategories', 'RecipeCategories'],
    ].map(([kind, group]) => {
      const empty = root.querySelector(`${panelSelector(kind)} .manager-empty`);
      return [
        [empty?.querySelector('h3')?.textContent, empty?.querySelector('p')?.textContent],
        [panelCopy(group, 'EmptyTitle'), panelCopy(group, 'EmptyHint')],
      ];
    });
    for (const [drawn, expected] of empties) {
      assert.deepEqual(drawn, expected, 'each empty panel states its OWN title and hint');
    }
  });

  it('states a search MISS with the query the GM typed', async () => {
    const root = await harness.mount(mountProps());
    const panel = root.querySelector(panelSelector('componentCategories'));
    const search = panel.querySelector('.fabricate-search input');
    search.value = 'zzz';
    search.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    flushSync();

    const miss = panel.querySelector('.manager-empty');
    assert.ok(Boolean(miss), 'a query with no surviving rows renders the search-miss state');
    assert.equal(
      miss.textContent.trim(),
      panelCopy('ComponentCategories', 'SearchMiss', { query: search.value }),
      'the query is substituted'
    );
    assert.equal(
      panel.querySelectorAll('[data-component-category-id]').length,
      0,
      'and no row survives it'
    );
  });

  it('sorts by References, and the direction toggle reverses that too', async () => {
    const root = await harness.mount(mountProps());
    const panel = root.querySelector(panelSelector('componentCategories'));
    const sort = `${panelSelector('componentCategories')} [data-vocabulary-sort]`;
    assert.equal(
      assertSelectHasResolvedName(root, sort),
      rendered('FABRICATE.Admin.Manager.Scoped.List.SortByLabel')
    );
    assert.equal(root.querySelector(sort).getAttribute('data-select-size'), 'toolbar');
    assert.ok(
      openSelectPanel(root, sort).classList.contains('fabricate-select-popover-ticked'),
      'the sort keys are cousins, so the list keeps its tick column'
    );
    assert.deepEqual(selectOptionValues(root, sort), ['name', 'references']);
    chooseSelectOption(root, sort, 'references');
    assert.equal(
      selectTriggerText(root, sort),
      rendered('FABRICATE.Admin.Manager.TagsCategories.References')
    );

    const namesNow = () =>
      [...panel.querySelectorAll('[data-component-category-id] .manager-vocabulary-main strong')].map(
        (el) => el.textContent
      );
    // 0, 0, 3 ascending, with the two zeroes tie-broken by name.
    assert.deepEqual(namesNow(), ['Curios', 'Spare', 'Reagent']);
    panel.querySelector('button[data-vocabulary-direction]').click();
    flushSync();
    assert.deepEqual(namesNow(), ['Reagent', 'Curios', 'Spare']);
  });
});
