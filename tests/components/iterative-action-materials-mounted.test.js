/**
 * Action Materials in the Crafting Action editor's Costs card (issue 3070): each material a
 * `ChoiceGroup` offering component and currency only, the Material adder, the minted option ids,
 * removal and focus, and each fault mark against the blocking Notice; and the two `ChoiceGroup`
 * props, absent on every shipped caller.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { createActionEditorHarness, settle } from '../helpers/iterativeActionEditorHarness.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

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
const action = (id, label, materials = null) => ({
  id,
  label,
  categories: [],
  usesSession: true,
  availability: { combine: 'all', rules: [] },
  costs: [],
  check: 'none',
  effects: [],
  ...(materials && { materials }),
});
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

const editor = createActionEditorHarness({ library: LIBRARY, routed: null, recipes: [] });
const { $, $$, press } = editor;
const MATERIAL = (id) => `[data-iterative-section="costs"] [data-iterative-material="${id}"]`;
const draftMaterials = () =>
  JSON.parse(JSON.stringify(editor.ctx.route.actionDraft.materials ?? null));
const menuItems = () =>
  [...document.querySelectorAll('.manager-recipe-or-menu [data-recipe-add]')].map(
    (item) => item.dataset.recipeAdd
  );
/** Lets the pending focus, which runs as a task, land. */
const focusSettles = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await settle();
};

after(disposeManagerSuite);

describe('Action Materials in the action editor (issue 3070)', () => {
  before(() => editor.load());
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
    assert.match(caption.textContent, /Materials\s+Used up from the character’s inventory\./);
    const fuel = $(MATERIAL('fuel'));
    assert.ok(Boolean(fuel.querySelector('[data-recipe-any-one-of]')));
    assert.match(fuel.textContent, /the character uses whichever one they carry/);
    assert.equal(fuel.querySelectorAll('[data-recipe-option]').length, 2);
    await editor.close();

    await editor.open('normalise', currencyOn());
    const bed = $(MATERIAL('bed'));
    assert.ok(!bed.querySelector('[data-recipe-any-one-of]'), 'one option is a bare row');
    assert.equal(
      bed.querySelector('.manager-recipe-or-trigger').title,
      'Add an alternative (any one of)'
    );
    await editor.close();

    await editor.open('hammer', currencyOn());
    assert.equal($('[data-iterative-materials-empty]').textContent.trim(), 'No materials.');
    assert.equal($$('[data-iterative-material]').length, 0);
  });

  it('adds a material from the adder, offering component and currency, and focuses its name', async () => {
    const { route } = await editor.open('hammer', currencyOn());
    await press('[data-recipe-add="material"]');
    assert.deepEqual(menuItems(), ['material-component', 'material-currency']);
    document.querySelector('[data-recipe-add="material-currency"]').click();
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
    document.querySelector('[data-recipe-add="alternative-component"]').click();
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
    assert.equal($('[data-iterative-materials-empty]').textContent.trim(), 'No materials.');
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
      [['iterativeInvalidEntry', 'Material 1: choose a component.', false]],
      1,
    ],
    [
      'an unnamed currency',
      setBed(coin('blank', '')),
      currencyOn(),
      [['iterativeInvalidEntry', 'Material 1: choose a currency.', false]],
      1,
    ],
    [
      'a component the catalogue lacks',
      setBed(component('gone', 'gone')),
      currencyOn(),
      [['iterativeUnknownMaterial', 'Material 1: “gone” isn’t in the component catalogue.', false]],
      1,
    ],
    [
      'a unit the ladder lacks',
      setBed(coin('zz', 'zz')),
      currencyOn(),
      [
        [
          'iterativeUnknownMaterial',
          'Material 1: “zz” isn’t one of this system’s currencies.',
          false,
        ],
      ],
      1,
    ],
    [
      'currency off where every option is currency',
      setBed(coin('fee')),
      currencyOn(false),
      [
        [
          'iterativeMaterialCurrencyOff',
          'Material 1: currency is turned off for this system.',
          false,
        ],
      ],
      1,
    ],
    [
      'currency off beside a component, a warning',
      setBed(component('charcoal', 'charcoal'), coin('fee')),
      currencyOn(false),
      [
        [
          'iterativeMaterialCurrencyOff',
          'Material 1: currency is turned off for this system.',
          true,
        ],
      ],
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
      'Material 2: “ash” isn’t in the component catalogue.'
    );
    assert.ok(!$(`${MATERIAL('fuel')} [data-issue-code]`));
  });
});

describe('ChoiceGroup’s kindsAllowed and orHint (issue 3070)', () => {
  let ChoiceGroup;
  let host;
  let mounted;

  before(async () => {
    ChoiceGroup = await managerComponent('src/ui/svelte/components/ChoiceGroup.svelte');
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
  function draw(props) {
    host?.remove();
    if (mounted) unmount(mounted);
    host = document.createElement('div');
    host.className = 'fabricate-manager';
    document.body.appendChild(host);
    mounted = mount(ChoiceGroup, { target: host, props: { ...BASE, ...props } });
    flushSync();
    return host.innerHTML;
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
    assert.equal(shipped, 'Accept another kind of ingredient in place of this one.');
    draw({ group: group([component('a', 'coal')]), orHint: 'Add an alternative (any one of)' });
    assert.equal(
      host.querySelector('.manager-recipe-or-trigger').title,
      'Add an alternative (any one of)'
    );
  });
});
