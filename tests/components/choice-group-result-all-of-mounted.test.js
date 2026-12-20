/**
 * Authoring an All-of Alternative in a result choice group: `and` on a player-chooses member, its
 * menu and the convert's focus and announcement, the box's rows, adder and names, a row removed
 * down to one, Ungroup, and a rolled group, whose members carry no `and` and whose All-of carries
 * one range cell in its header. Copy is by key.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { evaluateRecipeReadiness } from '../../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';
import { recipeResultKinds } from '../../src/ui/svelte/components/resultRows.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { choiceGroupHarness } from '../helpers/choiceGroupHarness.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { type } from '../helpers/pickerRowFixtures.js';

const harness = choiceGroupHarness('fabricate-choice-group-result-all-of-');
const ALL_OF = 'FABRICATE.Admin.Manager.Recipe.AllOf';
const AND = '.manager-recipe-or-trigger';
const MEMBERS = ':scope .manager-recipe-result-group-members > [data-recipe-option]';
const PARTS = '[data-recipe-all-of-part]';
const RANGE_CELL = '[data-recipe-range-cell]';
const SEARCH = '[data-recipe-option-search]';

const COMPONENTS = [
  { id: 'ore', name: 'Iron ore', img: '' },
  { id: 'coal', name: 'Coal', img: '' },
  { id: 'gem', name: 'Garnet', img: '' },
];
const OFFER = recipeResultKinds({
  componentOptions: COMPONENTS,
  currencyEnabled: true,
  currencyUnits: [{ id: 'gp', name: 'Gold', abbreviation: 'gp' }],
});
const row = (id, componentId, extra = {}) => ({ id, componentId, quantity: 1, ...extra });
const ranged = (from, to) => ({ selectionRange: { from, to } });

let restoreI18n;
// The recipe editor's All-of box, which the group's result side is handed rather than imports.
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

/** Mounts `group` on the result side as the editor does: each group handed back is the next. */
async function open(group, extra = {}) {
  const changes = [];
  const said = [];
  let minted = 0;
  const target = await harness.mount({
    side: 'result',
    reward: true,
    group,
    offer: OFFER,
    mintId: () => `new-${++minted}`,
    allowAllOf: true,
    allOfBox,
    announce: (message) => {
      said.push(message);
    },
    onChange: (next) => {
      changes.push(next);
      if (!Array.isArray(next) && Array.isArray(next?.alternatives)) {
        harness.setProps({ group: next });
      }
    },
    onRemove: () => {},
    ...extra,
  });
  const members = () => [
    ...target.querySelector('[data-recipe-result-group]').querySelectorAll(MEMBERS),
  ];
  const active = () => target.ownerDocument.activeElement;
  return { target, changes, said, members, active };
}

async function press(node) {
  assert.ok(node, 'the control is drawn');
  node.click();
  await wait();
}

const pair = () => ({ id: 'loot', alternatives: [row('a', 'ore'), row('b', 'coal')] });
const kit = (extra = {}) => ({ id: 'kit', allOf: [row('k1', 'ore'), row('k2', 'gem')], ...extra });

describe('ChoiceGroup result side: and on a player-chooses member', () => {
  it('names its word first, titles and heads its menu in a result’s words, from the row’s subject', async () => {
    const { members } = await open(pair());
    const and = members()[0].querySelector(AND);
    assert.equal(and.textContent.trim(), localized(`${ALL_OF}.Trigger`));
    const name = COMPONENTS[0].name;
    assert.equal(
      and.getAttribute('aria-label'),
      rendered('FABRICATE.Admin.Manager.Recipe.OrTriggerName', {
        word: localized(`${ALL_OF}.Trigger`),
        heading: rendered(`${ALL_OF}.ResultHeading`, { name }),
      }),
      'its visible word first, then its heading'
    );
    assert.equal(and.getAttribute('title'), rendered(`${ALL_OF}.ResultAddNamed`, { name }));
    await press(and);
    const heading = globalThis.document.querySelector(
      '.manager-recipe-or-menu .manager-action-menu-heading'
    );
    assert.equal(
      heading.textContent.trim(),
      rendered(`${ALL_OF}.ResultHeading`, { name: COMPONENTS[0].name })
    );
  });

  it('converts the member in place, focuses the new row’s search and says so', async () => {
    const { changes, members, active, said } = await open(pair());
    await press(members()[0].querySelector(AND));
    await press(menuItems().find((item) => item.dataset.menuItem === 'alternative-currency'));
    await settleFocus();

    const [allOf, sibling] = changes.at(-1).alternatives;
    assert.equal(allOf.id, 'new-1');
    assert.deepEqual(allOf.allOf[0], row('a', 'ore'));
    assert.equal(allOf.allOf[1].id, 'new-2');
    assert.equal(allOf.allOf[1].kind, 'currency');
    assert.deepEqual(sibling, row('b', 'coal'));
    const box = members()[0];
    assert.ok(box.matches('[data-recipe-all-of][role="group"]'), 'the box takes its place');
    assert.ok(active() === box.querySelectorAll(PARTS)[1].querySelector(SEARCH));
    assert.deepEqual(said, [rendered(`${ALL_OF}.ResultNow`, { n: 1, count: 2 })]);
  });

  it('writes a pick into the new row, clearing the caption, and an amount into its own row', async () => {
    const { changes, members } = await open(pair());
    await press(members()[0].querySelector(AND));
    await press(menuItems().find((item) => item.dataset.menuItem === 'alternative-component'));
    await settleFocus();
    assert.ok(members()[0].classList.contains('is-invalid'), 'the new row names nothing yet');
    await type(members()[0].querySelectorAll(PARTS)[1].querySelector(SEARCH), 'gar');
    await press(globalThis.document.querySelector('[data-recipe-option-suggestion="gem"]'));
    const picked = changes.at(-1).alternatives[0].allOf;
    assert.equal(picked[1].componentId, 'gem', 'the pick is written into part 1');
    assert.equal(picked[1].id, 'new-2', 'which keeps its id');
    assert.deepEqual(picked[0], row('a', 'ore'), 'and part 0 is untouched');
    const box = members()[0];
    assert.ok(!box.classList.contains('is-invalid'), 'the box is complete');
    assert.ok(box.querySelector('[data-recipe-all-of-invalid]') === null, 'with no caption');
    await press(box.querySelectorAll(PARTS)[1].querySelector('[data-stepper-increment]'));
    const stepped = changes.at(-1).alternatives[0].allOf;
    assert.equal(stepped[1].quantity, 2, 'the amount is written into part 1');
    assert.deepEqual(stepped[0], row('a', 'ore'), 'and part 0 is still untouched');
  });

  it('returns focus to and on Escape, changing nothing', async () => {
    const { target, changes, members, active } = await open(pair());
    const and = members()[0].querySelector(AND);
    await press(and);
    const doc = target.ownerDocument;
    doc.dispatchEvent(
      new doc.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    await wait(20);
    assert.ok(active() === and, 'focus is back on and');
    assert.equal(changes.length, 0);
  });

  it('is not offered without allowAllOf, on a mapped group, or on a set’s bare row', async () => {
    const off = await open(pair(), { allowAllOf: false });
    assert.equal(off.target.querySelectorAll(`[data-recipe-result-member] ${AND}`).length, 0);
    harness.remount();
    const iron = { kind: 'component', id: 'ore', tags: [], tagMatch: 'any', quantity: 1 };
    const mapped = await harness.mount({
      side: 'result',
      group: { members: [iron, { ...iron, id: 'coal' }] },
      offer: OFFER,
      allowAllOf: true,
      allOfBox,
    });
    assert.equal(mapped.querySelectorAll('[data-recipe-result-member]').length, 2);
    assert.equal(mapped.querySelectorAll(AND).length, 0);
    harness.remount();
    const bare = await harness.mount({
      side: 'result',
      reward: true,
      group: row('a', 'ore'),
      offer: OFFER,
      allowAllOf: true,
      allOfBox,
    });
    assert.equal(
      bare.querySelector(AND).textContent.trim(),
      localized('FABRICATE.Admin.Manager.Recipe.OrTrigger')
    );
  });
});

describe('ChoiceGroup result side: the All-of box', () => {
  it('is a named group of rows offering no convert control, under its hint and adder', async () => {
    const { members } = await open({ id: 'loot', alternatives: [row('a', 'coal'), kit()] });
    const box = members()[1];
    assert.equal(
      box.getAttribute('aria-label'),
      rendered(`${ALL_OF}.ResultGroupLabel`, { n: 2, count: 2 })
    );
    assert.equal(
      box.querySelector('.choice-group-all-of-hint').textContent,
      localized(`${ALL_OF}.ResultHint`)
    );
    assert.equal(box.querySelectorAll(PARTS).length, 2);
    assert.equal(box.querySelectorAll(AND).length, 0, 'no or… and no and inside');
    const adder = box.querySelector('[data-recipe-add="all-of-part"]');
    assert.equal(
      adder.getAttribute('aria-label'),
      rendered(`${ALL_OF}.ResultAdderNamed`, { n: 2 })
    );
    for (const part of box.querySelectorAll(PARTS)) {
      assert.ok(part.querySelector('.fabricate-picker-row.is-result'), 'each row is a result row');
    }
  });

  it('reads a chosen currency or recipe as named, and edges and captions an empty row, describing its search', async () => {
    const coin = { id: 'k3', kind: 'currency', unit: 'gp', quantity: 2 };
    const lesson = { id: 'k4', kind: 'knowledge', recipeId: 'r1', quantity: 1 };
    const { members } = await open({
      id: 'loot',
      alternatives: [row('a', 'coal'), { id: 'kit', allOf: [row('k1', 'ore'), coin, lesson] }],
    });
    const whole = members()[1];
    assert.ok(!whole.classList.contains('is-invalid'), 'every row names its subject');
    assert.ok(whole.querySelector('[data-recipe-all-of-invalid]') === null, 'no caption');
    harness.remount();
    const blank = row('k2', null);
    const { members: next } = await open({
      id: 'loot',
      alternatives: [row('a', 'coal'), { id: 'kit', allOf: [row('k1', 'ore'), blank] }],
    });
    const box = next()[1];
    assert.ok(box.classList.contains('is-invalid'));
    const caption = box.querySelector('[data-recipe-all-of-invalid]');
    assert.equal(caption.textContent.trim(), rendered(`${ALL_OF}.ResultInvalidEmpty`));
    assert.equal(box.getAttribute('aria-describedby'), caption.id);
    const [filled, empty] = box.querySelectorAll(PARTS);
    const search = empty.querySelector(SEARCH);
    assert.equal(search.getAttribute('aria-invalid'), 'true');
    assert.equal(search.getAttribute('aria-describedby'), caption.id, 'the caption says why');
    assert.ok(
      !filled.querySelector(`[aria-describedby~="${caption.id}"]`),
      'a chosen row is not described by the caption'
    );
  });

  it('appends a row from its adder, focusing it and saying how many it holds', async () => {
    const { changes, members, active, said } = await open({
      id: 'loot',
      alternatives: [row('a', 'coal'), kit()],
    });
    await press(members()[1].querySelector('[data-recipe-add="all-of-part"]'));
    await press(menuItems().find((item) => item.dataset.menuItem === 'all-of-component'));
    await settleFocus();
    const rows = changes.at(-1).alternatives[1].allOf;
    assert.equal(rows.length, 3);
    assert.equal(rows[2].id, 'new-1');
    assert.ok(active() === members()[1].querySelectorAll(PARTS)[2].querySelector(SEARCH));
    assert.deepEqual(said.at(-1), rendered(`${ALL_OF}.ResultNow`, { n: 2, count: 3 }));
  });

  it('dissolves into its survivor when a row of two goes, naming it', async () => {
    const { changes, members, active, said } = await open({
      id: 'loot',
      alternatives: [row('a', 'coal'), kit()],
    });
    await press(members()[1].querySelectorAll(PARTS)[1].querySelector('[data-recipe-remove]'));
    await settleFocus();
    assert.deepEqual(changes.at(-1).alternatives[1], row('k1', 'ore'));
    assert.ok(members()[1].contains(active()), 'focus is on the survivor');
    assert.deepEqual(said, [rendered(`${ALL_OF}.Dissolved`, { n: 2, name: COMPONENTS[0].name })]);
  });

  it('keeps a one-row All-of, empty and captioned, when its row goes, focusing its adder', async () => {
    const { changes, members, active, said } = await open({
      id: 'loot',
      alternatives: [row('a', 'coal'), { id: 'kit', allOf: [row('k1', 'ore')] }],
    });
    await press(members()[1].querySelector(PARTS).querySelector('[data-recipe-remove]'));
    await settleFocus();
    assert.deepEqual(changes.at(-1).alternatives[1], { id: 'kit', allOf: [] });
    const box = members()[1];
    assert.ok(box.matches('[data-recipe-all-of]'), 'the box stays');
    assert.equal(
      box.querySelector('[data-recipe-all-of-invalid]').textContent.trim(),
      rendered(`${ALL_OF}.ResultInvalidFew`)
    );
    assert.ok(
      active() === box.querySelector('[data-recipe-add="all-of-part"]'),
      'focus is on its adder'
    );
    assert.deepEqual(said, []);
  });

  it('ungroups into its rows where it stood, saying how many options it became', async () => {
    const { changes, members, active, said } = await open({
      id: 'loot',
      alternatives: [kit(), row('a', 'coal')],
    });
    await press(members()[0].querySelector('[data-recipe-all-of-ungroup]'));
    await settleFocus();
    assert.deepEqual(
      changes.at(-1).alternatives.map(({ id }) => id),
      ['k1', 'k2', 'a']
    );
    assert.ok(members()[0].contains(active()));
    assert.deepEqual(said, [rendered(`${ALL_OF}.Ungrouped`, { n: 1, count: 2 })]);
  });
});

describe('ChoiceGroup result side: a rolled group', () => {
  const rolled = () => ({
    id: 'loot',
    chooser: 'rolled',
    selectionFormula: '1d6',
    alternatives: [kit(ranged(1, 3)), row('a', 'coal', ranged(4, 6))],
  });

  it('offers and on no member, and draws one range cell per alternative', async () => {
    const { target, members } = await open(rolled());
    assert.equal(target.querySelectorAll(AND).length, 0, 'the range cell owns the slot');
    const [box, plain] = members();
    const head = box.querySelector('.choice-group-all-of-head');
    assert.equal(box.querySelectorAll(RANGE_CELL).length, 1);
    assert.ok(head.querySelector(RANGE_CELL), 'the All-of’s range sits in its header');
    for (const part of box.querySelectorAll(PARTS)) {
      assert.ok(!part.querySelector(RANGE_CELL), 'its rows carry none');
    }
    assert.equal(plain.querySelectorAll(RANGE_CELL).length, 1);
  });

  it('hands a dissolving All-of’s range to its survivor, in its header no longer', async () => {
    const { changes, members } = await open(rolled());
    await press(members()[0].querySelectorAll(PARTS)[1].querySelector('[data-recipe-remove]'));
    await settleFocus();
    assert.deepEqual(changes.at(-1).alternatives[0], { ...row('k1', 'ore'), ...ranged(1, 3) });
    const survivor = members()[0];
    assert.ok(!survivor.matches('[data-recipe-all-of]'), 'the survivor is a plain member');
    assert.equal(survivor.querySelector('input[data-recipe-range="to"]').value, '3');
  });

  it('ungroups into rangeless rows, which the readiness reports', async () => {
    const { changes } = await open(rolled());
    await press(globalThis.document.querySelector('[data-recipe-all-of-ungroup]'));
    await settleFocus();
    const next = changes.at(-1);
    assert.deepEqual(
      next.alternatives.map(({ selectionRange }) => selectionRange),
      [undefined, undefined, { from: 4, to: 6 }]
    );
    const { issues } = evaluateRecipeReadiness({
      name: 'Kit',
      ingredientSets: [
        {
          id: 's1',
          ingredientGroups: [
            {
              id: 'g',
              options: [{ quantity: 1, match: { type: 'component', componentId: 'ore' } }],
            },
          ],
        },
      ],
      resultGroups: [{ id: 'r1', results: [next] }],
    });
    assert.ok(
      issues.some(({ id }) => id === 'choiceGroupRanges'),
      'the rows need ranges'
    );
  });

  it('names an All-of an overlapping range runs into by its rows’ joined names', async () => {
    const { members } = await open({
      ...rolled(),
      alternatives: [kit(ranged(1, 3)), row('a', 'coal', ranged(2, 6))],
    });
    const joined = rendered('FABRICATE.Labels.AllOfJoin', {
      left: COMPONENTS[0].name,
      right: COMPONENTS[2].name,
    });
    const problem = members()[1].querySelector('[data-recipe-range-problem]');
    assert.equal(
      problem.textContent.trim(),
      rendered('FABRICATE.Admin.Manager.Recipe.ChoiceGroup.RangeOverlap', { name: joined })
    );
  });

  it('names the header range by the spoken join and writes it onto the All-of', async () => {
    const { changes, members } = await open(rolled());
    const spoken = rendered('FABRICATE.Labels.AllOfJoinSpoken', {
      left: COMPONENTS[0].name,
      right: COMPONENTS[2].name,
    });
    const cell = members()[0].querySelector(RANGE_CELL);
    const names = [...cell.querySelectorAll(':scope .manager-recipe-range-field .visually-hidden')];
    assert.equal(names.length, 2);
    for (const name of names) {
      assert.ok(name.textContent.includes(spoken), 'each field names the bundle');
    }
    const to = cell.querySelector('input[data-recipe-range="to"]');
    to.value = '2';
    to.dispatchEvent(new Event('input', { bubbles: true }));
    const [allOf] = changes.at(-1).alternatives;
    assert.deepEqual(allOf.selectionRange, { from: 1, to: 2 });
    assert.ok(allOf.allOf.every((part) => !('selectionRange' in part)));
  });
});
