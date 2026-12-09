/**
 * An iterative result set's Result macros, mounted over the manager tree through
 * `IterativeResultsSection`: absent while Property macros is off, one zone per component result
 * and member, a script drop links, a chat or unresolved drop is refused with its reason, unlink
 * writes `null`, and a retype away from component drops the macro while a re-pick keeps it.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { recipeResultKinds } from '../../src/ui/svelte/components/resultRows.js';
import { dispatchDrop } from '../helpers/dropPayloads.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
import { installMacroHooks } from '../helpers/macroHooksFake.js';
import { chooseSelectOption } from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const SECTION = 'src/ui/svelte/apps/manager/recipe/iterative/IterativeResultsSection.svelte';
const QUALITY = 'Macro.quality';
const CHAT = 'Macro.announce';
const RETIRED = 'Macro.retired';
const PACKED = 'Compendium.world.lab.quality';
const QUALITY_NAME = 'Quality from counters';
const PACKED_NAME = 'Packed quality';
const MACROS = new Map([
  [QUALITY, { uuid: QUALITY, name: QUALITY_NAME, type: 'script' }],
  [CHAT, { uuid: CHAT, name: 'Announce', type: 'chat' }],
  [PACKED, { uuid: PACKED, name: PACKED_NAME, type: 'script' }],
]);
const lookup = async (uuid) => MACROS.get(uuid) ?? null;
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
const [BAR, BLADE] = COMPONENTS.map((component) => component.name);
const MACRO = 'FABRICATE.Admin.Manager.Essence.Macro';
const NOT_SCRIPT = rendered(`${MACRO}.NotScript`);
const UNRESOLVED = rendered(`${MACRO}.Unresolved`);
const RESULT_MACROS = 'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros';
const copyOf = (key, data = null) => rendered(`${RESULT_MACROS}.${key}`, data);
const dropTitle = (item) => copyOf('DropTitle', { item });
const repeated = (item, row) => copyOf('Repeat', { item, row });
const keyedText = (key) => game.i18n.localize(key);
let restoreI18n;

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
      text: keyedText,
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
const statusOf = (id) =>
  zone(id).closest('.manager-iterative-result-macro-row').querySelector('[role="status"]');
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

/** A `fromUuid` whose every call waits until the test settles it, newest first unless `oldest`. */
function deferredLookup() {
  const calls = [];
  const fromUuid = (uuid) =>
    new Promise((resolve, reject) => {
      calls.push({ uuid, resolve, reject });
    });
  Object.assign(globalThis, { fromUuid });
  const take = (uuid, oldest) => {
    const match = (call) => call.uuid === uuid;
    const at = oldest ? calls.findIndex(match) : calls.findLastIndex(match);
    assert.ok(at >= 0, `a pending lookup of ${uuid}`);
    return calls.splice(at, 1)[0];
  };
  return {
    answer: async (uuid, doc, { oldest = false } = {}) => {
      take(uuid, oldest).resolve(doc);
      await settle();
    },
    fail: async (uuid) => {
      take(uuid, false).reject(new Error('offline'));
      await settle();
    },
  };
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
  restoreI18n = installKeyedI18n({ fillSlots: true });
});

beforeEach(() => {
  Object.assign(globalThis, { fromUuid: lookup });
});

afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
});

after(() => {
  restoreI18n();
  return disposeManagerSuite();
});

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
    assert.ok(mentions(block('g1').textContent, `${RESULT_MACROS}.Title`));
    assert.ok(mentions(block('g1').textContent, `${RESULT_MACROS}.Note`));
    assert.ok(zone('r1').classList.contains('is-linked'), 'the kept link reads linked');
    assert.ok(zone('r1').textContent.includes(QUALITY_NAME));
    assert.deepEqual(writes, [], 'turning it on writes nothing');
  });

  it('links a dropped script macro, keeping the set’s id, name, role and Produced when', async () => {
    const { writes } = await mountSection([
      set([{ id: 'r1', componentId: 'bar', quantity: 2 }], { role: 'failure' }),
    ]);
    assert.ok(!zone('r1').classList.contains('is-linked'), 'an empty zone');
    assert.ok(zone('r1').textContent.includes(dropTitle(BAR)));
    assert.ok(mentions(zone('r1').textContent, `${MACRO}.EmptyHint`));
    assert.ok(!mentions(zone('r1').textContent, `${MACRO}.ReplaceHint`));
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
    assert.ok(mentions(zone('r1').textContent, `${MACRO}.ReplaceHint`));
    assert.ok(!mentions(zone('r1').textContent, `${MACRO}.EmptyHint`));
    assert.equal(subline('r1'), copyOf('Linked', { item: BAR }));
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
    assert.equal(subline('r2'), copyOf('Missing', { item: BLADE }));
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

  it('titles a macro that no longer resolves as missing, with its uuid under it and how to relink', async () => {
    await mountSection([
      set([{ id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: RETIRED }]),
    ]);
    assert.equal(zone('r1').querySelector('strong')?.textContent.trim(), copyOf('MissingName'));
    assert.equal(
      zone('r1').querySelector('[data-item-drop-zone-uuid]')?.textContent.trim(),
      RETIRED
    );
    const hint = [...zone('r1').querySelectorAll('small')].map((line) => line.textContent.trim());
    assert.ok(hint.includes(copyOf('MissingHint')), hint.join(' | '));
    assert.ok(Boolean(zone('r1').querySelector('[data-iterative-result-macro-unlink]')));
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
    assert.ok(zone('r1').textContent.includes(dropTitle(repeated(BAR, 1))));
    assert.ok(zone('r2').textContent.includes(dropTitle(repeated(BAR, 2))));
    assert.ok(!block('g1').querySelector('[data-iterative-result-macros-empty]'));
    assert.equal(
      block('g3').querySelector('[data-iterative-result-macros-empty]').textContent.trim(),
      copyOf('Empty')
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
    assert.equal(subline('r1'), copyOf('Linked', { item: copyOf('Unnamed') }));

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

  it('holds a refusal in the row’s always-drawn live region, and names each unlink by its item', async () => {
    await mountSection([
      set([
        { id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: QUALITY },
        { id: 'r2', componentId: 'blade', quantity: 1 },
      ]),
    ]);
    assert.equal(statusOf('r2').getAttribute('aria-live'), 'polite');
    assert.equal(statusOf('r2').textContent.trim(), '', 'the region waits empty');
    await drop('r2', CHAT);
    assert.equal(statusOf('r2').textContent.trim(), NOT_SCRIPT, 'the refusal is announced there');
    assert.equal(
      zone('r1').querySelector('[data-iterative-result-macro-unlink]').getAttribute('aria-label'),
      copyOf('Unlink', { item: BAR })
    );
  });

  it('labels a missing component apart from an unnamed result, and hooks no id-less row', async () => {
    await mountSection([
      set([
        { id: 'r1', componentId: 'retired', quantity: 1 },
        { componentId: null, quantity: 1 },
        { id: 'r3', componentId: null, quantity: 1 },
      ]),
    ]);
    assert.ok(zone('r1').textContent.includes(dropTitle(copyOf('MissingComponent'))));
    assert.ok(zone('r3').textContent.includes(dropTitle(repeated(copyOf('Unnamed'), 3))));
    const zones = block('g1').querySelectorAll('[data-item-drop-zone="iterative-result-macro"]');
    assert.equal(zones.length, 3);
    assert.ok(zones[1].textContent.includes(dropTitle(repeated(copyOf('Unnamed'), 2))));
    assert.ok(!zones[1].hasAttribute('data-iterative-result-macro'), 'no empty identity hook');
  });

  it('links a dropped macro to its result by id after the set reorders, and drops nothing on a removed one', async () => {
    const lookups = deferredLookup();
    const r1 = { id: 'r1', componentId: 'bar', quantity: 1 };
    const r2 = { id: 'r2', componentId: 'blade', quantity: 1 };
    const { writes, live } = await mountSection([set([r1, r2])]);

    await drop('r2', QUALITY);
    live.set('groups', [set([r2, r1])]);
    await settle();
    await lookups.answer(QUALITY, MACROS.get(QUALITY));
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0][0].results, [{ ...r2, propertyMacroUuid: QUALITY }, r1]);
    assert.ok(zone('r2').textContent.includes(QUALITY_NAME), 'the drop’s name shows at once');

    await drop('r1', QUALITY);
    live.set('groups', [set([{ ...r2, propertyMacroUuid: QUALITY }])]);
    await settle();
    await lookups.answer(QUALITY, MACROS.get(QUALITY));
    assert.equal(writes.length, 1, 'a removed result receives nothing');
  });

  it('writes nothing for a drop that resolves after unmount', async () => {
    const lookups = deferredLookup();
    const { writes } = await mountSection([
      set([{ id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: RETIRED }]),
    ]);
    await drop('r1', QUALITY);
    unmount(mounted);
    mounted = null;
    await lookups.answer(QUALITY, MACROS.get(QUALITY));
    await lookups.answer(RETIRED, null);
    assert.deepEqual(writes, []);
  });

  it('ignores a name lookup left over from a relink, and reads a rejected lookup as missing', async () => {
    const lookups = deferredLookup();
    const { writes } = await mountSection([
      set([
        { id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: RETIRED },
        { id: 'r2', componentId: 'blade', quantity: 1, propertyMacroUuid: CHAT },
      ]),
    ]);
    await lookups.fail(CHAT);
    assert.equal(zone('r2').getAttribute('data-item-drop-state'), 'missing');

    await drop('r1', QUALITY);
    await lookups.answer(QUALITY, MACROS.get(QUALITY));
    await drop('r1', RETIRED);
    await lookups.answer(RETIRED, { uuid: RETIRED, name: 'Restored', type: 'script' });
    assert.equal(writes.at(-1)[0].results[0].propertyMacroUuid, RETIRED);

    // The lookup the first link started, answered last with the macro gone.
    await lookups.answer(RETIRED, null, { oldest: true });
    assert.ok(!zone('r1').hasAttribute('data-item-drop-state'), 'the stale answer is dropped');
    assert.match(zone('r1').textContent, /Restored/);
  });

  it('fetches no name again for an edit that keeps the same links', async () => {
    const asked = [];
    const fromUuid = (uuid) => {
      asked.push(uuid);
      return lookup(uuid);
    };
    Object.assign(globalThis, { fromUuid });
    const linked = { id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: QUALITY };
    const { live } = await mountSection([set([linked])]);
    assert.deepEqual(asked, [QUALITY]);
    live.set('groups', [set([{ ...linked, quantity: 4 }], { name: 'Brighter' })]);
    await settle();
    assert.deepEqual(asked, [QUALITY], 'a quantity or name edit refetches nothing');
  });

  it('shows a linked macro’s renamed name while it stays linked by uuid', async () => {
    const hooks = installMacroHooks();
    try {
      const linked = { id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: QUALITY };
      const { writes } = await mountSection([set([linked])]);
      assert.ok(zone('r1').textContent.includes(QUALITY_NAME));
      MACROS.set(QUALITY, { ...MACROS.get(QUALITY), name: 'Quality v2' });
      globalThis.Hooks.callAll('updateMacro', MACROS.get(QUALITY), { name: 'Quality v2' });
      await settle();
      assert.match(zone('r1').textContent, /Quality v2/);
      assert.deepEqual(writes, [], 'a rename writes nothing');

      MACROS.delete(QUALITY);
      globalThis.Hooks.callAll('deleteMacro', { uuid: QUALITY });
      await settle();
      assert.equal(zone('r1').getAttribute('data-item-drop-state'), 'missing');
      globalThis.Hooks.callAll('updateMacro', { uuid: QUALITY, name: 'Late' }, { name: 'Late' });
      await settle();
      assert.equal(zone('r1').getAttribute('data-item-drop-state'), 'missing', 'still missing');
    } finally {
      MACROS.set(QUALITY, { uuid: QUALITY, name: QUALITY_NAME, type: 'script' });
      hooks.restore();
    }
  });

  it('ignores a macro update that does not change the name', async () => {
    const hooks = installMacroHooks();
    try {
      const asked = [];
      Object.assign(globalThis, {
        fromUuid: (uuid) => {
          asked.push(uuid);
          return lookup(uuid);
        },
      });
      const linked = { id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: QUALITY };
      await mountSection([set([linked])]);
      assert.deepEqual(asked, [QUALITY]);
      globalThis.Hooks.callAll('updateMacro', MACROS.get(QUALITY), { flags: { a: 1 } });
      await settle();
      assert.deepEqual(asked, [QUALITY], 'no second read');
      assert.ok(zone('r1').textContent.includes(QUALITY_NAME));
    } finally {
      hooks.restore();
    }
  });

  it('drops a stale in-flight re-read when a newer rename resolves first', async () => {
    const hooks = installMacroHooks();
    try {
      const lookups = deferredLookup();
      const linked = { id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: QUALITY };
      await mountSection([set([linked])]);
      await lookups.answer(QUALITY, { uuid: QUALITY, name: 'First', type: 'script' });
      globalThis.Hooks.callAll('updateMacro', { uuid: QUALITY }, { name: 'Second' });
      globalThis.Hooks.callAll('updateMacro', { uuid: QUALITY }, { name: 'Third' });
      await lookups.answer(QUALITY, { uuid: QUALITY, name: 'Third', type: 'script' });
      await lookups.answer(QUALITY, { uuid: QUALITY, name: 'Second', type: 'script' });
      assert.match(zone('r1').textContent, /Third/);
      assert.doesNotMatch(zone('r1').textContent, /Second/);
    } finally {
      hooks.restore();
    }
  });

  it('removes its macro subscriptions on unmount, so a later rename writes nothing', async () => {
    const hooks = installMacroHooks();
    try {
      const linked = { id: 'r1', componentId: 'bar', quantity: 1, propertyMacroUuid: QUALITY };
      const { writes } = await mountSection([set([linked])]);
      assert.ok(hooks.live() > 0, 'subscribed while mounted');
      unmount(mounted);
      mounted = null;
      assert.equal(hooks.live(), 0, 'every subscription removed');
      globalThis.Hooks.callAll('updateMacro', MACROS.get(QUALITY), { name: 'Gone' });
      await settle();
      assert.deepEqual(writes, []);
    } finally {
      hooks.restore();
    }
  });

  it('refuses a payload with no uuid in the zone, and links a compendium payload', async () => {
    const { writes } = await mountSection([set([{ id: 'r1', componentId: 'bar', quantity: 1 }])]);
    dispatchDrop(zone('r1'), { type: 'Macro', uuid: null });
    await settle();
    assert.deepEqual(writes, []);
    assert.equal(statusOf('r1').textContent.trim(), '', 'the zone refuses it before any lookup');

    dispatchDrop(zone('r1'), { type: 'Macro', pack: 'world.lab', id: 'quality' });
    await settle();
    assert.equal(writes.at(-1)[0].results[0].propertyMacroUuid, PACKED);
    assert.ok(zone('r1').textContent.includes(PACKED_NAME));
  });

  it('clears a shown refusal when Property macros turns off and on', async () => {
    const { writes, live } = await mountSection([
      set([{ id: 'r1', componentId: 'bar', quantity: 1 }]),
    ]);
    await drop('r1', CHAT);
    assert.equal(statusOf('r1').textContent.trim(), NOT_SCRIPT);
    live.set('on', false);
    await settle();
    assert.ok(!block('g1'), 'the block and its refusal go');
    live.set('on', true);
    await settle();
    assert.equal(statusOf('r1').textContent.trim(), '');
    assert.deepEqual(writes, []);
  });

  it('drops a choice member’s macro when the member is retyped to currency', async () => {
    const group = {
      id: 'pick',
      alternatives: [
        { id: 'm1', componentId: 'bar', quantity: 1, propertyMacroUuid: QUALITY },
        { id: 'm2', componentId: 'blade', quantity: 1 },
      ],
    };
    const { writes } = await mountSection([set([group])]);
    chooseSelectOption(
      target,
      '[data-recipe-result-member] .fabricate-select-trigger[data-recipe-option-kind]',
      'currency'
    );
    await settle();
    const [first] = writes.at(-1)[0].results[0].alternatives;
    assert.equal(first.kind, 'currency');
    assert.ok(!('propertyMacroUuid' in first), 'the retype drops the macro');
    assert.ok(!zone('m1'), 'and its zone');
    assert.ok(Boolean(zone('m2')));
  });
});
