/**
 * `ChoiceGroup`'s mapped form: `group.members` are row values the rows read and write as they are,
 * so a member of a kind the recipe mapping does not carry, `tool` among them, round-trips whole.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { choiceGroupHarness } from '../helpers/choiceGroupHarness.js';
import { settle } from '../helpers/listboxKeyboardDriver.js';
import { KIND_TRIGGER, click, type } from '../helpers/pickerRowFixtures.js';
import { chooseSelectOption } from '../helpers/select-control.js';

const harness = choiceGroupHarness('fabricate-choice-group-mapped-');

const OFFER = Object.freeze({
  kinds: ['component', 'tool'],
  readonlyKinds: [],
  catalogue: {
    component: [{ id: 'c-iron', label: 'Iron ingot', icon: 'fas fa-cube' }],
    tool: [{ id: 't-tongs', label: 'Tongs', icon: 'fas fa-screwdriver-wrench' }],
  },
});

const iron = () => ({ kind: 'component', id: 'c-iron', tags: [], tagMatch: 'any', quantity: 2 });
/** A tool member carrying a member of the companion's own, which no recipe record holds. */
const tongs = () => ({ kind: 'tool', id: 't-tongs', tags: [], tagMatch: 'any', grip: 'firm' });

async function mountGroup(group, props = {}) {
  const changes = [];
  const removes = [];
  const root = await harness.mount({
    group,
    offer: OFFER,
    onChange: (next) => {
      changes.push(next);
    },
    onRemove: () => {
      removes.push(true);
    },
    ...props,
  });
  return { root, changes, removes };
}

const rows = (root) => [...root.querySelectorAll('[data-recipe-option]')];

describe('ChoiceGroup’s mapped form', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('hands a tool member back unchanged when another member is edited', async () => {
    const group = { members: [iron(), tongs()], chooser: 'playerChooses' };
    const { root, changes } = await mountGroup(group);
    rows(root)[0].querySelector('[data-stepper-increment]').click();
    assert.equal(changes.length, 1);
    assert.deepEqual(changes[0], { ...group, members: [{ ...iron(), quantity: 3 }, tongs()] });
    assert.ok(changes[0].members[1] === group.members[1], 'the tool member is the very object');
  });

  it('keeps a tool member’s own members through its own edit', async () => {
    const { root, changes } = await mountGroup({ members: [iron(), tongs()] });
    rows(root)[1].querySelector('[data-recipe-option-clear]').click();
    assert.deepEqual(changes[0].members[1], { ...tongs(), id: '' });
  });

  it('draws one ingredient member as the bare row and two as the box', async () => {
    const bare = await mountGroup({ members: [tongs()] });
    assert.ok(!bare.root.querySelector('[data-recipe-any-one-of]'), 'no box around one member');
    harness.remount();
    const box = await mountGroup({ members: [iron(), tongs()] });
    assert.ok(box.root.querySelector('[data-recipe-any-one-of]'), 'the box around two');
  });

  it('draws the result side as the box, which stays a group down to one member', async () => {
    const group = { members: [iron(), tongs()] };
    const { root, changes, removes } = await mountGroup(group, { side: 'result' });
    assert.ok(root.querySelector('[data-recipe-result-group]'), 'the box');
    root.querySelector('[data-recipe-remove="result-alternative"]').click();
    assert.deepEqual(changes, [{ members: [tongs()] }]);
    await harness.setProps({ group: changes[0] });
    assert.ok(root.querySelector('[data-recipe-result-group]'), 'one member is still the box');
    root.querySelector('[data-recipe-remove="result-alternative"]').click();
    assert.deepEqual(removes, [true], 'the last member removes the group');
  });

  it('appends a blank row value of the chosen kind, keeping every other key', async () => {
    const group = { members: [iron()], awardStrategy: 'upTo', awardCount: 2 };
    const { root, changes } = await mountGroup(group, {
      side: 'result',
      offer: { ...OFFER, kinds: ['component'] },
    });
    root.querySelector('[data-recipe-add="alternative"]').click();
    assert.deepEqual(changes, [
      {
        ...group,
        members: [iron(), { kind: 'component', id: '', tags: [], tagMatch: 'any', quantity: 1 }],
      },
    ]);
  });

  it('keeps a rolled member’s range through its row’s edit', async () => {
    const ranged = { ...iron(), selectionRange: { from: 1, to: 10 } };
    const group = { members: [ranged, tongs()], chooser: 'rolled', selectionFormula: '1d20' };
    const { root, changes } = await mountGroup(group, { side: 'result' });
    rows(root)[0].querySelector('[data-stepper-increment]').click();
    assert.deepEqual(changes[0].members[0], { ...ranged, quantity: 3 });
  });
});

describe('ChoiceGroup’s mapped bare row and shared ids', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('appends a blank member from the bare row’s or…, keeping the group', async () => {
    const group = { members: [tongs()], chooser: 'playerChooses' };
    const { root, changes } = await mountGroup(group, { offer: { ...OFFER, kinds: ['tool'] } });
    root.querySelector('.manager-recipe-or-trigger').click();
    const blank = { kind: 'tool', id: '', tags: [], tagMatch: 'any', quantity: 1 };
    assert.deepEqual(changes, [{ ...group, members: [tongs(), blank] }]);
  });

  it('keeps an edit in progress on its own row when a member sharing an id is removed', async () => {
    const coal = { kind: 'component', id: 'c-coal', tags: [], tagMatch: 'any', quantity: 1 };
    const spare = { ...iron(), quantity: 5 };
    const { root, changes } = await mountGroup(
      { members: [iron(), coal, spare] },
      { side: 'result' }
    );
    const typed = rows(root)[1].querySelector('[data-stepper-input]');
    typed.value = '9';
    rows(root)[0].querySelector('[data-recipe-remove="result-alternative"]').click();
    await harness.setProps({ group: changes.at(-1) });
    const [first, second] = rows(root).map((row) => row.querySelector('[data-stepper-input]'));
    assert.ok(first === typed, 'the coal row keeps its own field');
    assert.equal(first.value, '9', 'and the typed amount on it');
    assert.equal(second.value, '5', 'the iron member that shared the id draws its own amount');
  });
});

describe('ChoiceGroup’s mapped rows through their own edits', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  const SECOND_ROW = '.manager-recipe-result-group-members > :nth-child(2)';
  const blank = (kind = 'component') => ({ kind, id: '', tags: [], tagMatch: 'any', quantity: 1 });
  /** Hands the group's last write back, as a caller that accepts every edit does. */
  const handBack = async (changes) => {
    await harness.setProps({ group: changes.at(-1) });
    await settle();
  };

  it('keeps the row, and focus inside it, when a catalogue entry is picked on a new member', async () => {
    const { root, changes } = await mountGroup(
      { members: [iron()] },
      { side: 'result', offer: { ...OFFER, kinds: ['component'] } }
    );
    await click(root.querySelector('[data-recipe-add="alternative"]'));
    await handBack(changes);
    const added = rows(root)[1];
    assert.ok(added.contains(document.activeElement), 'focus starts in the new row');
    await type(added.querySelector('[data-recipe-option-search]'), 'iro');
    await click(document.querySelector('[data-recipe-option-suggestion="c-iron"]'));
    await handBack(changes);
    assert.equal(changes.at(-1).members[1].id, 'c-iron', 'the pick is written');
    assert.ok(rows(root)[1] === added, 'the row is the same DOM node');
    assert.ok(added.contains(document.activeElement), 'focus stays inside that row');
  });

  it('keeps the row when its kind is changed', async () => {
    const group = { members: [iron(), tongs()] };
    const { root, changes } = await mountGroup(group, { side: 'result' });
    const row = rows(root)[1];
    chooseSelectOption(root, `${SECOND_ROW} ${KIND_TRIGGER}`, 'component');
    await handBack(changes);
    assert.equal(changes.at(-1).members[1].kind, 'component', 'the kind is written');
    assert.equal(changes.at(-1).members[1].id, '', 'and the subject is reset');
    assert.ok(rows(root)[1] === row, 'the row is the same DOM node');
  });

  it('keeps an edit in progress on the second of two id-less members when the first is removed', async () => {
    const { root, changes } = await mountGroup(
      { members: [blank(), { ...blank(), quantity: 4 }] },
      { side: 'result' }
    );
    const typed = rows(root)[1].querySelector('[data-stepper-input]');
    typed.value = '7';
    rows(root)[0].querySelector('[data-recipe-remove="result-alternative"]').click();
    await handBack(changes);
    assert.equal(rows(root).length, 1);
    assert.ok(rows(root)[0].querySelector('[data-stepper-input]') === typed, 'the same field');
    assert.equal(typed.value, '7', 'holding the typed amount');
  });
});
