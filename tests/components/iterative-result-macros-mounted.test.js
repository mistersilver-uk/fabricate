/**
 * An iterative result set's Result macros (issue 3020, D-7), mounted over the manager tree through
 * `IterativeResultsSection`: absent while Property macros is off, one zone per component result
 * and member, a script drop links, a chat or unresolved drop is refused with its reason, unlink
 * writes `null`, and a retype away from component drops the macro while a re-pick keeps it.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { recipeResultKinds } from '../../src/ui/svelte/components/resultRows.js';
import { dispatchDrop } from '../helpers/dropPayloads.js';
import { chooseSelectOption } from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const SECTION = 'src/ui/svelte/apps/manager/recipe/iterative/IterativeResultsSection.svelte';
const QUALITY = 'Macro.quality';
const CHAT = 'Macro.announce';
const RETIRED = 'Macro.retired';
const MACROS = new Map([
  [QUALITY, { uuid: QUALITY, name: 'Quality from counters', type: 'script' }],
  [CHAT, { uuid: CHAT, name: 'Announce', type: 'chat' }],
]);
const COMPONENTS = [
  { id: 'bar', name: 'Iron Bar' },
  { id: 'blade', name: 'Steel Blade' },
];
const KINDS = recipeResultKinds({
  componentOptions: COMPONENTS,
  currencyUnits: [{ id: 'gp', label: 'Gold' }],
  currencyEnabled: true,
});
const LINE = { end: 'success', rules: [] };
const NOT_SCRIPT =
  'That macro is not a script macro, so Fabricate cannot run it. Change its type to Script and drop it again.';
const UNRESOLVED =
  'That macro could not be found. Drop a macro from this world or an installed compendium.';

let Section;
let mounted;
let target;

async function settle() {
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

/** The section over `groups`, writing each emitted array back as the tab does. */
async function mountSection(groups, { propertyMacros = true } = {}) {
  const live = new SvelteMap([
    ['groups', groups],
    ['on', propertyMacros],
  ]);
  const writes = [];
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(Section, {
    target,
    props: {
      get resultGroups() {
        return live.get('groups');
      },
      get propertyMacros() {
        return live.get('on');
      },
      iterative: { counters: [], library: null },
      componentOptions: COMPONENTS,
      resultKinds: KINDS,
      onChange: (next) => {
        writes.push(structuredClone(next));
        live.set('groups', next);
      },
    },
  });
  await settle();
  return { writes, live };
}

const $ = (selector) => target.querySelector(selector);
const zone = (id) => $(`[data-iterative-result-macro="${id}"]`);
const block = (setId) => $(`[data-iterative-result-set="${setId}"] [data-iterative-result-macros]`);
const subline = (id) => zone(id).querySelector('[data-item-drop-zone-subline]')?.textContent.trim();

async function drop(id, uuid) {
  assert.ok(Boolean(zone(id)), `${id} draws a zone`);
  dispatchDrop(zone(id), { type: 'Macro', uuid });
  await settle();
}

async function press(element, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  element.click();
  await settle();
}

const set = (results, extra = {}) => ({
  id: 'g1',
  name: 'Bright',
  results,
  producedWhen: [LINE],
  ...extra,
});

before(async () => {
  Section = await managerComponent(SECTION);
  Object.assign(globalThis, { fromUuid: async (uuid) => MACROS.get(uuid) ?? null });
});

afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
});

after(() => disposeManagerSuite());

describe('iterative Result macros', () => {
  it('is absent while Property macros is off, keeps the link, and draws once turned on', async () => {
    const { writes, live } = await mountSection(
      [set([{ id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: QUALITY }])],
      { propertyMacros: false }
    );
    assert.ok(Boolean($('[data-iterative-result-set="g1"]')), 'the set draws');
    assert.ok(!block('g1'), 'no block while off');
    assert.ok(!$('[data-item-drop-zone="iterative-result-macro"]'), 'and no zone');

    live.set('on', true);
    await settle();
    assert.ok(Boolean(block('g1')), 'the block draws once on');
    assert.match(block('g1').textContent, /Result macros/);
    assert.match(
      block('g1').textContent,
      /Optional\. A script macro changes the item a result makes, using this step’s final counter values\./
    );
    assert.ok(zone('r1').classList.contains('is-linked'), 'the kept link reads linked');
    assert.match(zone('r1').textContent, /Quality from counters/);
    assert.deepEqual(writes, [], 'turning it on writes nothing');
  });

  it('links a dropped script macro, keeping the set’s id, name, role and Produced when', async () => {
    const { writes } = await mountSection([
      set([{ id: 'r1', componentId: 'bar', quantity: 2 }], { role: 'failure' }),
    ]);
    assert.ok(!zone('r1').classList.contains('is-linked'), 'an empty zone');
    assert.match(zone('r1').textContent, /Drop a script macro for Iron Bar/);
    assert.equal(zone('r1').getAttribute('data-item-drop-zone'), 'iterative-result-macro');

    await drop('r1', QUALITY);
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0], [
      {
        id: 'g1',
        name: 'Bright',
        role: 'failure',
        producedWhen: [LINE],
        results: [{ id: 'r1', componentId: 'bar', quantity: 2, propertyMacroUuid: QUALITY }],
      },
    ]);
    assert.ok(zone('r1').classList.contains('is-linked'));
    assert.equal(subline('r1'), 'Runs on Iron Bar, with this step’s final counter values.');
  });

  it('refuses a chat or an unresolved macro with its reason, and writes nothing', async () => {
    const { writes } = await mountSection([set([{ id: 'r1', componentId: 'bar', quantity: 1 }])]);
    const fault = () => block('g1').querySelector('.manager-iterative-fault');

    await drop('r1', CHAT);
    assert.deepEqual(writes, [], 'a chat drop writes nothing');
    assert.equal(fault().textContent.trim(), NOT_SCRIPT);

    await drop('r1', 'Macro.nowhere');
    assert.deepEqual(writes, [], 'an unresolved drop writes nothing');
    assert.equal(fault().textContent.trim(), UNRESOLVED);

    dispatchDrop(zone('r1'), { type: 'Item', uuid: 'Item.bar' });
    await settle();
    assert.deepEqual(writes, [], 'a non-Macro document is refused by the zone');

    await drop('r1', QUALITY);
    assert.equal(writes.length, 1);
    assert.ok(!fault(), 'a linked drop clears the reason');
  });

  it('unlinks to null, and names a macro that no longer resolves', async () => {
    const { writes } = await mountSection([
      set([
        { id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: QUALITY },
        { id: 'r2', componentId: 'blade', quantity: 1, propertyMacroUuid: RETIRED },
      ]),
    ]);
    assert.equal(zone('r2').getAttribute('data-item-drop-state'), 'missing');
    assert.equal(subline('r2'), 'This macro no longer resolves, so Steel Blade is made unchanged.');
    assert.ok(!zone('r1').hasAttribute('data-item-drop-state'), 'a resolved link is not missing');

    await press(zone('r1').querySelector('[data-iterative-result-macro-unlink]'), 'unlink r1');
    assert.equal(writes.at(-1)[0].results[0].propertyMacroUuid, null);
    assert.deepEqual(writes.at(-1)[0].producedWhen, [LINE], 'the lines survive');
    assert.ok(
      !zone('r1').querySelector('[data-iterative-result-macro-unlink]'),
      'no unlink once empty'
    );

    await press(zone('r2').querySelector('[data-iterative-result-macro-unlink]'), 'unlink r2');
    assert.equal(writes.at(-1)[0].results[1].propertyMacroUuid, null);
  });

  it('draws no zone on a currency result, says so for a set with none, and numbers a repeat', async () => {
    await mountSection([
      set([
        { id: 'r1', componentId: 'bar', quantity: 1 },
        { id: 'gold', kind: 'currency', unit: 'gp', quantity: 5 },
        { id: 'r2', componentId: 'bar', quantity: 3 },
      ]),
      set([{ id: 'gold2', kind: 'currency', unit: 'gp', quantity: 5 }], { id: 'g3' }),
    ]);
    const zones = [
      ...block('g1').querySelectorAll('[data-item-drop-zone="iterative-result-macro"]'),
    ];
    assert.deepEqual(
      zones.map((node) => node.getAttribute('data-iterative-result-macro')),
      ['r1', 'r2']
    );
    assert.ok(!zone('gold'), 'a currency result has no zone');
    assert.match(zone('r2').textContent, /Drop a script macro for Iron Bar \(2\)/);
    assert.ok(!block('g1').querySelector('[data-iterative-result-macros-empty]'));
    assert.equal(
      block('g3').querySelector('[data-iterative-result-macros-empty]').textContent.trim(),
      'Add a component result to give it a macro.'
    );
    assert.ok(!block('g3').querySelector('[data-item-drop-zone]'));
  });

  it('writes a choice-group member’s macro into its alternatives', async () => {
    const group = {
      id: 'pick',
      alternatives: [
        { id: 'm1', componentId: 'bar', quantity: 1 },
        { id: 'm2', componentId: 'blade', quantity: 1 },
      ],
    };
    const { writes } = await mountSection([set([group])]);
    await drop('m2', QUALITY);
    assert.deepEqual(writes.at(-1)[0].results, [
      {
        id: 'pick',
        alternatives: [
          { id: 'm1', componentId: 'bar', quantity: 1 },
          { id: 'm2', componentId: 'blade', quantity: 1, propertyMacroUuid: QUALITY },
        ],
      },
    ]);
  });

  it('keeps the macro when its row names a component, and drops it on a retype away', async () => {
    // A result row names its component once and offers no clear, so the reachable re-pick is
    // naming a row that holds none yet.
    const unnamed = { id: 'r1', componentId: null, quantity: 1, propertyMacroUuid: QUALITY };
    const { writes } = await mountSection([set([unnamed])]);
    const row = () => $('[data-iterative-result-set="g1"] [data-recipe-result-item]');
    assert.match(zone('r1').textContent, /an unnamed result/);

    const search = row().querySelector('[data-recipe-option-search]');
    search.focus();
    search.value = 'blade';
    search.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    await press(document.querySelector('[data-recipe-option-suggestion="blade"]'), 'Steel Blade');
    assert.equal(writes.at(-1)[0].results[0].componentId, 'blade');
    assert.equal(writes.at(-1)[0].results[0].propertyMacroUuid, QUALITY, 'a re-pick keeps it');
    assert.ok(zone('r1').classList.contains('is-linked'));

    chooseSelectOption(target, '.fabricate-select-trigger[data-recipe-option-kind]', 'currency');
    await settle();
    assert.equal(writes.at(-1)[0].results[0].kind, 'currency');
    assert.ok(!('propertyMacroUuid' in writes.at(-1)[0].results[0]), 'a retype drops it');
    assert.ok(!zone('r1'), 'and its zone');
  });
});
