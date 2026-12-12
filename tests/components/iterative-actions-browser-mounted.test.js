/**
 * The Actions browser, mounted: rows and cards, the toggles and category filter that
 * combine, the pager, both empty states and the filtered one, and state that outlives the editor.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { createActionsBrowserState } from '../../src/ui/model/managerBrowserViewState.js';
import { actionIssueCounts } from '../../src/ui/svelte/apps/manager/iterative/iterativeLibraryModel.js';
import { craftingAction as action } from '../helpers/iterativeAttemptFixtures.js';
import { installKeyedI18n, localizedIn, rendered } from '../helpers/localizedCopy.js';
import {
  chooseSelectOption,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/ActionsBrowserView.svelte';

const counter = (id, label) => ({ id, label, limit: 'none' });
const HEAT = 'Heat';
const COUNTERS = [counter('heat', HEAT), counter('temper', 'Temper')];
const ACTIONS = [
  action('stoke', 'Stoke the forge', {
    description: 'Feed the fire.',
    categories: ['Fire'],
    effects: [{ id: 'warm' }],
  }),
  action('strike', 'Strike', {
    categories: ['Forging'],
    check: 'roll',
    costs: [
      { id: 'spend', counterId: 'heat', amount: '1' },
      { id: 'gone', counterId: 'missing', amount: '2' },
    ],
    effects: [{ id: 'a' }, { id: 'b' }],
  }),
  action('quench', 'Quench', { categories: ['Fire', 'Forging'] }),
  action('polish', 'Polish'),
];

/** A reactive stand-in for the shell's lifted `$state` object: reads track, writes notify. */
function liftedState() {
  const cells = new SvelteMap(Object.entries(createActionsBrowserState()));
  return new Proxy(
    {},
    {
      get: (_target, key) => cells.get(key),
      set: (_target, key, value) => {
        cells.set(key, value);
        return true;
      },
    }
  );
}

const IT = 'FABRICATE.Admin.Manager.Iterative';
const itText = (name, data = {}) => rendered(`${IT}.${name}`, data);
const countOf = (shown, total) => itText('ActionsCount', { shown, total });
/** The `items` a chip's `#list` token carries, each a nested keyed token. */
const listItems = (chip) => localizedIn(chip).find(({ key }) => key === '#list').data.items;
const material = (component, quantity) => itText('MaterialChip', { component, quantity });
const say = (key) => game.i18n.localize(key);

let View;
let mounted;
let target;
let calls;

function mountView(props = {}) {
  calls = { opened: [], created: 0 };
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, {
    target,
    props: {
      actions: ACTIONS,
      counters: COUNTERS,
      blocking: new Map(),
      text: say,
      browserState: liftedState(),
      onOpen: (id) => {
        calls.opened.push(id);
      },
      onNew: () => {
        calls.created += 1;
      },
      ...props,
    },
  });
  flushSync();
  return target;
}

const settle = async () => {
  await tick();
  flushSync();
};
const rowIds = () =>
  [...target.querySelectorAll(':scope [data-iterative-action-list] > [data-iterative-action]')].map(
    (row) => row.dataset.iterativeAction
  );
const filter = (key) => target.querySelector(`[data-iterative-filter="${key}"]`);
async function press(key) {
  filter(key).click();
  await settle();
}

describe('the Actions browser', () => {
  let restoreI18n;
  before(async () => {
    View = await managerComponent(VIEW);
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await new Promise((resolve) => setImmediate(resolve));
  });

  after(() => {
    restoreI18n();
    disposeManagerSuite();
  });

  it('lists each action with its cost, check state and effect count, and opens one', async () => {
    mountView();
    assert.deepEqual(rowIds(), ['stoke', 'strike', 'quench', 'polish']);
    const strike = target.querySelector('[data-iterative-action="strike"]');
    assert.deepEqual(
      [...strike.querySelectorAll(':scope [data-iterative-action-costs] .manager-chip')].map(
        (chip) => chip.textContent.trim()
      ),
      [
        itText('CostChip', { counter: HEAT, amount: 1 }),
        itText('CostChip', { counter: 'missing', amount: 2 }),
      ]
    );
    assert.equal(
      strike.querySelector('[data-iterative-action-check]').dataset.iterativeActionCheck,
      'roll'
    );
    assert.equal(
      strike.querySelector('[data-iterative-action-effects]').textContent.trim(),
      itText('Effects', { count: 2 })
    );
    const stoke = target.querySelector('[data-iterative-action="stoke"]');
    assert.equal(
      stoke.querySelector('[data-iterative-action-check]').dataset.iterativeActionCheck,
      'none'
    );
    assert.equal(
      stoke.querySelector('[data-iterative-action-effects]').textContent.trim(),
      itText('EffectsOne')
    );
    assert.ok(
      target
        .querySelector('[data-iterative-action="polish"]')
        .textContent.includes(rendered('FABRICATE.Admin.Manager.NoDescription'))
    );
    assert.equal(
      target.querySelector('[data-iterative-actions-count]').textContent.trim(),
      countOf(ACTIONS.length, ACTIONS.length)
    );
    const chevron = strike.querySelector('[data-list-row-chevron]');
    assert.ok(
      chevron?.closest('.fabricate-list-row-open'),
      'the chevron is part of the open button, so a click on it opens the row'
    );
    assert.equal(chevron.getAttribute('aria-hidden'), 'true', 'a mark, not a control');
    chevron.click();
    assert.deepEqual(calls.opened, ['strike']);
  });

  it('puts the dashed New action under the list and starts a new action from it', async () => {
    mountView();
    const footer = target.querySelector('[data-iterative-footer-new-action]');
    assert.ok(Boolean(footer));
    const list = target.querySelector('[data-iterative-action-list]');
    assert.ok(
      Boolean(list.compareDocumentPosition(footer) & 4),
      'the footer follows the list inside the scroll section'
    );
    footer.click();
    assert.equal(calls.created, 1);
  });

  it('switches to cards through the toggle, and a card opens its action', async () => {
    mountView();
    target.querySelector('[data-iterative-view-option="grid"]').click();
    await settle();
    assert.equal(
      target.querySelector('[data-iterative-action-list]').dataset.iterativeArrangement,
      'grid'
    );
    assert.ok(target.querySelector('[data-iterative-action-list]').classList.contains('is-grid'));
    const card = target.querySelector('[data-iterative-action="quench"]');
    assert.ok(card.classList.contains('is-card'));
    assert.ok(card.querySelector('[data-list-row-chevron]') === null, 'a card draws no chevron');
    card.querySelector('.fabricate-list-row-open').click();
    assert.deepEqual(calls.opened, ['quench']);
  });

  it('says counters come first, and offers no button, when there are none', async () => {
    mountView({ actions: [], counters: [] });
    const empty = target.querySelector('[data-iterative-actions-empty="no-counters"]');
    assert.ok(Boolean(empty));
    assert.ok(empty.textContent.includes(itText('NewActionNoCounters')));
    assert.ok(!empty.querySelector('button'), 'nothing to press until a counter exists');
    assert.ok(
      !target.querySelector('[data-iterative-footer-new-action]'),
      'no footer over an empty library'
    );
  });

  it('says what an action does, and enables New action, when there are counters but no actions', async () => {
    mountView({ actions: [] });
    const empty = target.querySelector('[data-iterative-actions-empty="no-actions"]');
    assert.ok(Boolean(empty));
    assert.ok(empty.textContent.includes(itText('ActionsEmptyHint')));
    const button = target.querySelector('[data-iterative-empty-new-action]');
    assert.equal(button.disabled, false);
    button.click();
    assert.equal(calls.created, 1);
  });

  it('disables the footer New action while the library has actions but no counters', async () => {
    mountView({ counters: [] });
    assert.equal(target.querySelector('[data-iterative-footer-new-action]').disabled, true);
  });

  it('narrows by Rolls check, No check and Has issues, each a pressed toggle', async () => {
    mountView({ blocking: new Map([['quench', 2]]), issues: new Map([['quench', 2]]) });
    await press('rollsCheck');
    assert.equal(filter('rollsCheck').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(rowIds(), ['strike']);
    await press('rollsCheck');
    await press('noCheck');
    assert.deepEqual(rowIds(), ['stoke', 'quench', 'polish']);
    await press('hasIssues');
    assert.deepEqual(rowIds(), ['quench']);
    assert.equal(
      target.querySelector('[data-iterative-actions-count]').textContent.trim(),
      countOf(1, ACTIONS.length)
    );
  });

  it('combines the toggles with the category, and Clear filters resets them', async () => {
    mountView();
    await press('noCheck');
    chooseSelectOption(target, '[data-iterative-category]', 'Forging');
    await settle();
    assert.deepEqual(rowIds(), ['quench']);
    await press('rollsCheck');
    assert.equal(rowIds().length, 0, 'Rolls check and No check together match nothing');
    const clear = target.querySelector('[data-clear-filters="actions"]');
    assert.ok(Boolean(clear), 'the filtered-empty state offers Clear filters');
    clear.click();
    await settle();
    assert.deepEqual(rowIds(), ['stoke', 'strike', 'quench', 'polish']);
    assert.equal(filter('rollsCheck').getAttribute('aria-pressed'), 'false');
  });

  it('offers a No category choice and filters to the uncategorised', async () => {
    mountView();
    chooseSelectOption(target, '[data-iterative-category]', '__none');
    await settle();
    assert.deepEqual(rowIds(), ['polish']);
  });

  describe('folding categories by case', () => {
    const FOLDED = [
      action('stoke', 'Stoke', { categories: ['Fire'] }),
      action('ember', 'Ember', { categories: ['fire'] }),
      action('strike', 'Strike', { categories: ['Forging'] }),
      action('polish', 'Polish'),
      action('both', 'Both', { categories: ['Fire', 'fire'] }),
      action('blank', 'Blank', { categories: ['  '] }),
    ];
    const CATEGORY = '[data-iterative-category]';
    // The Select renders the empty "All categories" value under its own marker id.
    const ALL_OPTIONS = ['__unchanged__', 'Fire', 'Forging', '__none'];

    it('offers Fire and fire as one option that lists both, and No category lists blanks', async () => {
      mountView({ actions: FOLDED.slice(0, 4) });
      assert.deepEqual(selectOptionValues(target, CATEGORY), ALL_OPTIONS);
      unmount(mounted);
      target.remove();
      mountView({ actions: FOLDED });
      assert.deepEqual(selectOptionValues(target, CATEGORY), ALL_OPTIONS);
      const fire = target.querySelector('[data-popover-option="Fire"]');
      assert.match(fire.textContent, /3/, 'stoke, ember and both, with both counted once');
      const none = target.querySelector('[data-popover-option="__none"]');
      assert.match(
        none.textContent,
        /2/,
        'polish and blank, the blank category counted as uncategorised'
      );
      chooseSelectOption(target, CATEGORY, 'Fire');
      await settle();
      assert.deepEqual(rowIds(), ['stoke', 'ember', 'both']);
      chooseSelectOption(target, CATEGORY, '__none');
      await settle();
      assert.deepEqual(rowIds(), ['polish', 'blank']);
    });

    it('offers No category for a blank-only list and lists just the blank action', async () => {
      mountView({ actions: [FOLDED[5], FOLDED[2]] });
      assert.ok(
        selectOptionValues(target, CATEGORY).includes('__none'),
        'a blank category alone still offers No category'
      );
      chooseSelectOption(target, CATEGORY, '__none');
      await settle();
      assert.deepEqual(rowIds(), ['blank']);
    });

    it('resolves a stored category trimmed and case-folded to the option it names', async () => {
      const lifted = liftedState();
      lifted.category = ' FIRE ';
      mountView({ actions: FOLDED, browserState: lifted });
      assert.deepEqual(rowIds(), ['stoke', 'ember', 'both']);
      assert.equal(selectTriggerText(target, CATEGORY), 'Fire');
    });

    it('reads a stored category no action uses as All categories', async () => {
      const lifted = liftedState();
      lifted.category = 'Ghost';
      mountView({ actions: FOLDED, browserState: lifted });
      assert.equal(rowIds().length, FOLDED.length);
      assert.equal(selectTriggerText(target, CATEGORY), itText('CategoryAll'));
    });
  });

  it('lists an action with only warnings under Has issues, with no blocking chip or danger row', async () => {
    mountView({ blocking: new Map(), issues: new Map([['stoke', 1]]) });
    await press('hasIssues');
    assert.deepEqual(rowIds(), ['stoke']);
    const row = target.querySelector('[data-iterative-action="stoke"]');
    assert.ok(!row.querySelector('[data-iterative-blocking-chip]'), 'a warning is not blocking');
    assert.ok(!row.hasAttribute('data-iterative-action-blocking'));
  });

  it('searches the label and description, and counts what it shows', async () => {
    mountView();
    const search = target.querySelector(':scope .fabricate-search input');
    search.value = 'fire';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    assert.deepEqual(rowIds(), ['stoke'], 'the description "Feed the fire." matches');
    assert.equal(
      target.querySelector('[data-iterative-actions-count]').textContent.trim(),
      countOf(1, ACTIONS.length)
    );
    await press('noCheck');
    assert.deepEqual(rowIds(), ['stoke'], 'the search combines with a toggle');
  });

  it('draws the blocking chip with its count on an action Validation reports on', async () => {
    mountView({ blocking: new Map([['strike', 2]]) });
    const chip = target.querySelector(
      ':scope [data-iterative-action="strike"] [data-iterative-blocking-chip]'
    );
    assert.equal(chip.textContent.trim(), itText('StatusBlocking', { count: 2 }));
    assert.ok(
      !target.querySelector(':scope [data-iterative-action="stoke"] [data-iterative-blocking-chip]')
    );
    assert.equal(
      target
        .querySelector(':scope [data-iterative-action="strike"] .fabricate-list-row-open')
        .getAttribute('aria-label'),
      itText('OpenActionBlocking', {
        name: ACTIONS[1].label,
        blocking: itText('StatusBlocking', { count: 2 }),
      })
    );
  });

  it('pages the list, restores the first page on a filter, and changes the page size', async () => {
    const many = Array.from({ length: 13 }, (_unused, index) =>
      action(`a${index + 1}`, `Action ${index + 1}`)
    );
    mountView({ actions: many });
    assert.equal(rowIds().length, 10);
    target.querySelector('[data-pagination-next]').click();
    await settle();
    assert.deepEqual(rowIds(), ['a11', 'a12', 'a13']);
    await press('noCheck');
    assert.deepEqual(rowIds().slice(0, 2), ['a1', 'a2'], 'a filter restores the first page');
    await press('noCheck');
    target.querySelector('[data-pagination-size-option="25"]').click();
    await settle();
    assert.equal(rowIds().length, 13);
  });

  it('keeps its filters, page and arrangement across the editor round trip', async () => {
    const lifted = liftedState();
    mountView({ browserState: lifted });
    await press('rollsCheck');
    target.querySelector('[data-iterative-view-option="grid"]').click();
    await settle();
    unmount(mounted);
    target.remove();
    mountView({ browserState: lifted });
    assert.equal(filter('rollsCheck').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(rowIds(), ['strike']);
    assert.equal(
      target.querySelector('[data-iterative-action-list]').dataset.iterativeArrangement,
      'grid'
    );
  });

  it('resets the filters when the GM moves to another system', async () => {
    const lifted = liftedState();
    mountView({ browserState: lifted, selectedSystemId: 'a' });
    await press('rollsCheck');
    unmount(mounted);
    target.remove();
    mountView({ browserState: lifted, selectedSystemId: 'b' });
    assert.equal(filter('rollsCheck').getAttribute('aria-pressed'), 'false');
  });

  // A material chip per material after the cost chips, its options joined by "or".
  const option = (id, match, quantity = 1) => ({ id, quantity, match });
  const coal = (id, quantity) => option(id, { type: 'component', componentId: 'coal' }, quantity);
  const MATERIAL_ACTIONS = [
    action('stoke', 'Stoke the forge', {
      materials: [
        {
          id: 'fuel',
          options: [coal('coal', 1), option('char', { type: 'component', componentId: 'char' }, 2)],
        },
        { id: 'fee', options: [option('coin', { type: 'currency', unit: 'gp', amount: 5 })] },
      ],
    }),
    action('strike', 'Strike', {
      costs: [{ id: 'spend', counterId: 'heat', amount: '1' }],
      materials: [
        {
          id: 'rod',
          options: [coal('rod', 3), option('blank', { type: 'component', componentId: null })],
        },
      ],
    }),
    action('normalise', 'Normalise', {
      materials: [
        { id: 'bed', options: [option('gone', { type: 'component', componentId: 'gone' })] },
      ],
    }),
    action('polish', 'Polish'),
  ];
  const MATERIAL_PROPS = {
    actions: MATERIAL_ACTIONS,
    componentOptions: [
      { id: 'coal', name: 'Coal' },
      { id: 'char', name: 'Charcoal' },
    ],
    currencyUnits: [{ id: 'gp', label: 'Gold', abbreviation: 'gp' }],
  };
  const chipsOf = (id) =>
    [
      ...target.querySelectorAll(
        `[data-iterative-action="${id}"] [data-iterative-action-costs] :is(.manager-chip, .manager-iterative-action-none)`
      ),
    ].map((node) => node.textContent.trim());

  it('lists each material as one chip after the costs, and None only with neither', async () => {
    mountView(MATERIAL_PROPS);
    const [fuel, fee] = chipsOf('stoke');
    assert.deepEqual(listItems(fuel), [material('Coal', 1), material('Charcoal', 2)]);
    assert.deepEqual(listItems(fee), ['5 gp']);
    assert.deepEqual(
      [
        ...target.querySelectorAll(
          ':scope [data-iterative-action="stoke"] [data-iterative-action-materials]'
        ),
      ].map((chip) => chip.dataset.iterativeActionMaterials),
      ['fuel', 'fee']
    );
    const [heat, coal] = chipsOf('strike');
    assert.equal(heat, itText('CostChip', { counter: HEAT, amount: 1 }));
    assert.deepEqual(listItems(coal), [material('Coal', 3)], 'an unnamed option is left out');
    assert.equal(chipsOf('strike').length, 2);
    const [gone] = chipsOf('normalise');
    assert.deepEqual(listItems(gone), [material('gone', 1)], 'a missing component reads as its id');
    assert.deepEqual(chipsOf('polish'), [itText('CostsNone')]);
  });

  it('reads an option with no quantity as one, and joins three options with “or”', async () => {
    const options = [
      { id: 'a', match: { type: 'component', componentId: 'coal' } },
      option('b', { type: 'component', componentId: 'char' }, 2),
      option('c', { type: 'currency', unit: 'gp', amount: 5 }),
    ];
    mountView({
      ...MATERIAL_PROPS,
      actions: [action('mix', 'Mix', { materials: [{ id: 'm', options }] })],
    });
    const [chip, ...rest] = chipsOf('mix');
    assert.deepEqual(localizedIn(chip), [
      {
        key: '#list',
        data: {
          items: [material('Coal', 1), material('Charcoal', 2), '5 gp'],
          style: 'long',
          type: 'disjunction',
        },
      },
    ]);
    assert.equal(rest.length, 0, 'one chip for the one material');
  });

  it('marks a row blocking when a material names what the system lacks', async () => {
    const system = {
      resolutionMode: 'iterative',
      requirements: { currency: { enabled: true } },
      iterative: { version: 2, counters: COUNTERS, actions: MATERIAL_ACTIONS },
    };
    const { blocking } = actionIssueCounts(system, [], {
      components: MATERIAL_PROPS.componentOptions,
      currencyUnits: MATERIAL_PROPS.currencyUnits,
    });
    mountView({ ...MATERIAL_PROPS, blocking });
    const blockingOf = (id) =>
      target.querySelector(`[data-iterative-action="${id}"]`).dataset.iterativeActionBlocking;
    assert.equal(blockingOf('normalise'), '1', 'a component the catalogue lacks');
    assert.equal(blockingOf('strike'), '1', 'an option still to be named');
    assert.equal(blockingOf('stoke'), undefined, 'every option named and held by the catalogue');
  });

  it('renders a library newer than this build as a blocking Notice with no list', async () => {
    mountView({ unsupported: true, actions: [] });
    assert.ok(Boolean(target.querySelector('[data-iterative-unsupported-notice][role="alert"]')));
    assert.ok(!target.querySelector('[data-iterative-action-list]'));
  });
});
