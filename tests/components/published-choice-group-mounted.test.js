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
  readonlyKinds: [],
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

describe('the published ChoiceGroup names', () => {
  const named = (target, selector) =>
    [...target.querySelectorAll(selector)].map((element) => element.getAttribute('aria-label'));
  const filled = (names) => names.length > 0 && names.every((name) => name?.trim());

  it('names the requirement card and each row’s controls by Fabricate’s own words', () => {
    const { target } = mountGroup();
    const card = target.querySelector('[data-recipe-group]');
    assert.equal(card.getAttribute('role'), 'group');
    assert.ok(card.getAttribute('aria-label')?.trim(), 'the focusable card is named');
    for (const selector of [
      '[data-recipe-remove]',
      '.fabricate-select-trigger[data-recipe-option-kind]',
      '[data-stepper-decrement]',
      '[data-stepper-increment]',
    ]) {
      assert.ok(filled(named(target, selector)), `${selector} is named`);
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
    for (const key of ['reward', 'optionDetail']) {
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
