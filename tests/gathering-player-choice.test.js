/**
 * A gathering choice as the player meets it: the task card draws it as one group under crafting's
 * captions, its members named and its draw never shown; a blind place lists no group; the task
 * carries the run that still owes a pick; the chat card says a pick is owed; and the Journal offers
 * a finished gathering run's owed choice as a crafting run's, on an opaque run's own row too.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { withRunCredits } from '../src/systems/gatheringRunCredits.js';
import { buildGatheringChatContent } from '../src/ui/presenters/GatheringChatCard.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';

import {
  ENVIRONMENT_ID,
  PLAYER,
  SENTINEL,
  holds,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const CAPTIONS = Object.freeze({
  'playerChooses:anyOne': 'FABRICATE.App.Crafting.Io.GroupPlayerAnyOne',
  'playerChooses:upTo': 'FABRICATE.App.Crafting.Io.GroupPlayerUpTo',
  'rolled:anyOne': 'FABRICATE.App.Crafting.Io.GroupRolledAnyOne',
  'rolled:upTo': 'FABRICATE.App.Crafting.Io.GroupRolledUpTo',
});
const RANGES = [4271, 4272, 4273, 4274];
const SELECTION = '9d97';

/** A choice of the two named components, drawn as `chooser` and `awardStrategy` say. */
const choice = (chooser = 'rolled', awardStrategy = 'upTo') => ({
  id: 'cg',
  chooser,
  awardStrategy,
  awardCountFormula: '1d2',
  withReplacement: true,
  selectionFormula: SELECTION,
  alternatives: [
    { id: 'm1', componentId: 'herb', quantity: 1, selectionRange: { from: 4271, to: 4272 } },
    { id: 'm2', componentId: 'ash', quantity: 2, selectionRange: { from: 4273, to: 4274 } },
  ],
});

/** The sentinel task with `group` in its Success set, or in its Failure set. */
function taskWith(group, { failure = false } = {}) {
  const task = sentinelTask();
  task.resultGroups[failure ? 1 : 0].results.push(group);
  return task;
}

/** A world whose components carry names, so a member reads by its own. */
async function namedWorld(options) {
  const world = await playerWorld(options);
  world.system.components.splice(
    0,
    Infinity,
    { id: 'herb', name: 'Herb' },
    { id: 'ash', name: 'Ash' }
  );
  return world;
}

async function clearRow(task, options = {}) {
  const world = await namedWorld({
    mode: 'simple-on',
    selectionMode: 'targeted',
    tasks: [task],
    ...options,
  });
  const payload = await playerPayload(world, PLAYER, [SENTINEL.task]);
  const row = payload.listing.environments[0].tasks.find((entry) => entry.id === SENTINEL.task);
  return { row, world, text: JSON.stringify(payload) };
}

const groupsOf = (yields) => (yields ?? []).filter((entry) => entry.kind === 'group');

test('a choice in a Success set reaches the player as one group, members named', async () => {
  const { row } = await clearRow(taskWith(choice()));
  const [group] = groupsOf(row.outcomes.success);
  assert.equal(group?.id, 'cg');
  assert.equal(group.detail, 'Herb · Ash');
  assert.equal(group.icon, 'fa-solid fa-layer-group');
  assert.equal('quantity' in group, false, 'a group shows no amount of its own');
});

test("a group's caption says who chooses and how many, by crafting's captions", async () => {
  for (const [shape, key] of Object.entries(CAPTIONS)) {
    const [chooser, strategy] = shape.split(':');
    const { row } = await clearRow(taskWith(choice(chooser, strategy)));
    assert.equal(groupsOf(row.outcomes.success)[0]?.name, key, shape);
  }
});

test("a group's draw never reaches the player: no range, selection roll or repeats", async () => {
  const { text } = await clearRow(taskWith(choice()));
  for (const range of RANGES) assert.equal(holds(text, range), false, `range ${range}`);
  assert.equal(holds(text, SELECTION), false, 'the selection roll');
  assert.equal(holds(text, 'withReplacement'), false, 'repeats');
});

test('a choice in the Failure set is drawn the same way', async () => {
  const { row } = await clearRow(taskWith(choice('playerChooses', 'anyOne'), { failure: true }));
  const [group] = groupsOf(row.outcomes.failure);
  assert.equal(group?.name, CAPTIONS['playerChooses:anyOne']);
  assert.equal(group.detail, 'Herb · Ash');
});

test('a blind place lists no group on a task the character has found', async () => {
  const world = await namedWorld({ mode: 'simple-on', tasks: [taskWith(choice())] });
  await world.service.revealTask(world.actor, {
    environmentId: ENVIRONMENT_ID,
    taskId: SENTINEL.task,
  });
  const payload = await playerPayload(world, PLAYER, [SENTINEL.task]);
  const place = payload.listing.environments[0];
  const [row] = place.discoveredTasks;
  assert.equal(row?.id, SENTINEL.task, 'the found task is listed');
  assert.equal(groupsOf(row.outcomes?.success).length, 0);
  assert.equal(groupsOf(row.outcomes?.failure).length, 0);
  const text = JSON.stringify(payload);
  assert.equal(holds(text, 'Ash'), false, 'no member is named');
  for (const range of RANGES) assert.equal(holds(text, range), false, `range ${range}`);
});

const owed = (overrides = {}) => ({
  id: 'run-owed',
  taskId: SENTINEL.task,
  environmentId: ENVIRONMENT_ID,
  status: 'succeeded',
  pendingAwardChoices: [{ choiceId: 'cg', count: 1, alternatives: [{ id: 'm1' }, { id: 'm2' }] }],
  ...overrides,
});

async function rowOwing(runs) {
  const { row } = await clearRow(sentinelTask(), {
    runManager: { getRunHistory: () => runs, getActiveRuns: () => [], invalidateCache: () => {} },
  });
  return row;
}

test('a task carries the run of it here that still owes a pick, until the pick is made', async () => {
  assert.deepEqual((await rowOwing([owed()])).awardPending, { runIds: ['run-owed'] });
  const newer = owed({ id: 'run-newer' });
  assert.deepEqual(
    (await rowOwing([newer, owed()])).awardPending,
    { runIds: ['run-newer', 'run-owed'] },
    'every owing run, newest first'
  );
  const settled = owed({
    pendingAwardChoices: [{ ...owed().pendingAwardChoices[0], settledAt: 5, outcome: 'awarded' }],
  });
  assert.equal('awardPending' in (await rowOwing([settled])), false, 'a settled pick clears it');
  assert.equal('awardPending' in (await rowOwing([owed({ environmentId: 'elsewhere' })])), false);
  assert.equal(
    'awardPending' in (await rowOwing([owed({ taskId: 'blind' })])),
    false,
    'an opaque run names no task, so it marks none'
  );
});

test('the chat card lists a pick still owed among the awards', () => {
  const card = (model) => buildGatheringChatContent({ status: 'succeeded', ...model });
  const owes = card({ awardPending: true });
  assert.equal(owes.includes('data-reward-kind="awardChoice"'), true);
  assert.equal(owes.includes('FABRICATE.Chat.AwardChoicePending'), true);
  assert.equal(owes.includes('FABRICATE.Chat.GatherNothing'), false, 'a pick owed is not nothing');
  assert.equal(card({}).includes('data-reward-kind="awardChoice"'), false);
});

const OWNER = { id: 'actor-1', uuid: 'Actor.actor-1', name: 'Akra', isOwner: true };
const VIEWER = { id: 'user-1', isGM: false };
const TASK = { id: 'task-1', name: 'Forage', resolutionMode: 'straight', toolIds: [] };
const FINISHED = Object.freeze({
  id: 'run-1',
  craftingSystemId: 'sys-1',
  environmentId: 'env-1',
  taskId: 'task-1',
  userId: 'user-1',
  status: 'succeeded',
  lifecycleVersion: 1,
  runRevision: 0,
  pendingAwardChoices: [
    {
      choiceId: 'cg',
      resultGroupId: 'g',
      awardStrategy: 'anyOne',
      count: 1,
      alternatives: [
        { id: 'm1', kind: 'component', componentId: 'herb', quantity: 1 },
        { id: 'm2', kind: 'component', componentId: 'ash', quantity: 2 },
      ],
    },
  ],
});

function journal(run, { actor = OWNER, asked = [] } = {}) {
  const listing = new RunJournalBuilder({
    gatheringRunSource: { getActiveRuns: () => [], getRunHistory: () => [run] },
    getGatheringTask: () => TASK,
    getAwardChoiceClaimability: ({ runType }) => {
      asked.push(runType);
      return () => null;
    },
    localize: (key) => key,
    nowWorldTime: () => 200,
  }).buildListing({ actor, viewer: VIEWER });
  return listing;
}

test("a finished gathering run that owes a pick is listed as active and offers crafting's face", () => {
  const asked = [];
  const listing = journal(FINISHED, { asked });
  const [run] = listing.activeRuns;
  assert.equal(run?.id, 'run-1');
  assert.equal(listing.history.length, 0, 'not in Finished while the pick is owed');
  assert.equal(run.awardChoicePending, true);
  assert.equal(run.awardChoices.length, 1);
  assert.deepEqual(
    run.awardChoices[0].alternatives.map((entry) => entry.id),
    ['m1', 'm2']
  );
  assert.equal(run.actions.chooseAward, true);
  assert.deepEqual(asked, ['gathering'], "claimability is gathering's settle, asked by run type");
});

test("an opaque run's owed pick sits on the owner's own row with its options, and nobody else's", () => {
  const opaque = {
    ...FINISHED,
    taskId: 'blind',
    checkResult: { blind: true, status: 'succeeded' },
  };
  const [run] = journal(opaque).activeRuns;
  assert.equal(run?.names.title === TASK.name, false, 'the run still names no task');
  assert.equal(run.awardChoicePending, true);
  assert.equal(run.awardChoices[0].alternatives.length, 2, 'its options are named there');
  const stranger = { ...OWNER, isOwner: false, testUserPermission: () => false };
  const [seen] = journal(opaque, { actor: stranger }).activeRuns;
  assert.equal(seen.awardChoices.length, 0, 'a viewer not entitled reads no option');
  assert.equal(seen.actions.chooseAward, false);
});

test('once settled, the run moves to Finished and reads what was picked', () => {
  const picked = {
    actorUuid: 'Actor.actor-1',
    itemUuid: 'Item.ash',
    name: 'Ash',
    img: '',
    quantity: 2,
  };
  const settled = {
    ...FINISHED,
    // The attempt's own receipt held nothing; the run's own list holds what the pick created.
    executionJournal: {
      status: 'committed',
      effects: [
        { effectId: 'results', kind: 'createGatheredResults', phase: 'applied', receipt: [] },
      ],
    },
    historySettlement: { awards: 'complete' },
    createdResults: [picked],
    pendingAwardChoices: [
      { ...FINISHED.pendingAwardChoices[0], picks: ['m2'], settledAt: 9, outcome: 'awarded' },
    ],
  };
  const listing = journal(settled);
  assert.equal(listing.activeRuns.length, 0);
  const [run] = listing.history;
  assert.equal(run?.awardChoicePending, false);
  assert.equal(run.createdResultsRecorded, true);
  assert.equal(JSON.stringify(run).includes('"Ash"'), true, 'the record names the picked item');

  // An opaque run's record states no award, its pick included.
  const blind = { checkResult: { blind: true, status: 'succeeded' }, taskId: 'blind' };
  const [opaque] = journal({ ...settled, ...blind }).history;
  assert.equal(opaque?.id, 'run-1');
  assert.deepEqual(opaque.createdResults ?? [], []);
  assert.equal(JSON.stringify(opaque).includes('Item.ash'), false, 'the pick is not listed');
});

test("a record's own list adds only its settled picks to the attempt's receipt", () => {
  const ore = { itemUuid: 'Item.ore', quantity: 2 };
  const pick = { itemUuid: 'Item.ash', quantity: 2 };
  const credit = { resultId: 'cg', unit: 'gp', amount: 3 };
  const awarded = { pendingAwardChoices: [{ choiceId: 'cg', settledAt: 1, outcome: 'awarded' }] };
  const read = (items, run) =>
    withRunCredits(items, { ...awarded, ...run }).map((entry) => entry.itemUuid);
  assert.deepEqual(read([ore], { createdResults: [pick] }), ['Item.ore', 'Item.ash']);
  // The attempt and the pick each stacked 1 onto the same Item: the record lists both.
  const one = { itemUuid: 'Item.ore', quantity: 1 };
  assert.deepEqual(read([one], { createdResults: [one] }), ['Item.ore', 'Item.ore']);
  assert.deepEqual(read([], { createdResults: [pick] }), ['Item.ash']);
  const unsettled = { createdResults: [pick], pendingAwardChoices: [] };
  assert.deepEqual(read([ore], unsettled), ['Item.ore'], 'a run that picked nothing adds nothing');
  const settledAs = (outcome) => ({ choiceId: 'cg', settledAt: 1, outcome });
  const forfeited = { createdResults: [pick], pendingAwardChoices: [settledAs('forfeited')] };
  assert.deepEqual(read([ore], forfeited), ['Item.ore'], 'a forfeit adds nothing');
  const mixed = {
    createdResults: [pick],
    pendingAwardChoices: [settledAs('forfeited'), settledAs('awarded')],
  };
  assert.deepEqual(read([ore], mixed), ['Item.ore', 'Item.ash'], 'only the awarded pick');
  assert.deepEqual(withRunCredits([], { currencyCredits: [credit] }).currencyCredits, [credit]);
});

test('a gathering run that drew no pick projects exactly as before, with no award fields', () => {
  const { pendingAwardChoices: _drawn, ...plain } = FINISHED;
  const [run] = journal(plain).history;
  assert.equal(run?.id, 'run-1');
  assert.equal('awardChoices' in run, false);
  assert.equal('awardChoicePending' in run, false);
});
