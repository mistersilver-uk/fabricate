/**
 * Authoring an All-of Alternative in an ingredient choice group: `and` on a member, the group's
 * adder, removing a part down to one, Ungroup, the header remove, and a group left holding only an
 * All-of. Each case reads the emitted group, the DOM and where focus lands; copy is by key.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { ingredientOffer } from '../../src/ui/presenters/ingredientOffer.js';
import { emptyIngredientOption } from '../../src/ui/svelte/components/pickerRowKinds.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { choiceGroupHarness } from '../helpers/choiceGroupHarness.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { selectOptionValues } from '../helpers/select-control.js';

const harness = choiceGroupHarness('fabricate-choice-group-all-of-');
const ALL_OF = 'FABRICATE.Admin.Manager.Recipe.AllOf';
const AND = '.manager-recipe-or-trigger';
const OPTIONS = ':scope .manager-recipe-ingredient-requirement-options > [data-recipe-option]';
const SEARCH = '[data-recipe-option-search]';

const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const essence = { quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 1 } };
const COMPONENTS = [
  { id: 'oak', name: 'Oak haft', img: '' },
  { id: 'hide', name: 'Leather strip', img: '' },
  { id: 'bone', name: 'Bone grip', img: '' },
];
const CATALOGUES = {
  componentOptions: COMPONENTS,
  itemTags: ['hardwood'],
  essenceOptions: [{ id: 'fire', name: 'Fire', icon: '' }],
  currencyUnits: [{ id: 'sp', name: 'Silver', abbreviation: 'sp' }],
};
const kit = (...ids) => ({ allOf: ids.map(component) });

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
const menuItems = () => [
  ...globalThis.document.querySelectorAll('.manager-recipe-or-menu [role="menuitem"]'),
];

/** Mounts `group` as the editor does: each group handed back becomes the next `group`. */
async function open(group, extra = {}) {
  const changes = [];
  const said = [];
  const removed = [];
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
      if (!Array.isArray(next)) harness.setProps({ group: next });
    },
    onRemove: () => {
      removed.push(true);
    },
    ...extra,
  });
  const options = () => [...target.querySelectorAll(OPTIONS)];
  return { target, changes, said, removed, options };
}

async function closeMenu(target) {
  const doc = target.ownerDocument;
  doc.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await wait();
}

async function press(node) {
  assert.ok(node, 'the control is drawn');
  node.click();
  await wait();
}

describe('ChoiceGroup: and converts a member into an All-of', () => {
  it('wraps the member and an empty row of the chosen kind, in place, with focus in its search', async () => {
    const group = { id: 'g1', options: [component('oak'), component('bone')] };
    const { target, changes, options } = await open(group);
    await press(options()[0].querySelector(AND));
    await press(menuItems().find((item) => item.dataset.menuItem === 'alternative-component'));
    await settleFocus();

    assert.deepEqual(changes.at(-1), {
      id: 'g1',
      options: [
        {
          allOf: [component('oak'), emptyIngredientOption('component')],
        },
        component('bone'),
      ],
    });
    const box = options()[0];
    assert.ok(
      box.matches('[data-recipe-all-of][role="group"]'),
      'the All-of takes the member’s place'
    );
    const parts = box.querySelectorAll('[data-recipe-all-of-part]');
    assert.equal(parts.length, 2);
    assert.ok(
      target.ownerDocument.activeElement === parts[1].querySelector(SEARCH),
      'focus is in the new row’s search'
    );
  });

  it('draws and on members only: or… on a bare row, and neither inside an All-of', async () => {
    const bare = await open({ id: 'g1', options: [component('oak')] });
    assert.equal(
      bare.target.querySelector(AND).textContent.trim(),
      localized('FABRICATE.Admin.Manager.Recipe.OrTrigger')
    );
    harness.remount();
    const { options } = await open({
      id: 'g2',
      options: [kit('oak', 'hide'), component('bone'), essence],
    });
    const [box, member, essenceRow] = options();
    assert.ok(!box.querySelector(AND), 'no row inside the All-of draws a convert control');
    assert.equal(member.querySelector(AND).textContent.trim(), localized(`${ALL_OF}.Trigger`));
    assert.ok(!essenceRow.querySelector(AND), 'an essence member draws no and');
  });

  it('offers no essence and no tool in the and menu, the adder or a part’s kind select', async () => {
    const { target, options } = await open({
      id: 'g1',
      options: [kit('oak', 'hide'), component('bone')],
    });
    const partKinds = ['component', 'tags', 'currency'];
    await press(options()[1].querySelector(AND));
    assert.deepEqual(
      menuItems().map((item) => item.dataset.menuItem.split('-').at(-1)),
      ['component', 'tag', 'currency']
    );
    await closeMenu(target);
    await press(options()[0].querySelector('[data-recipe-add="all-of-part"]'));
    assert.deepEqual(
      menuItems().map((item) => item.dataset.menuItem),
      ['all-of-component', 'all-of-tag', 'all-of-currency']
    );
    await closeMenu(target);
    assert.deepEqual(
      selectOptionValues(target, '[data-recipe-all-of-part="0"] [data-recipe-option-kind]'),
      partKinds
    );
  });
});

describe('ChoiceGroup: an All-of grows, shrinks and leaves', () => {
  it('appends a part from its Requirement adder, with focus in the new search', async () => {
    const { target, changes, options } = await open({
      id: 'g1',
      options: [kit('oak', 'hide'), component('bone')],
    });
    await press(options()[0].querySelector('[data-recipe-add="all-of-part"]'));
    await press(menuItems().find((item) => item.dataset.menuItem === 'all-of-tag'));
    await settleFocus();

    assert.equal(changes.at(-1).options[0].allOf.length, 3);
    assert.equal(changes.at(-1).options[0].allOf[2].match.type, 'tags');
    const parts = options()[0].querySelectorAll('[data-recipe-all-of-part]');
    assert.equal(parts.length, 3);
    assert.ok(
      target.ownerDocument.activeElement === parts[2].querySelector('[data-recipe-add-tag]')
    );
  });

  it('removing a part from a two-part All-of leaves the survivor a member with and', async () => {
    const { target, changes, said, options } = await open({
      id: 'g1',
      options: [kit('oak', 'hide'), component('bone')],
    });
    await press(
      options()[0]
        .querySelectorAll('[data-recipe-all-of-part]')[1]
        .querySelector('[data-recipe-remove]')
    );
    await settleFocus();

    assert.deepEqual(changes.at(-1), { id: 'g1', options: [component('oak'), component('bone')] });
    const survivor = options()[0];
    assert.ok(!survivor.matches('[data-recipe-all-of]'), 'a plain row again');
    assert.ok(survivor.querySelector(AND), 'with and back in its slot');
    assert.ok(survivor.contains(target.ownerDocument.activeElement), 'focus is on the survivor');
    assert.deepEqual(said, [rendered(`${ALL_OF}.Dissolved`, { n: 1, name: 'Oak haft' })]);
  });

  it('Ungroup splits a three-part All-of into three options, in order', async () => {
    const { target, changes, said, options } = await open({
      id: 'g1',
      options: [component('bone'), kit('oak', 'hide', 'bone')],
    });
    await press(options()[1].querySelector('[data-recipe-all-of-ungroup]'));
    await settleFocus();

    assert.deepEqual(changes.at(-1), {
      id: 'g1',
      options: [component('bone'), component('oak'), component('hide'), component('bone')],
    });
    assert.equal(options().length, 4);
    assert.ok(
      options()[1].contains(target.ownerDocument.activeElement),
      'focus is on the first split row'
    );
    assert.deepEqual(said, [rendered(`${ALL_OF}.Ungrouped`, { n: 2, count: 3 })]);
  });

  it('the header remove takes the whole option', async () => {
    const { changes, options } = await open({
      id: 'g1',
      options: [component('bone'), kit('oak', 'hide'), component('oak')],
    });
    await press(options()[1].querySelector('[data-recipe-remove="all-of"]'));
    assert.deepEqual(changes.at(-1), { id: 'g1', options: [component('bone'), component('oak')] });
  });

  it('a group left holding only an All-of hands back its parts as a list', async () => {
    const { changes, options } = await open({
      id: 'g1',
      options: [kit('oak', 'hide'), component('bone')],
    });
    await press(options()[1].querySelector('[data-recipe-remove="alternative"]'));
    assert.deepEqual(changes.at(-1), [component('oak'), component('hide')]);
  });

  it('a lone All-of draws in the bare position, and Ungroup hands back its parts as a list', async () => {
    const { target, changes, removed, options } = await open({
      id: 'g1',
      options: [kit('oak', 'hide')],
    });
    assert.ok(options()[0].matches('[data-recipe-all-of]'));
    assert.ok(!target.querySelector('[data-recipe-any-one-of]'), 'no Any one of box');
    await press(options()[0].querySelector('[data-recipe-all-of-ungroup]'));
    assert.deepEqual(changes.at(-1), [component('oak'), component('hide')]);
    await press(options()[0].querySelector('[data-recipe-remove="all-of"]'));
    assert.deepEqual(removed, [true], 'its remove drops the requirement');
  });
});

describe('ChoiceGroup: an All-of’s names and its mode gate', () => {
  it('names the group, its remove, Ungroup and the adder by the option’s place', async () => {
    const { options } = await open({ id: 'g1', options: [component('bone'), kit('oak', 'hide')] });
    const box = options()[1];
    assert.equal(
      box.getAttribute('aria-label'),
      rendered(`${ALL_OF}.GroupLabel`, { n: 2, count: 2 })
    );
    assert.equal(box.dataset.validationTarget, 'ingredient-group-g1-option-2');
    const remove = box.querySelector('[data-recipe-remove="all-of"]');
    assert.equal(remove.tagName, 'BUTTON');
    assert.equal(remove.getAttribute('aria-label'), rendered(`${ALL_OF}.RemoveOption`, { n: 2 }));
    assert.equal(
      box.querySelector('[data-recipe-all-of-ungroup]').getAttribute('aria-label'),
      rendered(`${ALL_OF}.UngroupNamed`, { n: 2 })
    );
    assert.equal(
      box.querySelector('[data-recipe-add="all-of-part"]').getAttribute('aria-label'),
      rendered(`${ALL_OF}.AdderNamed`, { n: 2 })
    );
  });

  it('edges an All-of holding an empty part in the danger tint, its search described by the caption', async () => {
    const empty = emptyIngredientOption('component');
    const { options } = await open({
      id: 'g1',
      options: [{ allOf: [component('oak'), empty] }, component('bone')],
    });
    const [box] = options();
    assert.ok(box.classList.contains('is-invalid'));
    const caption = box.querySelector('[data-recipe-all-of-invalid]');
    assert.equal(caption.textContent.trim(), rendered(`${ALL_OF}.InvalidEmpty`));
    assert.ok(caption.id, 'the caption carries an id');
    assert.equal(box.getAttribute('aria-describedby'), caption.id, 'the box is described by it');
    const [filled, blank] = box.querySelectorAll('[data-recipe-all-of-part]');
    assert.equal(blank.querySelector(SEARCH).getAttribute('aria-invalid'), 'true');
    assert.equal(
      blank.querySelector(SEARCH).getAttribute('aria-describedby'),
      caption.id,
      'the caption says why'
    );
    assert.ok(filled.querySelector(SEARCH) === null, 'a chosen part draws no search field');
    assert.ok(
      !filled.querySelector(`[aria-describedby~="${caption.id}"]`),
      'a chosen part is not described by the caption'
    );
    harness.remount();
    const complete = await open({ id: 'g1', options: [kit('oak', 'hide'), component('bone')] });
    const whole = complete.options()[0];
    assert.ok(!whole.classList.contains('is-invalid'));
    assert.ok(whole.querySelector('[data-recipe-all-of-invalid]') === null, 'no caption');
    assert.equal(whole.getAttribute('aria-describedby'), null, 'and no description');
  });

  it('says an All-of of one part needs two or more requirements', async () => {
    const { options } = await open({
      id: 'g1',
      options: [{ allOf: [component('oak')] }, component('bone')],
    });
    const [box] = options();
    const caption = box.querySelector('[data-recipe-all-of-invalid]');
    assert.equal(caption.textContent.trim(), rendered(`${ALL_OF}.InvalidFew`));
    assert.equal(box.getAttribute('aria-describedby'), caption.id);
  });

  it('without allowAllOf no member offers and, and an All-of held stays removable and ungroupable', async () => {
    const { changes, options } = await open(
      { id: 'g1', options: [kit('oak', 'hide'), component('bone')] },
      { allowAllOf: false }
    );
    const [box, member] = options();
    assert.ok(!member.querySelector(AND), 'no and');
    assert.ok(!box.querySelector('[data-recipe-add="all-of-part"]'), 'no adder grows it');
    await press(box.querySelector('[data-recipe-all-of-ungroup]'));
    assert.equal(changes.at(-1).options.length, 3);
    await press(options()[0].querySelector('[data-recipe-remove]'));
    assert.equal(changes.at(-1).options.length, 2);
  });
});
