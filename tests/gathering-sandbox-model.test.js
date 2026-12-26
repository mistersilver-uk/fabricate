/**
 * The Checks rail's gathering sandbox, as words: the system its roll reads holds the staged check,
 * the task and place choices follow the library, and a held engine attempt becomes the Outcome
 * preview's card, its fired note, its d100 drop rules and its "What happens" rows. Copy is asserted
 * by key.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  SANDBOX_ABSENT,
  TASK_ORDER_ABSENT,
} from '../src/ui/svelte/apps/manager/checks/checkOdds.js';
import { buildOddsModel } from '../src/ui/svelte/apps/manager/checks/checkPreviewModel.js';
import {
  sandboxChoices,
  sandboxOrder,
  sandboxReadout,
  sandboxRecord,
  sandboxRules,
  sandboxSystem,
} from '../src/ui/svelte/apps/manager/checks/gathering/gatheringSandboxModel.js';

import { installKeyedI18n, localized, mentions } from './helpers/localizedCopy.js';

const SANDBOX = 'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox';
let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => restoreI18n());

describe('sandboxSystem', () => {
  const saved = {
    enabled: true,
    simple: { rollFormula: '1d20' },
    routed: { rollFormula: '1d12' },
    d100: { failureRule: 'none' },
  };
  const system = { id: 'sys', name: 'Wild', gatheringCraftingCheck: saved };

  it('rolls the staged slots and switch, and keeps a slot nothing staged', () => {
    const staged = sandboxSystem(system, {
      active: false,
      simple: { rollFormula: '2d6' },
      failureCosts: { failureStamina: 'refund' },
    });
    const check = staged.gatheringCraftingCheck;
    assert.equal(staged.name, 'Wild');
    assert.equal(check.enabled, false);
    assert.deepEqual(check.simple, { rollFormula: '2d6' });
    assert.deepEqual(check.routed, saved.routed);
    assert.deepEqual(check.d100, saved.d100);
    assert.equal(check.failureStamina, 'refund');
    assert.equal(system.gatheringCraftingCheck, saved, 'the stored system is untouched');
  });
});

describe('sandboxChoices', () => {
  const task = (id, extra = {}) => ({ id, name: id.toUpperCase(), ...extra });
  const place = (id, taskIds, extra = {}) => ({
    id,
    name: `Place ${id}`,
    craftingSystemId: 'sys',
    enabled: true,
    compositionMode: 'manual',
    enabledTaskIds: taskIds,
    ...extra,
  });
  const tasks = [task('off', { enabled: false }), task('moss'), task('root')];
  const environments = [
    place('glade', ['moss', 'root']),
    place('cave', ['root']),
    place('shut', ['moss'], { enabled: false }),
    place('other', ['moss'], { craftingSystemId: 'elsewhere' }),
  ];

  it("offers the enabled tasks and the system's enabled places that hold the chosen one", () => {
    const first = sandboxChoices({ tasks, environments, systemId: 'sys' });
    assert.deepEqual(
      first.taskOptions.map((option) => option.value),
      ['moss', 'root']
    );
    assert.equal(first.task.id, 'moss', 'the first offered task');
    assert.deepEqual(
      first.placeOptions.map((option) => option.value),
      ['glade']
    );
    const root = sandboxChoices({
      tasks,
      environments,
      systemId: 'sys',
      taskId: 'root',
      environmentId: 'cave',
    });
    assert.deepEqual(
      root.placeOptions.map((option) => option.value),
      ['glade', 'cave']
    );
    assert.equal(root.place.id, 'cave');
    assert.equal(root.placeLine, '', 'the picker names the place, so no line repeats it');
    const one = sandboxChoices({ tasks, environments: environments.slice(0, 1), systemId: 'sys' });
    assert.equal(one.place.id, 'glade');
    assert.ok(mentions(one.placeLine, `${SANDBOX}.PlaceIn`), 'the one place, with no picker');
  });

  it('says no place applies when none holds the task, and offers nothing with no task', () => {
    const lone = sandboxChoices({ tasks: [task('lone')], environments, systemId: 'sys' });
    assert.equal(lone.place, null);
    assert.equal(lone.placeLine, localized(`${SANDBOX}.NoPlace`));
    const none = sandboxChoices({ tasks: [], environments, systemId: 'sys' });
    assert.equal(none.task, null);
    assert.deepEqual(none.placeOptions, []);
  });
});

describe('sandboxReadout', () => {
  const preview = { kind: 'simple', note: { kind: 'formula' }, hasFormula: false };
  const trigger = (id, extra = {}) => ({
    id,
    condition: { type: 'rollTotal', operator: '>=', value: 1 },
    outcome: 'none',
    ...extra,
  });
  const slot = { rollFormula: '1d20', checkBreakage: { triggers: [trigger('a'), trigger('b')] } };
  const attempt = (overrides = {}) => ({
    mode: 'simple',
    firedIds: [],
    outcome: { status: 'succeeded', checkResult: { events: [] }, resultGroups: [] },
    stamina: { enabled: false },
    node: { enabled: false },
    ...overrides,
  });
  const rowIds = (readout) => readout.rows.map((row) => row.id);

  it('holds no result before a roll, and never offers extra dice; d100 is ready to roll', () => {
    const waiting = sandboxReadout(null, {
      preview: { ...preview, additionalDice: { limit: 3 } },
      mode: 'simple',
      slot,
    });
    assert.equal(waiting.result, null);
    assert.equal(waiting.additionalDice, null, 'the attempt rolls no extra dice');
    const d100 = sandboxReadout(null, { preview, mode: 'd100', slot: {} });
    assert.equal(d100.kind, 'd100');
    assert.equal(d100.hasFormula, true);
    const unresolved = sandboxReadout(null, { preview: { resolved: false }, mode: 'd100' });
    assert.equal(unresolved.resolved, true, 'a d100 has no formula to leave unresolved');
  });

  it("states the first fired trigger and counts the rest, else keeps the preview's note", () => {
    const one = sandboxReadout(attempt({ firedIds: ['a'] }), { preview, mode: 'simple', slot });
    assert.equal(one.note.kind, 'fired');
    assert.equal(one.note.more, '');
    const two = sandboxReadout(attempt({ firedIds: ['b', 'a'] }), {
      preview,
      mode: 'simple',
      slot,
    });
    assert.equal(two.note.more, localized(`${SANDBOX}.MoreFiredOne`));
    const none = sandboxReadout(attempt(), { preview, mode: 'simple', slot });
    assert.equal(none.note, preview.note);
  });

  it('lists stamina and the node only where the system has them, and names a forced event', () => {
    const plain = sandboxReadout(attempt(), { preview, mode: 'simple', slot });
    assert.deepEqual(rowIds(plain), ['result', 'event']);
    assert.ok(mentions(plain.rows[1].meta, `${SANDBOX}.EventNoPlace`), 'no place, no events');
    const glade = { id: 'glade' };
    const quiet = sandboxReadout(attempt(), { preview, mode: 'simple', slot, place: glade });
    assert.ok(mentions(quiet.rows[1].meta, `${SANDBOX}.EventNone`));
    const drawn = sandboxReadout(
      attempt({ outcome: { status: 'succeeded', checkResult: { events: [{ id: 'rain' }] } } }),
      { preview, mode: 'simple', slot, place: glade, events: [{ id: 'rain', name: 'Rain' }] }
    );
    assert.ok(mentions(drawn.rows[1].meta, `${SANDBOX}.EventDrawn`));
    assert.ok(drawn.rows[1].meta.includes('Rain'));
    const full = sandboxReadout(
      attempt({
        stamina: { enabled: true, spent: 1, fromTriggers: -2 },
        node: { enabled: true, used: true },
        outcome: {
          status: 'failed',
          checkResult: { events: [{ id: 'wolves', forced: true }] },
          resultGroups: [],
        },
      }),
      {
        preview,
        mode: 'simple',
        slot,
        place: { id: 'glade' },
        events: [{ id: 'wolves', name: 'Wolf Pack' }],
      }
    );
    assert.deepEqual(rowIds(full), ['result', 'stamina', 'node', 'event']);
    const [result, stamina, node, event] = full.rows;
    assert.equal(result.tone, 'danger');
    assert.ok(mentions(result.meta, `${SANDBOX}.Nothing`));
    assert.ok(mentions(stamina.meta, `${SANDBOX}.SpentTriggered`));
    assert.ok(mentions(node.meta, `${SANDBOX}.NodeUsed`));
    assert.ok(mentions(event.meta, `${SANDBOX}.EventForced`));
    assert.ok(event.meta.includes('Wolf Pack'));
  });

  it("draws d100's face, its hits and each drop rule's chance, hit or missed", () => {
    const rows = [
      { id: 'r1', componentId: 'herb', finalDropRate: 62.4, dropped: true },
      { id: 'r2', componentId: 'root', name: 'Bitterroot', finalDropRate: 10, dropped: false },
    ];
    const rolled = (status, failedBy = null) =>
      sandboxReadout(
        attempt({
          mode: 'd100',
          outcome: { status, checkResult: { data: { d100Face: 37 }, itemRows: rows, failedBy } },
        }),
        { preview, mode: 'd100', slot: {}, components: [{ id: 'herb', name: 'Wild Herb' }] }
      );
    const hit = rolled('succeeded');
    assert.equal(hit.medallion.value, '37');
    const shown = (checkResult, part = 'medallion') =>
      sandboxReadout(attempt({ mode: 'd100', outcome: { status: 'succeeded', checkResult } }), {
        preview,
        mode: 'd100',
        slot: {},
      })[part];
    assert.equal(shown({ itemRows: rows, roll: 64 }).value, '64', 'the roll its rules shared');
    assert.equal(shown({ itemRows: [], roll: null }), null, 'nothing was rolled');
    assert.equal(hit.totalValue, 1);
    assert.equal(hit.card.tone, 'success');
    assert.ok(mentions(hit.card.title, `${SANDBOX}.DropsOne`));
    assert.deepEqual(
      hit.drops.map(({ hit: reached }) => reached),
      [true, false]
    );
    assert.ok(hit.drops[0].label.includes('Wild Herb') && hit.drops[0].label.includes('62'));
    assert.ok(hit.drops[1].label.includes('Bitterroot'));
    assert.equal(hit.note, null, 'no trigger fired');
    const missed = shown({ itemRows: [{ ...rows[1] }], roll: 64 }, 'card');
    assert.deepEqual([missed.tone, missed.icon], ['danger', 'fas fa-xmark'], 'no tick on a miss');
    const failed = rolled('failed', { rule: 'trigger' });
    assert.equal(failed.card.tone, 'danger');
    assert.ok(mentions(failed.card.title, `${SANDBOX}.Failed`));
    assert.ok(mentions(failed.card.detail, `${SANDBOX}.FailedByTrigger`));
  });

  it('draws a refusal as a card that says why, never as a roll still to come', () => {
    const preview = { kind: 'progressive', award: { awarded: 2 }, note: { kind: 'formula' } };
    const card = (result) => sandboxReadout(result, { preview, mode: 'routed', slot });
    const misrouted = card({ refusal: 'task-misconfigured-outcome', message: 'No Yield set' });
    assert.ok(misrouted.result, 'a held refusal is not the waiting state');
    assert.equal(misrouted.refusal, 'task-misconfigured-outcome');
    assert.equal(misrouted.card.band, 'refused');
    assert.equal(misrouted.card.detail, 'No Yield set', "the engine's own diagnostic");
    assert.ok(mentions(misrouted.card.title, `${SANDBOX}.Refused`));
    assert.deepEqual([misrouted.rows, misrouted.drops, misrouted.award], [[], [], null]);
    assert.equal(misrouted.resolved, true, "no note on the page's reading of the formula");
    assert.ok(mentions(card({ refusal: 'task' }).card.detail, `${SANDBOX}.RefusedTask`));
    assert.ok(mentions(card({ refusal: 'engine' }).card.detail, `${SANDBOX}.RefusedEngine`));
    assert.ok(mentions(card({ refusal: 'error' }).card.detail, `${SANDBOX}.RefusedUnknown`));
  });

  it("drops the route's own Progressive spend once the engine's attempt is held", () => {
    const preview = { kind: 'progressive', award: { awarded: 2 }, note: null };
    const held = sandboxReadout(attempt(), {
      preview: { ...preview, resolved: false },
      mode: 'progressive',
      slot,
    });
    assert.equal(held.award, null);
    assert.equal(held.resolved, true, "the engine's numbers, not the page's reading");
    const card = (outcome) =>
      sandboxReadout(attempt({ outcome }), {
        preview: { ...preview, card: { title: '2 of 3', detail: '4 left over', tone: 'success' } },
        mode: 'progressive',
        slot,
      }).card;
    const awarded = card({ status: 'succeeded', resultGroups: [{ id: 'a' }] });
    assert.ok(mentions(awarded.title, `${SANDBOX}.StagesOne`), "the engine's count");
    assert.deepEqual([awarded.tone, awarded.detail], ['success', '']);
    const none = card({ status: 'failed', resultGroups: [] });
    assert.ok(mentions(none.title, `${SANDBOX}.Nothing`));
    assert.equal(none.tone, 'danger');
  });
});

describe('sandboxRecord and sandboxOrder', () => {
  const slot = { dc: 12, tiers: [{ id: 'hard', name: 'Hard', dc: 18, successes: 3 }] };

  it("grades Simple and Routed at the chosen task's own difficulty", () => {
    const own = sandboxRecord(slot, { id: 't', name: 'Moss', dcOverride: 9 }, 'simple');
    assert.deepEqual([own.id, own.name, own.dc], ['task:t', 'Moss', 9]);
    const tiered = sandboxRecord(slot, { id: 't', checkTierId: 'hard' }, 'routed');
    assert.deepEqual([tiered.dc, tiered.successes], [18, 3]);
    assert.equal(sandboxRecord(slot, { id: 't' }, 'simple').dc, 12, "else the check's DC");
    assert.equal(sandboxRecord(slot, { id: 't' }, 'progressive'), null);
    assert.equal(sandboxRecord(slot, null, 'simple'), null);
  });

  it("orders a Progressive task by its first success set, at each component's difficulty", () => {
    const components = [
      { id: 'moss', difficulty: 4 },
      { id: 'root', difficulty: 9 },
      { id: 'bare' },
    ];
    const task = (results) => ({
      resultGroups: [
        { role: 'failure', results: [{ componentId: 'bare' }] },
        { role: 'success', results },
        { role: 'success', results: [{ componentId: 'moss' }] },
      ],
    });
    const order = sandboxOrder(
      task([{ componentId: 'root' }, { componentId: 'moss' }]),
      components
    );
    assert.deepEqual(order, { difficulties: [9, 4], fromTask: true });
    const gap = sandboxOrder(task([{ componentId: 'moss' }, { componentId: 'bare' }]), components);
    assert.deepEqual(gap.difficulties, [], 'a result with no difficulty leaves no order');
  });
});

describe('sandboxRules', () => {
  it('stages the drop modifier mode, and nothing when none is drafted', () => {
    assert.deepEqual(sandboxRules({ dropModifierMode: 'multiplicative' }), {
      dropModifierMode: 'multiplicative',
    });
    assert.equal(sandboxRules({}), null);
  });
});

describe("the odds panel's missing order", () => {
  const text = (_key, fallback) => fallback;
  const odds = (product, sandbox) =>
    buildOddsModel(
      {
        plan: { kind: 'progressive', evaluation: { direction: 'over', product } },
        enumeration: { enumerable: true, outcomes: [], faces: 20, combinations: 20 },
        sandbox,
      },
      text
    ).reason;

  it("names the chosen task's order for gathering, and the typed one elsewhere", () => {
    for (const product of ['total', 'count']) {
      assert.equal(odds(product, { difficulties: [], fromTask: true }), TASK_ORDER_ABSENT);
      assert.equal(odds(product, { difficulties: [] }), SANDBOX_ABSENT);
    }
  });
});
