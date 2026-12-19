/**
 * Where focus lands, and what is said, as an All-of Alternative shrinks or leaves: the header
 * remove, a part removed from three, a dissolved All-of named by its survivor, a refused write
 * that moves nothing, and silence when focus does not land. The invalid edge reads the same
 * empty-part rule readiness does. Copy is by key.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { ingredientOffer } from '../../src/ui/presenters/ingredientOffer.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { choiceGroupHarness } from '../helpers/choiceGroupHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = choiceGroupHarness('fabricate-choice-group-all-of-focus-');
const ALL_OF = 'FABRICATE.Admin.Manager.Recipe.AllOf';
const AND = '.manager-recipe-or-trigger';
const OPTIONS = ':scope .manager-recipe-ingredient-requirement-options > [data-recipe-option]';
const PARTS = '[data-recipe-all-of-part]';

const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const tags = (...names) => ({ quantity: 1, match: { type: 'tags', tags: names, tagMatch: 'any' } });
const currency = (amount) => ({ quantity: 1, match: { type: 'currency', unit: 'sp', amount } });
const kit = (...ids) => ({ allOf: ids.map(component) });
const CATALOGUES = {
  componentOptions: [
    { id: 'oak', name: 'Oak haft', img: '' },
    { id: 'hide', name: 'Leather strip', img: '' },
    { id: 'bone', name: 'Bone grip', img: '' },
  ],
  itemTags: ['hardwood', 'seasoned'],
  essenceOptions: [],
  currencyUnits: [{ id: 'sp', name: 'Silver', abbreviation: 'sp' }],
};

let restoreI18n;
// The recipe editor's All-of box, which the group's ingredient side is handed rather than imports.
let allOfBox;
before(async () => {
  await harness.setup();
  ({ default: allOfBox } = await harness.loadRuneModule(
    'src/ui/svelte/components/ChoiceGroupAllOf.svelte'
  ));
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms));
const settleFocus = () => wait(ANNOUNCE_AFTER_FOCUS_MS + 30);

/** Mounts `group`; each group handed back becomes the next `group` unless `refuse` is set. */
async function open(group, { refuse = false } = {}) {
  const changes = [];
  const said = [];
  const target = await harness.mount({
    group,
    offer: ingredientOffer(CATALOGUES),
    allowAllOf: true,
    allOfBox,
    announce: (message) => {
      said.push(message);
    },
    onChange: (next) => {
      changes.push(next);
      if (!refuse && !Array.isArray(next)) harness.setProps({ group: next });
    },
    onRemove: () => {},
  });
  const options = () => [...target.querySelectorAll(OPTIONS)];
  const active = () => target.ownerDocument.activeElement;
  return { target, changes, said, options, active };
}

async function press(node) {
  assert.ok(node, 'the control is drawn');
  node.click();
  await wait();
}

/** Presses the remove of part `part` of the All-of at option `at`, and waits out the announcer. */
async function removePart(options, at, part) {
  await press(options()[at].querySelectorAll(PARTS)[part].querySelector('[data-recipe-remove]'));
  await settleFocus();
}

describe('ChoiceGroup: the All-of header remove moves focus', () => {
  it('onto the option now in its place', async () => {
    const { options, active, said } = await open({
      id: 'g1',
      options: [component('bone'), kit('oak', 'hide'), component('oak')],
    });
    await press(options()[1].querySelector('[data-recipe-remove="all-of"]'));
    await settleFocus();
    assert.equal(options().length, 2);
    assert.ok(options()[1].contains(active()), 'focus is in the option now second');
    assert.deepEqual(said, []);
  });

  it('onto the option before it when it was last', async () => {
    const { options, active } = await open({
      id: 'g1',
      options: [component('bone'), component('oak'), kit('oak', 'hide')],
    });
    await press(options()[2].querySelector('[data-recipe-remove="all-of"]'));
    await settleFocus();
    assert.ok(options()[1].contains(active()), 'focus is in the option before');
  });

  it('onto the requirement card when the box is left a bare row', async () => {
    const { target, options, active } = await open({
      id: 'g1',
      options: [component('bone'), kit('oak', 'hide')],
    });
    await press(options()[1].querySelector('[data-recipe-remove="all-of"]'));
    await settleFocus();
    assert.equal(options().length, 1);
    assert.equal(active(), target.querySelector('[data-recipe-group]'), 'the card itself');
  });
});

describe('ChoiceGroup: a part removed from three moves focus and says nothing', () => {
  it('lands in the part now at its place', async () => {
    const { options, active, said, changes } = await open({
      id: 'g1',
      options: [kit('oak', 'hide', 'bone'), component('bone')],
    });
    await removePart(options, 0, 1);
    assert.equal(changes.at(-1).options[0].allOf.length, 2);
    const parts = options()[0].querySelectorAll(PARTS);
    assert.ok(parts[1].contains(active()), 'focus is in the part now second');
    assert.deepEqual(said, []);
  });

  it('lands in the part before when the last went', async () => {
    const { options, active } = await open({
      id: 'g1',
      options: [kit('oak', 'hide', 'bone'), component('bone')],
    });
    await removePart(options, 0, 2);
    assert.ok(options()[0].querySelectorAll(PARTS)[1].contains(active()));
  });
});

describe('ChoiceGroup: a dissolved All-of is named by its survivor', () => {
  it('names a tag survivor by its tags, joined', async () => {
    const { options, said } = await open({
      id: 'g1',
      options: [{ allOf: [tags('hardwood', 'seasoned'), component('oak')] }, component('bone')],
    });
    await removePart(options, 0, 1);
    assert.deepEqual(said, [rendered(`${ALL_OF}.Dissolved`, { n: 1, name: 'hardwood, seasoned' })]);
  });

  it('a lone All-of says the requirement became the survivor, by name or not', async () => {
    const lone = await open({ id: 'g1', options: [kit('oak', 'hide')] });
    await removePart(lone.options, 0, 1);
    assert.deepEqual(lone.said, [rendered(`${ALL_OF}.DissolvedLone`, { name: 'Oak haft' })]);
    harness.remount();
    const named = await open({ id: 'g1', name: 'Haft', options: [kit('oak', 'hide')] });
    await removePart(named.options, 0, 1);
    assert.deepEqual(named.said, [
      rendered(`${ALL_OF}.DissolvedNamed`, { requirement: 'Haft', name: 'Oak haft' }),
    ]);
  });

  it('says nothing when focus does not land on the survivor', async () => {
    const { options, said, changes } = await open({
      id: 'g1',
      options: [kit('oak', 'hide'), component('bone')],
    });
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = () => {};
    try {
      await removePart(options, 0, 1);
    } finally {
      HTMLElement.prototype.focus = focus;
    }
    assert.equal(changes.length, 1, 'the dissolve was written');
    assert.deepEqual(said, []);
  });
});

describe('ChoiceGroup: a refused write moves nothing', () => {
  it('leaves focus on and, and a later unrelated edit does not move it', async () => {
    const { options, active, changes } = await open(
      { id: 'g1', options: [component('oak'), component('bone')] },
      { refuse: true }
    );
    const trigger = options()[0].querySelector(AND);
    await press(trigger);
    const items = [
      ...globalThis.document.querySelectorAll('.manager-recipe-or-menu [role="menuitem"]'),
    ];
    await press(items.find((item) => item.dataset.menuItem === 'alternative-component'));
    await settleFocus();
    assert.equal(changes.length, 1, 'the convert was asked for');
    assert.ok(!options()[0].matches('[data-recipe-all-of]'), 'and the caller refused it');
    const before = active();
    assert.equal(before, options()[0].querySelector(AND), 'focus is back on and');

    harness.setProps({ group: { id: 'g1', options: [component('oak'), component('hide')] } });
    await settleFocus();
    assert.equal(active(), before, 'an unrelated edit does not move it');
  });

  it('a refused header remove does not move focus on a later edit of another count', async () => {
    const { options, active, changes } = await open(
      { id: 'g1', options: [component('bone'), kit('oak', 'hide'), component('oak')] },
      { refuse: true }
    );
    await press(options()[1].querySelector('[data-recipe-remove="all-of"]'));
    await settleFocus();
    assert.equal(changes.length, 1, 'the remove was asked for');
    assert.equal(options().length, 3, 'and the caller refused it');
    const before = options()[0].querySelector(AND);
    before.focus();

    harness.setProps({
      group: {
        id: 'g1',
        options: [component('bone'), kit('oak', 'hide'), component('oak'), component('hide')],
      },
    });
    await settleFocus();
    assert.equal(options().length, 4);
    assert.equal(active() === before, true, 'an edit of another count does not move it');
  });
});

describe('ChoiceGroup: the invalid edge reads readiness’s empty-part rule', () => {
  for (const [label, allOf] of [
    ['one part', [component('oak')]],
    ['a currency part of no amount', [component('oak'), currency(0)]],
  ]) {
    it(`edges an All-of of ${label}`, async () => {
      const { options } = await open({ id: 'g1', options: [{ allOf }, component('bone')] });
      const box = options().find((option) => option.matches('[data-recipe-all-of]'));
      assert.ok(box, 'the All-of is drawn');
      assert.ok(box.classList.contains('is-invalid'));
    });
  }

  it('leaves a complete currency part unedged', async () => {
    const { options } = await open({
      id: 'g1',
      options: [{ allOf: [component('oak'), currency(3)] }, component('bone')],
    });
    assert.ok(!options()[0].classList.contains('is-invalid'));
  });
});
