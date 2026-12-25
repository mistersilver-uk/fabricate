/** `ChoiceGroup`'s `optionDetail`, its All-of option, and a result All-of member drawn without the box. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet } from 'svelte';

import { joinAllOfNames } from '../../src/ui/presenters/allOfJoin.js';
import { ingredientOffer } from '../../src/ui/presenters/ingredientOffer.js';
import { localizeOrWith } from '../../src/ui/svelte/util/localizeOrWith.js';
import { choiceGroupHarness } from '../helpers/choiceGroupHarness.js';
import { assertMatchesBaseline, normalizedMarkup } from '../helpers/markupBaseline.js';

const BASELINE = resolve(import.meta.dirname, '../fixtures/choiceGroupBaseline.json');

const harness = choiceGroupHarness('fabricate-choice-group-detail-');

const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const tags = { quantity: 1, match: { type: 'tags', tags: ['hardwood'], tagMatch: 'any' } };
const COMPONENTS = [
  { id: 'ore', name: 'Iron ore', img: '' },
  { id: 'coal', name: 'Coal', img: '' },
];

const FORMS = {
  bare: {
    group: { id: 'g1', options: [component('ore')] },
    offer: ingredientOffer({ componentOptions: COMPONENTS }),
  },
  box: {
    group: { id: 'g2', options: [component('ore'), tags, component('coal')] },
    offer: ingredientOffer({ componentOptions: COMPONENTS, itemTags: ['hardwood'] }),
  },
};

const detail = createRawSnippet((option, index) => ({
  render: () =>
    `<p data-detail="${index()}">${option().match.componentId ?? option().match.type}</p>`,
}));

describe('ChoiceGroup without optionDetail', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('draws the bare and box forms as it drew before optionDetail existed', async () => {
    const found = {};
    for (const [form, props] of Object.entries(FORMS)) {
      found[form] = normalizedMarkup(await harness.mount(props));
      harness.remount();
    }
    assertMatchesBaseline(BASELINE, found);
  });
});

describe('ChoiceGroup ingredient adder on the Any one of box', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  const adder = (root) => root.querySelector('[data-recipe-add="alternative"]');
  const onTint = (root) => adder(root).classList.contains('manager-recipe-kind-adder-on-tint');

  it('marks the adder on tint while the box is drawn', async () => {
    assert.equal(onTint(await harness.mount(FORMS.box)), true);
  });

  it('leaves the bare adder of an empty group, drawn on no box, unmarked', async () => {
    const root = await harness.mount({ ...FORMS.bare, group: { id: 'g0', options: [] } });
    assert.ok(!root.querySelector('.has-alternatives'), 'no box');
    assert.equal(onTint(root), false);
  });
});

describe('ChoiceGroup with optionDetail', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  for (const [form, props] of Object.entries(FORMS)) {
    it(`draws the detail inside each row of the ${form} form, handed the option and its index`, async () => {
      const root = await harness.mount({ ...props, optionDetail: detail });
      const rows = [...root.querySelectorAll('[data-recipe-option]')];
      const details = [...root.querySelectorAll('[data-detail]')];
      assert.equal(details.length, props.group.options.length);
      for (const [index, node] of details.entries()) {
        assert.equal(node.dataset.detail, String(index));
        assert.ok(node.parentElement === rows[index], 'the detail sits inside its own row');
        assert.ok(rows[index].lastElementChild === node, 'and is its last child');
      }
      assert.equal(details[0].textContent, 'ore');
    });
  }
});

describe('ChoiceGroup over an All-of option', () => {
  // The recipe editor's All-of box, which the group's ingredient side is handed rather than imports.
  let allOfBox;
  before(async () => {
    await harness.setup();
    ({ default: allOfBox } = await harness.loadRuneModule(
      'src/ui/svelte/components/ChoiceGroupAllOf.svelte'
    ));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  const bundle = { allOf: [component('ore'), component('coal')] };
  const group = { id: 'g3', options: [component('ore'), bundle, tags] };
  const offer = FORMS.box.offer;

  const OPTION_NODES =
    ':scope .manager-recipe-ingredient-requirement-options > [data-recipe-option]';
  const AND = '[data-recipe-option] .manager-recipe-or-trigger';
  const visibleJoin = (names) => joinAllOfNames(names, localizeOrWith(undefined));

  it('draws the All-of as a removable chip without the box it is handed', async () => {
    const changes = [];
    const root = await harness.mount({
      group,
      offer,
      onChange: (next) => {
        changes.push(next);
      },
    });
    assert.equal(root.querySelectorAll('[data-recipe-all-of]').length, 0);
    const options = root.querySelectorAll(OPTION_NODES);
    assert.equal(options.length, 3, 'one option node each, the chip among them');
    const chip = options[1].querySelector('[data-recipe-all-of-row]');
    assert.ok(chip, 'the chip sits in the All-of’s authored place');
    assert.equal(chip.textContent.trim(), visibleJoin(COMPONENTS.map(({ name }) => name)));
    chip.querySelector('button').click();
    assert.deepEqual(changes.at(-1), { ...group, options: [component('ore'), tags] });
  });

  it('hands back a group, never the parts’ list, when the sibling goes without the box', async () => {
    const changes = [];
    const pair = { id: 'g4', options: [component('ore'), bundle] };
    const root = await harness.mount({
      group: pair,
      offer,
      onChange: (next) => {
        changes.push(next);
      },
    });
    const [sibling] = root.querySelectorAll(OPTION_NODES);
    sibling.querySelector('[data-recipe-remove="alternative"]').click();
    const next = changes.at(-1);
    assert.ok(!Array.isArray(next), 'the group is kept');
    assert.deepEqual(next, { ...pair, options: [bundle] });
  });

  it('draws the All-of as one group of its parts’ rows beside the other options', async () => {
    const root = await harness.mount({
      group,
      offer,
      allOfBox,
    });
    const box = root.querySelector('[data-recipe-all-of]');

    assert.ok(box, 'the All-of has its own group');
    assert.equal(box.getAttribute('role'), 'group');
    const options = root.querySelectorAll(
      ':scope .manager-recipe-ingredient-requirement-options > [data-recipe-option]'
    );
    assert.equal(options.length, 3, 'one option each, the All-of among them');
    assert.ok(options[1] === box, 'in its authored place');
    const parts = [...box.querySelectorAll('[data-recipe-all-of-part]')];
    assert.equal(parts.length, bundle.allOf.length);
    for (const part of parts) {
      assert.ok(part.querySelector('.fabricate-picker-row'), 'each part is a picker row');
    }
  });

  it('draws a mapped group’s All-of member as the removable chip, never the box', async () => {
    const iron = { kind: 'component', id: 'ore', tags: [], tagMatch: 'any', quantity: 1 };
    const changes = [];
    const mappedGroup = { members: [{ allOf: [iron, iron] }, iron] };
    const root = await harness.mount({
      group: mappedGroup,
      offer,
      allOfBox,
      onChange: (next) => {
        changes.push(next);
      },
    });
    assert.equal(root.querySelectorAll('[data-recipe-all-of]').length, 0);
    const options = root.querySelectorAll(OPTION_NODES);
    assert.equal(options.length, 2);
    const chip = options[0].querySelector('[data-recipe-all-of-row]');
    assert.equal(chip.textContent.trim(), visibleJoin([COMPONENTS[0].name, COMPONENTS[0].name]));
    chip.querySelector('button').click();
    assert.deepEqual(changes.at(-1), { members: [iron] });
  });

  it('offers and on a recipe-form row alone, never on a mapped group’s', async () => {
    const iron = { kind: 'component', id: 'ore', tags: [], tagMatch: 'any', quantity: 1 };
    const coal = { ...iron, id: 'coal' };
    const recipeRoot = await harness.mount({
      group: { id: 'g5', options: [component('ore'), component('coal')] },
      offer,
      allowAllOf: true,
      allOfBox,
    });
    assert.equal(recipeRoot.querySelectorAll(AND).length, 2, 'the recipe form offers and');
    harness.remount();
    const root = await harness.mount({
      group: { members: [iron, coal] },
      offer,
      allowAllOf: true,
      allOfBox,
    });
    assert.equal(root.querySelectorAll(OPTION_NODES).length, 2);
    assert.equal(root.querySelectorAll(AND).length, 0);
  });

  it('keeps the All-of untouched when a sibling row is edited', async () => {
    const changes = [];
    const root = await harness.mount({
      group,
      offer,
      allOfBox,
      onChange: (next) => {
        changes.push(next);
      },
    });
    const input = root.querySelector(
      ':scope [data-recipe-option] input[data-recipe-option-quantity]'
    );
    input.value = '3';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));

    const [next] = changes.slice(-1);
    assert.ok(next, 'the edit was emitted');
    assert.equal(next.options.length, 3);
    assert.ok(next.options[1] === bundle, 'the All-of is the same object, not a rebuilt row');
  });

  it('removes only the All-of from its own remove button', async () => {
    const changes = [];
    const root = await harness.mount({
      group,
      offer,
      allOfBox,
      onChange: (next) => {
        changes.push(next);
      },
    });
    root.querySelector(':scope [data-recipe-all-of] [data-recipe-remove="all-of"]').click();

    assert.deepEqual(changes.at(-1).options, [group.options[0], group.options[2]]);
  });
});

describe('ChoiceGroup over a result All-of member without the box', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  const offer = {
    kinds: ['component'],
    readonlyKinds: [],
    catalogue: {
      component: COMPONENTS.map(({ id, name }) => ({ id, label: name, icon: 'fas fa-cube' })),
    },
  };
  const row = (id, componentId) => ({ id, componentId, quantity: 1 });
  const bundle = {
    id: 'kit',
    allOf: [row('k1', 'ore'), row('k2', 'coal')],
    selectionRange: { from: 1, to: 3 },
  };
  const group = {
    id: 'loot',
    chooser: 'rolled',
    selectionFormula: '1d6',
    alternatives: [bundle, { ...row('g', 'ore'), selectionRange: { from: 4, to: 6 } }],
  };
  const mount = (changes) =>
    harness.mount({
      side: 'result',
      group,
      offer,
      onChange: (next) => {
        changes.push(next);
      },
    });

  it('draws the All-of as one read-only member that keeps its range cell', async () => {
    const root = await mount([]);
    const member = root.querySelector('[data-recipe-all-of-row]')?.parentElement;
    assert.ok(member?.hasAttribute('data-recipe-result-member'), 'the All-of is a member row');
    assert.equal(member.querySelectorAll('input[data-recipe-range]').length, 2);
    assert.equal(member.querySelectorAll('input:not([data-recipe-range])').length, 0);
    assert.equal(root.querySelectorAll('[data-recipe-result-member]').length, 2);
  });

  it('writes a typed range onto the All-of alone', async () => {
    const changes = [];
    const root = await mount(changes);
    const member = root.querySelector('[data-recipe-all-of-row]').parentElement;
    const input = member.querySelector('input[data-recipe-range="to"]');
    input.value = '2';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const [kit, sibling] = changes.at(-1).alternatives;
    assert.deepEqual(kit.selectionRange, { from: 1, to: 2 });
    assert.ok(kit.allOf === bundle.allOf, 'its rows are untouched');
    assert.ok(sibling === group.alternatives[1]);
  });

  it('removing the sibling hands back the All-of rows, never an All-of', async () => {
    const changes = [];
    const root = await mount(changes);
    const members = root.querySelectorAll('[data-recipe-result-member]');
    members[1].querySelector('[data-recipe-remove="result-alternative"]').click();
    assert.deepEqual(changes.at(-1), bundle.allOf);
  });

  it('removes the All-of as a whole from its chip, leaving the sibling without its range', async () => {
    const changes = [];
    const root = await mount(changes);
    root.querySelector(':scope [data-recipe-all-of-row] button').click();
    const { selectionRange, ...sibling } = group.alternatives[1];
    assert.ok(selectionRange, 'the sibling carried a range before');
    assert.deepEqual(changes.at(-1), sibling);
  });

  it('draws a mapped group’s All-of member as the removable chip', async () => {
    const iron = { kind: 'component', id: 'ore', tags: [], tagMatch: 'any', quantity: 1 };
    const changes = [];
    const root = await harness.mount({
      side: 'result',
      group: { members: [{ allOf: [iron, iron] }, iron] },
      offer,
      onChange: (next) => {
        changes.push(next);
      },
    });
    const members = root.querySelectorAll('[data-recipe-result-member]');
    assert.equal(members.length, 2);
    const chip = members[0].querySelector('[data-recipe-all-of-row]');
    assert.ok(chip, 'the All-of member is the chip');
    assert.equal(root.querySelectorAll('[data-recipe-all-of-row]').length, 1);
    chip.querySelector('button').click();
    assert.ok(changes.length > 0, 'its remove hands back the group');
  });

  it('joins the chip’s name through the root’s localizer', async () => {
    const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
    const localize = (key) => (key === 'FABRICATE.Labels.AllOfJoin' ? '{left} & {right}' : key);
    const root = await harness.mount(
      { side: 'result', group, offer, onChange() {} },
      { context: new Map([[APP_LOCALIZER, localize]]) }
    );
    const chip = root.querySelector('[data-recipe-all-of-row]');
    assert.equal(chip.textContent.trim(), COMPONENTS.map(({ name }) => name).join(' & '));
  });

  it('names the chip by its rows and its range fields by their spoken join', async () => {
    const root = await mount([]);
    const names = COMPONENTS.map(({ name }) => name);
    // A mount with no `APP_LOCALIZER` joins through the localizer-less fallback.
    const [visible, spokenJoin] = ['visible', 'spoken'].map((form) =>
      joinAllOfNames(names, localizeOrWith(undefined), form)
    );
    const chip = root.querySelector('[data-recipe-all-of-row]');
    assert.equal(chip.textContent.trim(), visible);
    const fields = [
      ...chip.parentElement.querySelectorAll(':scope [data-recipe-range-cell] label'),
    ];
    assert.equal(fields.length, 2);
    for (const field of fields) {
      const spoken = field.querySelector('.visually-hidden').textContent;
      assert.ok(spoken.includes(spokenJoin), 'the field speaks the "and" join');
      assert.ok(!spoken.includes(visible), 'never the visible "+" join');
    }
  });
});
