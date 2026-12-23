/**
 * Action Materials in the Crafting Action editor's Costs card: each material a
 * `ChoiceGroup` offering component and currency only, the Material adder, the minted option ids,
 * removal and focus, and each fault mark against the blocking Notice; and the two `ChoiceGroup`
 * props, absent on every shipped caller.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { ingredientOffer } from '../../src/ui/presenters/ingredientOffer.js';
import { createActionEditorHarness, settle } from '../helpers/iterativeActionEditorHarness.js';
import { craftingAction } from '../helpers/iterativeAttemptFixtures.js';
import { installKeyedI18n, localizedIn, mentions, rendered } from '../helpers/localizedCopy.js';

import {
  disposeManagerSuite,
  managerComponent,
  managerLocalizer,
} from './manager-mounted-shared.js';

const component = (id, componentId, quantity = 1) => ({
  id,
  quantity,
  match: { type: 'component', componentId },
});
const coin = (id, unit = 'gp', amount = 5) => ({
  id,
  quantity: 1,
  match: { type: 'currency', unit, amount },
});
const action = (id, label, materials = null) =>
  craftingAction(id, label, materials ? { materials } : {});
const LIBRARY = Object.freeze({
  version: 2,
  counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
  actions: [
    action('stoke', 'Stoke the forge', [
      { id: 'fuel', options: [component('coal', 'coal'), component('charcoal', 'charcoal', 2)] },
    ]),
    action('normalise', 'Normalise', [{ id: 'bed', options: [component('charcoal', 'charcoal')] }]),
    action('hammer', 'Hammer'),
  ],
});
const CATALOGUE = [
  { id: 'coal', name: 'Coal' },
  { id: 'charcoal', name: 'Charcoal' },
];
const WORLD_CURRENCY = { units: [{ id: 'gp', label: 'Gold', abbreviation: 'gp' }] };
const currencyOn = (enabled = true) => ({
  system: { managedItemOptions: CATALOGUE, requirements: { currency: { enabled } } },
  worldCurrency: WORLD_CURRENCY,
});

const keyedText = (key) => game.i18n.localize(key);
const editor = createActionEditorHarness(
  { library: LIBRARY, routed: null, recipes: [] },
  { text: keyedText }
);
const copyOf = (key, data = null) => rendered(`FABRICATE.Admin.Manager.Iterative.${key}`, data);
const recipeCopy = (key) => rendered(`FABRICATE.Admin.Manager.Recipe.${key}`);
const flat = (element) => element.textContent.replaceAll(/\s+/g, ' ').trim();
let restoreI18n;
const useKeyedCopy = () => {
  restoreI18n ??= installKeyedI18n({ fillSlots: true });
};
const { $, $$, press } = editor;
const MATERIAL = (id) => `[data-iterative-section="costs"] [data-iterative-material="${id}"]`;
const draftMaterials = () =>
  JSON.parse(JSON.stringify(editor.ctx.route.actionDraft.materials ?? null));
const menuItems = () =>
  [...document.querySelectorAll('.manager-recipe-or-menu [data-menu-item]')].map(
    (item) => item.dataset.menuItem
  );
/** Lets the pending focus, which runs as a task, land. */
const focusSettles = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await settle();
};

after(() => {
  restoreI18n?.();
  return disposeManagerSuite();
});

describe('Action Materials in the action editor', () => {
  before(async () => {
    await editor.load();
    useKeyedCopy();
  });
  afterEach(() => editor.close());

  it('draws Materials after the counter costs, one choice group per material, and its empty state', async () => {
    await editor.open('stoke', currencyOn());
    const card = $('[data-iterative-section="costs"]');
    const adder = card.querySelector('[data-iterative-add-cost]');
    const caption = card.querySelector('[data-iterative-materials-caption]');
    assert.ok(
      Boolean(adder.compareDocumentPosition(caption) & 4),
      'Materials follow the cost adder'
    );
    assert.equal(flat(caption), `${copyOf('Materials')} ${copyOf('MaterialsLead')}`);
    const fuel = $(MATERIAL('fuel'));
    assert.ok(Boolean(fuel.querySelector('[data-recipe-any-one-of]')));
    assert.ok(mentions(fuel.textContent, 'FABRICATE.Admin.Manager.Iterative.MaterialAnyOneOfHint'));
    assert.equal(fuel.querySelectorAll('[data-recipe-option]').length, 2);
    await editor.close();

    await editor.open('normalise', currencyOn());
    const bed = $(MATERIAL('bed'));
    assert.ok(!bed.querySelector('[data-recipe-any-one-of]'), 'one option is a bare row');
    assert.equal(bed.querySelector('.manager-recipe-or-trigger').title, copyOf('MaterialOrHint'));
    await editor.close();

    await editor.open('hammer', currencyOn());
    assert.equal(
      $('[data-iterative-materials-empty]').textContent.trim(),
      copyOf('MaterialsEmpty')
    );
    assert.equal($$('[data-iterative-material]').length, 0);
  });

  it('adds a material from the adder, offering component and currency, and focuses its name', async () => {
    const { route } = await editor.open('hammer', currencyOn());
    await press('[data-recipe-add="material"]');
    assert.deepEqual(menuItems(), ['material-component', 'material-currency']);
    document.querySelector('[data-menu-item="material-currency"]').click();
    await focusSettles();
    assert.deepEqual(draftMaterials(), [
      {
        id: 'material',
        options: [{ id: 'option1', quantity: 1, match: { type: 'currency', unit: '', amount: 1 } }],
      },
    ]);
    assert.ok(
      document.activeElement === $(`${MATERIAL('material')} [data-recipe-option-search]`),
      'the new row names itself next'
    );
    assert.equal(route.isActionDirty, true);
  });

  it('adds only a component while currency is off, with no menu to open', async () => {
    await editor.open('stoke', currencyOn(false));
    await press('[data-recipe-add="material"]');
    assert.deepEqual(menuItems(), []);
    assert.deepEqual(draftMaterials().at(-1), {
      id: 'material',
      options: [{ id: 'option1', quantity: 1, match: { type: 'component', componentId: null } }],
    });
  });

  it('mints an option id for the alternative “or…” adds', async () => {
    await editor.open('normalise', currencyOn());
    await press(`${MATERIAL('bed')} .manager-recipe-or-trigger`);
    assert.deepEqual(menuItems(), ['alternative-component', 'alternative-currency']);
    document.querySelector('[data-menu-item="alternative-component"]').click();
    await settle();
    assert.deepEqual(
      draftMaterials()[0].options.map((option) => option.id),
      ['charcoal', 'option1']
    );
    assert.ok(Boolean($(`${MATERIAL('bed')} [data-recipe-any-one-of]`)), 'two options are a group');
  });

  it('removes a material with its last option and hands focus to the adder', async () => {
    const { route } = await editor.open('normalise', currencyOn());
    await press(`${MATERIAL('bed')} [data-recipe-remove]`);
    await settle();
    assert.ok(!('materials' in route.actionDraft), 'no material is left, so the key goes');
    assert.equal(
      $('[data-iterative-materials-empty]').textContent.trim(),
      copyOf('MaterialsEmpty')
    );
    assert.ok(document.activeElement === $('[data-recipe-add="material"]'), 'focus on the adder');
    assert.equal(route.isActionDirty, true);
  });

  it('removes one option of a group and keeps the material', async () => {
    await editor.open('stoke', currencyOn());
    await press(`${MATERIAL('fuel')} [data-recipe-option]:first-child [data-recipe-remove]`);
    assert.deepEqual(draftMaterials(), [
      { id: 'fuel', options: [component('charcoal', 'charcoal', 2)] },
    ]);
  });

  /** Each mark under material 1 and the Notice's count, after `change` edits the draft. */
  async function marksAfter(change, options = currencyOn()) {
    const { route } = await editor.open('normalise', options);
    route.editAction(change);
    await settle();
    const lines = $$(`${MATERIAL('bed')} [data-issue-code]`).map((line) => [
      line.dataset.issueCode,
      line.textContent.trim(),
      line.classList.contains('is-warning'),
    ]);
    const notice = $('[data-iterative-blocking-notice]');
    return { lines, notice: notice ? Number(notice.dataset.issueCount) : 0 };
  }
  const setBed =
    (...options) =>
    (draft) => {
      draft.materials = [{ id: 'bed', options }];
    };

  const FAULTS = [
    [
      'an unnamed component',
      setBed(component('charcoal', 'charcoal'), component('blank', null)),
      currencyOn(),
      [['iterativeInvalidEntry', copyOf('FaultMaterialChooseComponent', { n: 1 }), false]],
      1,
    ],
    [
      'an unnamed currency',
      setBed(coin('blank', '')),
      currencyOn(),
      [['iterativeInvalidEntry', copyOf('FaultMaterialChooseCurrency', { n: 1 }), false]],
      1,
    ],
    [
      'a component the catalogue lacks',
      setBed(component('gone', 'gone')),
      currencyOn(),
      [
        [
          'iterativeUnknownMaterial',
          copyOf('FaultMaterialUnknownComponent', { n: 1, name: 'gone' }),
          false,
        ],
      ],
      1,
    ],
    [
      'a unit the ladder lacks',
      setBed(coin('zz', 'zz')),
      currencyOn(),
      [
        [
          'iterativeUnknownMaterial',
          copyOf('FaultMaterialUnknownCurrency', { n: 1, name: 'zz' }),
          false,
        ],
      ],
      1,
    ],
    [
      'currency off where every option is currency',
      setBed(coin('fee')),
      currencyOn(false),
      [['iterativeMaterialCurrencyOff', copyOf('FaultMaterialCurrencyOff', { n: 1 }), false]],
      1,
    ],
    [
      'currency off beside a component, a warning',
      setBed(component('charcoal', 'charcoal'), coin('fee')),
      currencyOn(false),
      [['iterativeMaterialCurrencyOff', copyOf('FaultMaterialCurrencyOff', { n: 1 }), true]],
      0,
    ],
  ];

  for (const [name, change, options, lines, notice] of FAULTS) {
    it(`marks ${name} under its material, and the Notice counts it as readiness does`, async () => {
      const result = await marksAfter(change, options);
      assert.deepEqual(result, { lines, notice });
      assert.equal(editor.ctx.route.actionBlockingIssues.length, notice);
    });
  }

  it('numbers each mark by its material’s place', async () => {
    const { route } = await editor.open('stoke', currencyOn());
    route.editAction((draft) => {
      draft.materials.push({ id: 'ash', options: [component('ash', 'ash')] });
    });
    await settle();
    assert.equal(
      $(`${MATERIAL('ash')} [data-issue-code]`).textContent.trim(),
      copyOf('FaultMaterialUnknownComponent', { n: 2, name: 'ash' })
    );
    assert.ok(!$(`${MATERIAL('fuel')} [data-issue-code]`));
  });

  it('names each option’s component from the catalogue the route reads', async () => {
    const { route } = await editor.open('stoke', currencyOn());
    assert.deepEqual(
      $$(`${MATERIAL('fuel')} .manager-recipe-option-chosen-name`).map((name) => name.textContent),
      ['Coal', 'Charcoal']
    );
    assert.deepEqual(route.componentOptions, CATALOGUE);
    assert.deepEqual(route.currencyUnits, WORLD_CURRENCY.units);
    assert.equal(route.currencyEnabled, true);
    assert.equal(editor.route(currencyOn(false)).route.currencyEnabled, false);
  });

  it('offers no currency alternative while currency is off', async () => {
    await editor.open('normalise', currencyOn(false));
    await press(`${MATERIAL('bed')} .manager-recipe-or-trigger`);
    assert.deepEqual(menuItems(), ['alternative-component']);
    document.querySelector('[data-menu-item="alternative-component"]').click();
    await settle();
    assert.deepEqual(
      draftMaterials()[0].options.map((option) => [option.id, option.match.type]),
      [
        ['charcoal', 'component'],
        ['option1', 'component'],
      ]
    );
  });

  it('adds each further material under an id of its own', async () => {
    await editor.open('stoke', currencyOn(false));
    await press('[data-recipe-add="material"]');
    await press('[data-recipe-add="material"]');
    assert.deepEqual(
      draftMaterials().map((material) => material.id),
      ['fuel', 'material', 'material2']
    );
  });

  it('edits and drops the material it is asked to, leaving the others as they were', async () => {
    const { route } = await editor.open('stoke', currencyOn());
    route.editAction((draft) => {
      draft.materials.push({ id: 'ash', options: [component('ash', 'coal')] });
    });
    await settle();
    const fuel = draftMaterials()[0];
    await press(`${MATERIAL('ash')} .manager-recipe-or-trigger`);
    document.querySelector('[data-menu-item="alternative-component"]').click();
    await settle();
    assert.deepEqual(
      draftMaterials().map((material) => material.options.map((option) => option.id)),
      [
        ['coal', 'charcoal'],
        ['ash', 'option1'],
      ]
    );
    assert.deepEqual(draftMaterials()[0], fuel, 'the first material is as it was');
    await press(`${MATERIAL('ash')} [data-recipe-option]:first-child [data-recipe-remove]`);
    await press(`${MATERIAL('ash')} [data-recipe-remove]`);
    assert.deepEqual(draftMaterials(), [fuel], 'the second material went, not the first');
  });

  it('marks a materials list that is not a list under the card, and counts it', async () => {
    const { route } = await editor.open('hammer', currencyOn());
    route.editAction((draft) => {
      draft.materials = 'coal';
    });
    await settle();
    const lines = $$(
      '[data-iterative-section="costs"] .manager-iterative-materials > [data-issue-code]'
    );
    assert.deepEqual(
      lines.map((line) => [line.dataset.issueCode, line.textContent.trim()]),
      [['iterativeInvalidEntry', copyOf('FaultInvalidEntry')]]
    );
    assert.equal(Number($('[data-iterative-blocking-notice]').dataset.issueCount), 1);
  });

  it('counts blocking actions against the catalogue, and judges nothing it does not carry', () => {
    const lacking = editor.route({
      system: { managedItemOptions: [{ id: 'coal', name: 'Coal' }] },
      worldCurrency: WORLD_CURRENCY,
    }).route;
    assert.deepEqual(
      [...lacking.actionBlocking],
      [
        ['stoke', 1],
        ['normalise', 1],
      ]
    );
    assert.deepEqual([...editor.route(currencyOn()).route.actionBlocking], []);
    const uncatalogued = editor.route({}).route;
    assert.deepEqual([...uncatalogued.actionBlocking], [], 'no catalogue carried, none lacking');
    assert.deepEqual(uncatalogued.componentOptions, []);
  });

  it('draws an option the catalogue lacks as missing, its id read-only beside the tag', async () => {
    const MISSING = [
      [component('gone', 'gone'), 'gone', 'MissingComponent', 'MissingComponentHint'],
      [coin('zz', 'zz'), 'zz', 'UnknownCurrency', 'UnknownCurrencyHint'],
    ];
    for (const [option, id, tag, hint] of MISSING) {
      const { route } = await editor.open('normalise', currencyOn());
      route.editAction(setBed(option));
      await settle();
      const row = $(`${MATERIAL('bed')} [data-recipe-option]`);
      const face = row.querySelector(`[data-recipe-option-missing="${id}"]`);
      assert.ok(Boolean(face), `${id} draws the missing face`);
      assert.ok(!row.querySelector('[data-recipe-option-search]'), 'never the empty search');
      assert.ok(!face.hasAttribute('data-recipe-option-knowledge'), 'not the knowledge face');
      assert.equal(face.querySelector('.is-readonly').textContent, id);
      const marker = face.querySelector('.manager-recipe-req-tag.is-disabled');
      assert.equal(marker.textContent, recipeCopy(tag));
      assert.equal(marker.title, recipeCopy(hint));
      assert.ok(!row.querySelector('.manager-recipe-option-lead.is-empty'), 'its plate resolves');
      const kind = row.querySelector('[data-recipe-option-kind]');
      const hintId = kind.getAttribute('aria-describedby');
      assert.equal(document.querySelector(`[id="${hintId}"]`).textContent.trim(), recipeCopy(hint));
      assert.ok(Boolean(row.querySelector('[data-recipe-remove]')), 'and it can be removed');
      await editor.close();
    }
  });

  it('names each material’s group and describes it by its fault line', async () => {
    const { route } = await editor.open('stoke', currencyOn());
    assert.equal(
      $('[data-iterative-section="costs"] [role="list"]').getAttribute('aria-label'),
      copyOf('Materials')
    );
    route.editAction((draft) => {
      draft.materials.push({ id: 'ash', options: [component('ash', 'ash')] });
    });
    await settle();
    const fuel = $(`${MATERIAL('fuel')} [role="group"]`);
    assert.equal(fuel.getAttribute('aria-label'), copyOf('MaterialGroup', { n: 1 }));
    assert.ok(
      !fuel.hasAttribute('aria-describedby'),
      'a material with no mark is described by none'
    );
    const ash = $(`${MATERIAL('ash')} [role="group"]`);
    assert.equal(ash.getAttribute('aria-label'), copyOf('MaterialGroup', { n: 2 }));
    assert.equal(
      document.querySelector(`[id="${ash.getAttribute('aria-describedby')}"]`).textContent.trim(),
      copyOf('FaultMaterialUnknownComponent', { n: 2, name: 'ash' })
    );
  });

  it('offers no adder at the material limit, and marks a material past it', async () => {
    const many = (count) =>
      Array.from({ length: count }, (_, index) => ({
        id: `m${index + 1}`,
        options: [component('charcoal', 'charcoal')],
      }));
    const { route } = await editor.open('hammer', currencyOn());
    route.editAction((draft) => {
      draft.materials = many(32);
    });
    await settle();
    assert.ok(!$('[data-recipe-add="material"]'), 'the 32nd material is the last one added');
    assert.equal($$('[data-iterative-material] [data-issue-code]').length, 0);
    route.editAction((draft) => {
      draft.materials = many(33);
    });
    await settle();
    assert.deepEqual(
      $$('[data-iterative-material] [data-issue-code]').map((line) => [
        line.closest('[data-iterative-material]').dataset.iterativeMaterial,
        line.dataset.issueCode,
      ]),
      [['m33', 'iterativeInvalidEntry']]
    );
    assert.equal(Number($('[data-iterative-blocking-notice]').dataset.issueCount), 1);
    assert.equal(route.actionBlockingIssues.length, 1);
  });
});

describe('the Actions browser the route draws', () => {
  let Route;
  let host;
  let mounted;

  before(async () => {
    await editor.load();
    useKeyedCopy();
    Route = await managerComponent(
      'src/ui/svelte/apps/manager/iterative/IterativeLibraryRoute.svelte'
    );
  });
  afterEach(() => {
    if (mounted) unmount(mounted);
    mounted = null;
    host?.remove();
  });

  function draw(options) {
    const { route } = editor.route(options);
    host = document.createElement('div');
    host.className = 'fabricate-manager';
    document.body.appendChild(host);
    mounted = mount(Route, {
      target: host,
      props: { route, currentView: 'iterative-actions', text: keyedText },
      context: managerLocalizer(),
    });
    flushSync();
  }
  const row = (id) => host.querySelector(`[data-iterative-action="${id}"]`);

  it('names each material’s component, and marks the action the catalogue lacks one for', () => {
    draw(currencyOn());
    const chip = (name, quantity) => copyOf('MaterialChip', { component: name, quantity });
    assert.deepEqual(
      localizedIn(
        row('stoke').querySelector('[data-iterative-action-materials="fuel"]').textContent
      ).map(({ key, data }) => [key, data.items]),
      [['#list', [chip(CATALOGUE[0].name, 1), chip(CATALOGUE[1].name, 2)]]]
    );
    assert.equal(row('stoke').dataset.iterativeActionBlocking, undefined);
  });

  it('names a currency option by the world ladder’s abbreviation', () => {
    draw({
      ...currencyOn(),
      library: {
        ...LIBRARY,
        actions: [action('fee', 'Pay the fee', [{ id: 'toll', options: [coin('coin', 'gp', 5)] }])],
      },
      worldCurrency: { units: [{ id: 'gp', label: 'Gold', abbreviation: 'Au' }] },
    });
    assert.deepEqual(
      localizedIn(
        row('fee').querySelector('[data-iterative-action-materials="toll"]').textContent
      ).map(({ key, data }) => [key, data.items]),
      [['#list', ['5 Au']]]
    );
  });

  it('marks an action whose material names a component the catalogue lacks', () => {
    draw({
      system: { managedItemOptions: [{ id: 'coal', name: 'Coal' }] },
      worldCurrency: WORLD_CURRENCY,
    });
    assert.equal(row('normalise').dataset.iterativeActionBlocking, '1');
    assert.equal(row('hammer').dataset.iterativeActionBlocking, undefined);
  });
});

describe('ingredientOffer’s kindsAllowed and ChoiceGroup’s orHint', () => {
  let ChoiceGroup;
  let host;
  let mounted;

  before(async () => {
    ChoiceGroup = await managerComponent('src/ui/svelte/components/ChoiceGroup.svelte');
    useKeyedCopy();
  });
  afterEach(() => {
    if (mounted) unmount(mounted);
    mounted = null;
    host?.remove();
    for (const menu of document.querySelectorAll('.manager-recipe-or-menu')) menu.remove();
  });

  const group = (options) => ({ id: 'g', options });
  const BASE = {
    componentOptions: [{ id: 'coal', name: 'Coal' }],
    itemTags: ['fuel'],
    essenceOptions: [{ id: 'fire', name: 'Fire', icon: 'fas fa-fire' }],
    currencyUnits: WORLD_CURRENCY.units,
  };
  function draw({ kindsAllowed, currencyEnabled, ...props }) {
    host?.remove();
    if (mounted) unmount(mounted);
    host = document.createElement('div');
    host.className = 'fabricate-manager';
    document.body.appendChild(host);
    mounted = mount(ChoiceGroup, {
      target: host,
      props: { offer: ingredientOffer({ ...BASE, kindsAllowed, currencyEnabled }), ...props },
      context: managerLocalizer(),
    });
    flushSync();
    // The box's pill id is unique to each mount, so a second mount is compared without it.
    return host.innerHTML.replaceAll(/c\d+-any-one-of/g, 'cN-any-one-of');
  }
  async function offered(props) {
    draw({ group: group([component('a', 'coal')]), ...props });
    host.querySelector('.manager-recipe-or-trigger').click();
    await tick();
    flushSync();
    return menuItems();
  }

  it('draws a shipped caller byte-identically with kindsAllowed and orHint absent or empty', () => {
    for (const shape of [[component('a', 'coal')], [component('a', 'coal'), coin('b')]]) {
      const shipped = draw({ group: group(shape) });
      assert.equal(draw({ group: group(shape), kindsAllowed: null }), shipped);
      assert.equal(draw({ group: group(shape), orHint: '' }), shipped);
    }
  });

  it('offers only the allowed kinds, and drops currency while it is off', async () => {
    assert.deepEqual(await offered({}), [
      'alternative-component',
      'alternative-tag',
      'alternative-essence',
      'alternative-currency',
    ]);
    assert.deepEqual(await offered({ kindsAllowed: ['component', 'currency'] }), [
      'alternative-component',
      'alternative-currency',
    ]);
    assert.deepEqual(
      await offered({ kindsAllowed: ['component', 'currency'], currencyEnabled: false }),
      ['alternative-component']
    );
  });

  it('titles the bare row’s “or…” with orHint, else the shipped hint', () => {
    draw({ group: group([component('a', 'coal')]) });
    const shipped = host.querySelector('.manager-recipe-or-trigger').title;
    assert.equal(shipped, recipeCopy('OrTriggerHint'));
    const orHint = copyOf('MaterialOrHint');
    draw({ group: group([component('a', 'coal')]), orHint });
    assert.equal(host.querySelector('.manager-recipe-or-trigger').title, orHint);
  });
});
