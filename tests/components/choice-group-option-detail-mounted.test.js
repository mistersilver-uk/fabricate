/** `ChoiceGroup`'s `optionDetail`: drawn last inside each ingredient-side row's card, and absent, no change. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet } from 'svelte';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { assertMatchesBaseline, normalizedMarkup } from '../helpers/markupBaseline.js';
import {
  CHOICE_GROUP_COMPILED_MODULES,
  CHOICE_GROUP_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const GROUP = 'src/ui/svelte/components/ChoiceGroup.svelte';
const BASELINE = resolve(import.meta.dirname, '../fixtures/choiceGroupBaseline.json');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-choice-group-detail-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...CHOICE_GROUP_RAW_MODULES,
    'src/ui/model/essenceValidation.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/typeaheadPanel.js',
    'src/ui/svelte/util/actionMenuLayout.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/util/pickerOptionModel.js',
  ],
  runeModules: ['src/ui/svelte/util/typeaheadCombobox.svelte.js'],
  compiledModules: [
    ...CHOICE_GROUP_COMPILED_MODULES,
    'src/ui/svelte/components/ActionMenu.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/PickerRowKindMenu.svelte',
    'src/ui/svelte/components/PickerRowNameField.svelte',
    'src/ui/svelte/components/PickerRowRewardBody.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/components/Select.svelte',
    'src/ui/svelte/components/PickerRow.svelte',
    GROUP,
  ],
  componentPath: GROUP,
});

const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const tags = { quantity: 1, match: { type: 'tags', tags: ['hardwood'], tagMatch: 'any' } };
const COMPONENTS = [
  { id: 'ore', name: 'Iron ore', img: '' },
  { id: 'coal', name: 'Coal', img: '' },
];

const FORMS = {
  bare: { group: { id: 'g1', options: [component('ore')] }, componentOptions: COMPONENTS },
  box: {
    group: { id: 'g2', options: [component('ore'), tags, component('coal')] },
    componentOptions: COMPONENTS,
    itemTags: ['hardwood'],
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

describe('ChoiceGroup over an All-of option (interim guard)', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  const bundle = { allOf: [component('ore'), component('coal')] };
  const group = { id: 'g3', options: [component('ore'), bundle, tags] };

  it('draws the All-of as one read-only row beside the editable rows', async () => {
    const root = await harness.mount({
      group,
      componentOptions: COMPONENTS,
      itemTags: ['hardwood'],
    });
    const row = root.querySelector('[data-recipe-all-of-row]');

    assert.ok(row, 'the All-of has its own row');
    assert.equal(
      root.querySelectorAll('[data-recipe-option]').length,
      2,
      'only the others are pickers'
    );
    assert.ok(!row.querySelector('input'), 'and it offers no field to edit');
    assert.equal(row.querySelectorAll('button').length, 1, 'its one control is the remove');
  });

  it('keeps the All-of untouched when a sibling row is edited', async () => {
    const changes = [];
    const root = await harness.mount({
      group,
      componentOptions: COMPONENTS,
      itemTags: ['hardwood'],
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
      componentOptions: COMPONENTS,
      itemTags: ['hardwood'],
      onChange: (next) => {
        changes.push(next);
      },
    });
    root.querySelector(':scope [data-recipe-all-of-row] button').click();

    assert.deepEqual(changes.at(-1).options, [group.options[0], group.options[2]]);
  });
});
