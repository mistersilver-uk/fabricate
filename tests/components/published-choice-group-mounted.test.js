/**
 * The published `ChoiceGroup` on Fabricate's real Svelte runtime, through a fresh seam registered
 * with the adapter's own table, with no localizer: its mapped `group` handed back member for member,
 * the result side's box, the adder, award header and removes that call its two callbacks, the names
 * its controls take, its four copy keys drawn in place of its English, and the Fabricate window
 * root it requires. Asserted by hook and key, never by English the group supplies.
 * Limit: happy-dom lays out nothing, so the group's look is the View Lab's published specimen's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const REFUSAL = 'Fabricate | published components: ';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-choice-group-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let targets;
let stopRecording;

const ui = () =>
  shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(() => {
  stopRecording();
  return harness.teardown();
});

beforeEach(() => {
  reports = [];
  escaped = [];
  targets = [];
});

afterEach(() => {
  for (const shell of targets) shell.remove();
  assert.deepEqual(reports, [], 'the seam reported nothing');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

const OFFER = Object.freeze({
  kinds: ['component', 'tool'],
  catalogue: {
    component: [{ id: 'c-iron', label: 'Iron ingot', icon: 'fas fa-cube' }],
    tool: [{ id: 't-tongs', label: 'Tongs', icon: 'fas fa-screwdriver-wrench' }],
  },
});
const iron = () => ({ kind: 'component', id: 'c-iron', tags: [], tagMatch: 'any', quantity: 2 });
const tongs = () => ({ kind: 'tool', id: 't-tongs', tags: [], tagMatch: 'any', grip: 'firm' });

/** A group mounted with `props` over a two-member group, its callbacks recorded. */
function mountGroup(props = {}, target = fabricateTarget(targets)) {
  const change = recorder();
  const remove = recorder();
  const all = {
    group: { members: [iron(), tongs()] },
    offer: OFFER,
    onChange: change.record,
    onRemove: remove.record,
    ...props,
  };
  const handle = ui().mount('ChoiceGroup', { target, props: all });
  return { target, handle, props: all, changes: change.calls, removes: remove.calls };
}

const rows = (target) => [...target.querySelectorAll('[data-recipe-option]')];

describe('the published ChoiceGroup group', () => {
  it('hands back the whole next group, a tool member unchanged, held until the update', async () => {
    const { target, handle, props, changes } = mountGroup();
    rows(target)[0].querySelector('[data-stepper-increment]').click();
    await settle();
    assert.deepEqual(changes, [[{ members: [{ ...iron(), quantity: 3 }, tongs()] }]]);
    assert.equal(rows(target)[0].querySelector('[data-stepper-input]').value, '2', 'held');
    assert.equal(handle.update({ ...props, group: changes[0][0] }), true);
    await settle();
    assert.equal(rows(target)[0].querySelector('[data-stepper-input]').value, '3');
  });

  it('draws the result side as the box under its award header, down to one member', async () => {
    const { target, removes } = mountGroup({ side: 'result', group: { members: [tongs()] } });
    assert.ok(target.querySelector('[data-recipe-result-group]'), 'the box');
    assert.equal(rows(target).length, 1);
    target.querySelector('[data-recipe-remove="result-alternative"]').click();
    await settle();
    assert.deepEqual(removes, [[]], 'the last member removes the group');
  });
});

describe('the published ChoiceGroup callbacks', () => {
  it('appends a blank member from the one-kind adder, handed back whole', async () => {
    const offer = { ...OFFER, kinds: ['component'] };
    const { target, changes } = mountGroup({ side: 'result', offer });
    target.querySelector('[data-recipe-add="alternative"]').click();
    await settle();
    const blank = { kind: 'component', id: '', tags: [], tagMatch: 'any', quantity: 1 };
    assert.deepEqual(changes, [[{ members: [iron(), tongs(), blank] }]]);
  });

  it('hands back the award header’s setting on the whole group', async () => {
    const { target, changes } = mountGroup({ side: 'result' });
    const header = target.querySelector('[data-recipe-group-header]');
    const rolled = header.querySelector(':scope input[value="rolled"]');
    rolled.checked = true;
    rolled.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    assert.deepEqual(changes, [[{ members: [iron(), tongs()], chooser: 'rolled' }]]);
  });

  it('removes a member, keeping the group, and the bare row’s own remove drops it', async () => {
    const { target, changes } = mountGroup();
    rows(target)[1].querySelector('[data-recipe-remove]').click();
    await settle();
    assert.deepEqual(changes, [[{ members: [iron()] }]]);
    const bare = mountGroup({ group: { members: [iron()] } });
    bare.target.querySelector('[data-recipe-remove]').click();
    await settle();
    assert.deepEqual(bare.removes, [[]]);
    assert.deepEqual(bare.changes, []);
  });
});

describe('the published ChoiceGroup memberDetail item slot', () => {
  const everyHostInItsRow = (target, handle, count) =>
    Array.from({ length: count }, (_, index) => {
      const host = handle.slot('memberDetail', index);
      return host !== null && rows(target)[index].contains(host);
    }).every(Boolean);

  it('lists it as an optional item slot key, and draws no host without it', () => {
    assert.deepEqual(ui().describe('ChoiceGroup').props.memberDetail, {
      kind: 'itemSlot',
      required: false,
    });
    for (const side of ['ingredient', 'result']) {
      const { handle } = mountGroup({ side });
      assert.equal(handle.slot('memberDetail', 0), null, side);
    }
  });

  for (const [side, members] of [
    ['ingredient', [iron()]],
    ['ingredient', [iron(), tongs()]],
    ['result', [iron(), tongs()]],
  ]) {
    it(`draws a host in each member's own row on the ${side} side, with ${members.length} member(s)`, () => {
      const { target, handle } = mountGroup({
        side,
        group: { members },
        memberDetail: true,
      });
      assert.equal(everyHostInItsRow(target, handle, members.length), true);
      assert.equal(handle.slot('memberDetail', members.length), null, 'none past the last');
      assert.equal(rows(target).length, members.length);
    });
  }

  for (const side of ['ingredient', 'result']) {
    it(`keeps each host in its row when the first member is removed, ${side} side`, async () => {
      const { target, handle, props, changes } = mountGroup({
        side,
        group: { members: [iron(), tongs(), { ...iron(), quantity: 5 }] },
        memberDetail: true,
      });
      rows(target)[0].querySelector('[data-recipe-remove]').click();
      await settle();
      assert.equal(handle.update({ ...props, group: changes[0][0] }), true);
      await settle();
      assert.equal(everyHostInItsRow(target, handle, 2), true);
      assert.equal(handle.slot('memberDetail', 2), null);
    });

    it(`draws fresh hosts in their rows when it is turned off and on again, ${side} side`, async () => {
      const { target, handle, props } = mountGroup({ side, memberDetail: true });
      handle.update({ ...props, memberDetail: false });
      await settle();
      assert.equal(handle.slot('memberDetail', 0), null);
      handle.update({ ...props, memberDetail: true });
      await settle();
      assert.equal(everyHostInItsRow(target, handle, 2), true);
      assert.equal(handle.slot('memberDetail', 0).isConnected, true);
    });

    it(`keeps a focused, half-typed field across an update with the same members, ${side} side`, async () => {
      const { target, handle, props } = mountGroup({ side, memberDetail: true });
      const field = target.ownerDocument.createElement('input');
      handle.slot('memberDetail', 1).append(field);
      field.focus();
      field.value = 'half-typ';
      handle.update({ ...props, group: { members: [iron(), tongs()] } });
      await settle();
      assert.equal(field.isConnected && rows(target)[1].contains(field), true, 'still in its row');
      assert.equal(target.ownerDocument.activeElement === field, true, 'still focused');
      assert.equal(field.value, 'half-typ');
    });
  }

  for (const side of ['ingredient', 'result']) {
    it(`keeps a host in the row of its position when the middle member is removed, ${side} side`, async () => {
      const third = { ...iron(), quantity: 5 };
      const { target, handle, props, changes } = mountGroup({
        side,
        group: { members: [iron(), tongs(), third] },
        memberDetail: true,
      });
      assert.equal(everyHostInItsRow(target, handle, 3), true);
      rows(target)[1].querySelector('[data-recipe-remove]').click();
      await settle();
      assert.equal(changes.length, 1, 'the remove is handed back');
      assert.equal(handle.update({ ...props, group: changes[0][0] }), true);
      await settle();
      assert.equal(everyHostInItsRow(target, handle, 2), true, 'each host in its position’s row');
      assert.equal(handle.slot('memberDetail', 2), null, 'the last host is released');
      assert.equal(rows(target).length, 2);
      handle.update({ ...props, memberDetail: false });
      await settle();
      assert.equal(handle.slot('memberDetail', 0), null, 'none once it is not requested');
    });
  }
});

describe('the published ChoiceGroup names', () => {
  const named = (target, selector) =>
    [...target.querySelectorAll(selector)].map((element) => element.getAttribute('aria-label'));
  const filled = (names) => names.length > 0 && names.every((name) => name?.trim());

  it('names the box by its visible pill, and each row’s controls by Fabricate’s own words', () => {
    const { target } = mountGroup();
    const card = target.querySelector('[data-recipe-group]');
    assert.equal(card.getAttribute('role'), 'group');
    assert.equal(card.getAttribute('aria-label'), null);
    const pill = document.querySelector(`[id="${card.getAttribute('aria-labelledby')}"]`);
    assert.ok(target.querySelector('[data-recipe-any-one-of]').contains(pill), 'the pill names it');
    assert.ok(pill.textContent.trim(), 'the pill has words');
    for (const selector of [
      '[data-recipe-remove]',
      '.fabricate-select-trigger[data-recipe-option-kind]',
      '[data-stepper-decrement]',
      '[data-stepper-increment]',
    ]) {
      assert.ok(filled(named(target, selector)), `${selector} is named`);
    }
  });

  it('names one member, and none, as the one requirement it is, not as a choice', () => {
    for (const members of [[iron()], []]) {
      const { target } = mountGroup({ group: { members } });
      const card = target.querySelector('[data-recipe-group]');
      assert.equal(card.getAttribute('aria-labelledby'), null);
      assert.equal(card.getAttribute('aria-label'), 'Requirement');
    }
  });

  it('names the award header’s controls and a rolled member’s bounds', () => {
    const group = {
      chooser: 'rolled',
      members: [
        { ...iron(), selectionRange: { from: 1, to: 3 } },
        { ...tongs(), selectionRange: { from: 4, to: 6 } },
      ],
    };
    const { target } = mountGroup({ side: 'result', group });
    const header = target.querySelector('[data-recipe-group-header]');
    assert.ok(header.querySelectorAll('input[type="radio"]').length > 0, 'the chooser radios');
    for (const radio of header.querySelectorAll('input[type="radio"]')) {
      assert.ok(radio.closest('label')?.textContent.trim(), 'each radio has its label');
    }
    const bounds = [...target.querySelectorAll('input[data-recipe-range]')];
    assert.equal(bounds.length, 4, 'two bounds a member');
    for (const bound of bounds) {
      assert.ok(bound.closest('label')?.textContent.trim(), 'each bound has its hidden label');
    }
  });
});

describe('the published ChoiceGroup copy', () => {
  it('draws the caller’s hint, adder word and kind word', () => {
    const copy = {
      anyOneOfHint: 'any one of these',
      addAlternativeLabel: 'Another',
      kindLabels: { tool: 'Implement' },
    };
    const { target } = mountGroup(copy);
    const hint = target.querySelector('[data-recipe-any-one-of]').nextElementSibling;
    assert.equal(hint.textContent.trim(), copy.anyOneOfHint);
    const adder = target.querySelector('[data-recipe-add="alternative"]');
    assert.equal(adder.getAttribute('aria-label'), copy.addAlternativeLabel);
    assert.equal(adder.textContent.trim(), copy.addAlternativeLabel);
    const kind = rows(target)[1].querySelector('[data-recipe-option-kind]');
    assert.ok(kind.textContent.includes(copy.kindLabels.tool), 'the tool row’s kind word');
  });

  it('titles the bare row’s or… with orHint', () => {
    const orHint = 'or another';
    const { target } = mountGroup({ orHint, group: { members: [iron()] } });
    assert.equal(target.querySelector('.manager-recipe-or-trigger').title, orHint);
  });
});

describe('the published ChoiceGroup root', () => {
  it('is refused in a companion’s shell with no Fabricate window ancestor', () => {
    const target = companionTarget(targets);
    const mount = () =>
      ui().mount('ChoiceGroup', {
        target,
        props: { group: { members: [] }, offer: OFFER, onChange() {} },
      });
    assert.throws(mount, {
      name: 'TypeError',
      message: `${REFUSAL}ChoiceGroup needs a Fabricate window ancestor`,
    });
    assert.equal(target.childNodes.length, 0);
  });

  it('refuses the recipe callers’ private props', () => {
    const target = fabricateTarget(targets);
    for (const key of ['reward', 'optionDetail', 'onCreate', 'createTemplates', 'mintId']) {
      assert.throws(
        () =>
          ui().mount('ChoiceGroup', {
            target,
            props: { group: { members: [] }, offer: OFFER, onChange() {}, [key]: true },
          }),
        { name: 'TypeError', message: `${REFUSAL}"${key}" is not a prop of ChoiceGroup` }
      );
    }
  });
});

describe('the published ChoiceGroup refusals', () => {
  for (const [claim, props, message] of [
    [
      'a result group in the recipe form',
      { side: 'result', group: { alternatives: [iron(), tongs()] } },
      '"group.members" must be an array',
    ],
    [
      'members that are not a list',
      { group: { members: 'x' } },
      '"group.members" must be an array',
    ],
    [
      'an offer’s read-only kinds',
      { offer: { ...OFFER, readonlyKinds: ['tool'] } },
      '"offer.readonlyKinds" is not a member of "offer"',
    ],
  ]) {
    it(`refuses ${claim}, drawing nothing`, () => {
      const target = fabricateTarget(targets);
      assert.throws(() => mountGroup(props, target), {
        name: 'TypeError',
        message: `${REFUSAL}${message}`,
      });
      assert.equal(target.childNodes.length, 0);
    });
  }
});

describe('the published ChoiceGroup with no member', () => {
  it('draws the adder alone on the ingredient side, which appends the first member', async () => {
    const offer = { ...OFFER, kinds: ['component'] };
    const { target, changes } = mountGroup({ group: { members: [] }, offer });
    assert.equal(rows(target).length, 0);
    target.querySelector('[data-recipe-add="alternative"]').click();
    await settle();
    const blank = { kind: 'component', id: '', tags: [], tagMatch: 'any', quantity: 1 };
    assert.deepEqual(changes, [[{ members: [blank] }]]);
  });
});

describe('the published ChoiceGroup focus', () => {
  const ONE_KIND = { ...OFFER, kinds: ['component'] };
  const coal = () => ({ kind: 'component', id: 'c-coal', tags: [], tagMatch: 'any', quantity: 1 });

  /**
   * Mounted with `props` and settled, so its first effect has run before the user acts; `handBack`
   * passes its last change back, past the task focus moves in.
   */
  async function mountHeld(props) {
    const mounted = mountGroup(props);
    await settle();
    const handBack = async () => {
      mounted.handle.update({ ...mounted.props, group: mounted.changes.at(-1)[0] });
      await settle();
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    };
    return { ...mounted, handBack };
  }

  for (const side of ['ingredient', 'result']) {
    it(`moves to the appended member’s name field on the ${side} side`, async () => {
      const { target, handBack } = await mountHeld({ side, offer: ONE_KIND });
      target.querySelector('[data-recipe-add="alternative"]').click();
      await settle();
      await handBack();
      const field = rows(target)[2].querySelector('[data-recipe-option-search]');
      assert.ok(field, 'the new member’s name field');
      assert.ok(document.activeElement === field, 'focus is in the new member’s name field');
    });

    it(`moves to the member taking a removed one’s place on the ${side} side`, async () => {
      const group = { members: [iron(), coal(), tongs()] };
      const { target, handBack } = await mountHeld({ side, group });
      rows(target)[1].querySelector('[data-recipe-remove]').click();
      await settle();
      await handBack();
      assert.equal(rows(target).length, 2);
      assert.ok(rows(target)[1].contains(document.activeElement), 'the tongs row holds focus');
    });
  }
});

describe('the published ChoiceGroup kind words and root', () => {
  const kindLabels = { tool: 'Implement', component: 'Part' };
  const blankTool = () => ({ kind: 'tool', id: '', tags: [], tagMatch: 'any', quantity: 1 });

  it('names each kind in the bare row, a result member and the adder’s menu', async () => {
    const bare = mountGroup({ kindLabels, group: { members: [tongs()] } });
    const bareKind = rows(bare.target)[0].querySelector('[data-recipe-option-kind]');
    assert.ok(bareKind.textContent.includes('Implement'), 'the bare row’s kind word');
    const result = mountGroup({ kindLabels, side: 'result' });
    const memberKind = rows(result.target)[1].querySelector('[data-recipe-option-kind]');
    assert.ok(memberKind.textContent.includes('Implement'), 'a result member’s kind word');
    result.target.querySelector('[data-recipe-add="alternative"]').click();
    await settle();
    const items = [...document.querySelectorAll('[role="menuitem"]')].map((item) =>
      item.textContent.trim()
    );
    assert.ok(items.includes('Part') && items.includes('Implement'), 'the adder’s menu');
  });

  it('names a rolled member’s bounds by its kind word when it names no subject', () => {
    const group = {
      chooser: 'rolled',
      members: [
        { ...iron(), selectionRange: { from: 1, to: 3 } },
        { ...blankTool(), selectionRange: { from: 4, to: 6 } },
      ],
    };
    const { target } = mountGroup({ kindLabels, side: 'result', group });
    const bounds = rows(target)[1].querySelectorAll('input[data-recipe-range]');
    for (const bound of bounds) {
      assert.ok(bound.closest('label').textContent.includes('Implement'), 'the bound’s name');
    }
  });

  it('writes its root class on the result box and on the ingredient card', () => {
    const result = mountGroup({ side: 'result' });
    assert.ok(result.target.querySelector('[data-recipe-result-group].fabricate-choice-group'));
    for (const members of [[iron(), tongs()], [iron()]]) {
      const { target } = mountGroup({ group: { members } });
      assert.ok(target.querySelector('[data-recipe-group].fabricate-choice-group'));
    }
  });
});
