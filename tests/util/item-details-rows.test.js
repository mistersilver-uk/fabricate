import assert from 'node:assert/strict';
import test from 'node:test';

import { itemDetailsKey } from '../../src/ui/presenters/itemDetailsKeys.js';
import {
  contextSection,
  ingredientDetailsKey,
  toolDetailsKey,
  useSource,
} from '../../src/ui/svelte/apps/crafting/itemDetailsContext.js';
import {
  mayOpenItemSheet,
  openItemSheet,
  resolveOpenableItem,
} from '../../src/ui/svelte/util/itemSheetAccess.js';
import { buildConsumptionPlan } from '../../src/ui/svelte/util/requirementSlots.js';

const KEY = 'FABRICATE.App.Crafting.ItemDetails.';

const setGlobal = (name, value) => Reflect.set(globalThis, name, value);

test('a key is built from its kind, ids and optional step prefix', () => {
  assert.equal(itemDetailsKey({ kind: 'result', id: 'r1' }), 'result:r1');
  assert.equal(itemDetailsKey({ kind: 'tool', id: 't1', stepId: 's2' }), 'step:s2:tool:t1');
  assert.equal(
    itemDetailsKey({ kind: 'ingredient', setId: 'set', id: 'g', optionIndex: 1, partIndex: 0 }),
    'ingredient:set:g:1:0'
  );
  assert.equal(
    itemDetailsKey({ kind: 'ingredient', setId: 'set', id: 'g', optionIndex: 2 }),
    'ingredient:set:g:2'
  );
});

test('plan rows carry the group, the consumed option and the All-of part their key names', () => {
  const craftability = {
    ingredientStates: [
      { groupId: 'a', name: 'Chalk', need: 1, have: 1, satisfied: true },
      {
        groupId: 'b',
        isAllOf: true,
        name: 'Both',
        need: 2,
        have: 2,
        parts: [{ name: 'Iron', need: 1, have: 1, satisfied: true }],
      },
      { groupId: 'c', name: 'Salt', need: 1, have: 1, satisfied: true, hasChoice: true },
    ],
    ingredientChoices: [{ kind: 'option', groupId: 'c', selectedOptionIndex: 2, options: [] }],
  };
  const rows = buildConsumptionPlan(craftability).rows;
  assert.deepEqual(
    rows.map((row) => ingredientDetailsKey(row, '', 'set')),
    ['ingredient:set:a:0', 'ingredient:set:b:0:0', 'ingredient:set:c:2']
  );
  assert.equal(ingredientDetailsKey(rows[0], 's1', 'set'), 'step:s1:ingredient:set:a:0');
  assert.equal(ingredientDetailsKey(rows[0]), '', 'a row with no set names no entry');
  assert.equal(ingredientDetailsKey({ name: 'carrier' }, '', 'set'), '', 'nor one with no group');
});

test('a Tool key comes from its tool id, and a state without one has none', () => {
  assert.equal(toolDetailsKey({ toolId: 't1' }), 'tool:t1');
  assert.equal(toolDetailsKey({ name: 'Anvil' }), '');
});

test('the context section reads the row, and a breakable Tool is not "not used up"', () => {
  const short = contextSection(useSource({ quantity: 3, owned: 1 }), null);
  assert.equal(short.head, `${KEY}SectionUse`);
  assert.equal(short.row.good, false);
  assert.ok(short.row.detail.includes(`${KEY}NeededMore`));
  const covered = contextSection(useSource({ quantity: 1, owned: 1 }), null);
  assert.ok(covered.row.detail.includes(`${KEY}NoneLeftAfter`));
  const breakable = contextSection({ kind: 'tool', available: true }, { breakable: true });
  assert.ok(breakable.row.detail.includes(`${KEY}ToolCanBreak`));
  const result = contextSection(
    { kind: 'result', tier: 'Masterwork', choice: true, amount: '×1' },
    null
  );
  assert.ok(result.row.name.includes(`${KEY}FromTier`));
  assert.ok(result.row.detail.includes(`${KEY}IfChosen`));
  assert.equal(contextSection(null, null), null);
  const plain = contextSection({ kind: 'result', tier: '', amount: '×1', noCheck: true }, null);
  assert.ok(plain.row.name.includes(`${KEY}FromCraft`), 'no check: crafting itself');
  const checked = contextSection({ kind: 'result', tier: '', amount: '×1' }, null);
  assert.ok(checked.row.name.includes(`${KEY}FromCheck`), 'a check: its success');
});

test('an Item resolves for the sheet only when found, permitted and carrying a sheet', async (t) => {
  const keep = { fromUuid: globalThis.fromUuid, game: globalThis.game };
  t.after(() => {
    setGlobal('fromUuid', keep.fromUuid);
    setGlobal('game', keep.game);
  });
  setGlobal('game', { user: { id: 'u' }, packs: new Map() });
  const doc = (permitted) => ({ sheet: {}, testUserPermission: () => permitted });

  setGlobal('fromUuid', async () => doc(true));
  assert.ok(await resolveOpenableItem('Item.a'));
  setGlobal('fromUuid', async () => doc(false));
  assert.equal(await resolveOpenableItem('Item.a'), null, 'no Observer access');
  setGlobal('fromUuid', async () => ({ testUserPermission: () => true, sheet: null }));
  assert.equal(await resolveOpenableItem('Item.a'), null, 'no sheet');
  setGlobal('fromUuid', async () => null);
  assert.equal(await resolveOpenableItem('Item.a'), null, 'gone');
  setGlobal('fromUuid', async () => {
    throw new Error('rejected');
  });
  assert.equal(await resolveOpenableItem('Item.a'), null, 'a rejected lookup is absence');
  assert.equal(await resolveOpenableItem(''), null);
});

test('a compendium Item is judged by its pack', async (t) => {
  const keep = { fromUuid: globalThis.fromUuid, game: globalThis.game };
  t.after(() => {
    setGlobal('fromUuid', keep.fromUuid);
    setGlobal('game', keep.game);
  });
  setGlobal('game', {
    user: {},
    packs: new Map([['pack.a', { testUserPermission: () => false }]]),
  });
  setGlobal('fromUuid', async () => ({
    pack: 'pack.a',
    sheet: {},
    testUserPermission: () => true,
  }));
  assert.equal(await resolveOpenableItem('Compendium.pack.a.Item.x'), null);
});

test('opening the sheet renders it forced', () => {
  const calls = [];
  openItemSheet({
    sheet: {
      render: (force) => {
        calls.push(force);
      },
    },
  });
  assert.deepEqual(calls, [true]);
  assert.doesNotThrow(() => openItemSheet(null));
});

test('the sheet rule reads the permission before the sheet, and a compendium Item its pack', () => {
  const reads = [];
  const doc = (permitted) => ({
    get sheet() {
      reads.push('sheet');
      return {};
    },
    testUserPermission: () => {
      reads.push('permission');
      return permitted;
    },
  });
  assert.equal(mayOpenItemSheet(doc(false), {}), false);
  assert.deepEqual(reads, ['permission'], 'a refused user never constructs the sheet');
  assert.equal(mayOpenItemSheet(doc(true), {}), true);
  const asked = [];
  const packed = {
    sheet: {},
    testUserPermission: () => true,
    compendium: {
      testUserPermission: (user, level) => {
        asked.push([user.id, level]);
        return false;
      },
    },
  };
  assert.equal(mayOpenItemSheet(packed, { id: 'u2' }), false, 'the pack decides');
  assert.deepEqual(asked, [['u2', 'OBSERVER']]);
  assert.equal(mayOpenItemSheet(null, {}), false);
});
