/**
 * GA140 to GA145: a gathering result set's choice group on real Foundry, over Wildwood and Scrape
 * Ridge Moss in Mossback Glade, each seeded through the stored config, since no editor control adds
 * a group yet. Each check always passes, and the group's members are the system's first two
 * components, one and two of them.
 *
 * - GA140: Simple, a rolled any-one group whose selection always reads 2 awards the second member
 *   alone, and the run records that draw, read after a reload.
 * - GA141: Simple, the player's group stays pending; the gatherer's owner settles it with the
 *   Journal's `chooseAward` from the player's client, the pick stacking on the Item the attempt
 *   made, and a second request for the settled choice awards nothing.
 * - GA142: Routed, a rolled group whose selection reads 1 draws a gold member, credited once.
 * - GA143, which holds GA144: the player starts the opaque blind place Moss Hollow, which draws the
 *   two-hour task; nothing of the group is on its run while it waits, and once the clock passes
 *   and the player finishes it in the Journal, the run names the two members on the player's
 *   client, and holds no rolled draw.
 * - GA145: d100, a Failure set's rolled group awards the first member on a natural 1.
 *
 * Each row captures the systems, the gathering config, the version, the chat log and the Items
 * the attempts add to, and puts them back with the manager closed; GA142 also the currency and
 * GA143 the clock and the places.
 */

import { gpLadder, writeCurrencyConfig } from '../pageOps/iterativeForge.mjs';

import { gatherOnce, putPlaces, runIds, storedPlaces } from './biomeCheckTermRow.mjs';
import { createBlindPlace } from './blindGatheringRow.mjs';
import { captureCurrency, creditFacts, restoreCurrency } from './currencyAwardRow.mjs';
import { gatherOnNatural1, heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { restoreClock } from './economyRows.mjs';
import { chatLog } from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { closeApplication, MANAGER, openPlayerApp, PLAYER_APP } from './nav.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { finishInJournal } from './upgradeRows.mjs';

const TASK = 'parity-gather-moss';
const GROUP = 'parity-choice';
const MEMBERS = Object.freeze(['parity-choice-first', 'parity-choice-second']);
const GOLD = 5;
const TWO_HOURS = 7200;
const GP = Object.freeze({
  id: 'gp',
  label: 'Gold',
  abbreviation: 'gp',
  actorPath: 'system.currency.gp',
  contains: [],
});
const BLIND = Object.freeze({ id: 'parity-blind-moss', name: 'Moss Hollow', taskIds: [TASK] });
const BLIND_CARD = `${PLAYER_APP} .gathering-env-card[data-environment-id="${BLIND.id}"]`;
const PROMPT_SUBMIT = `${PLAYER_APP} [data-roll-prompt] button[type="submit"]`;

/**
 * In-page (GM): store `systemId` in `mode` with a check that always passes, and `taskId`'s one set
 * holding `fixed` of the second component beside a group over the first two, rolled through
 * `formula` or else the player's, with `gold` as its first member. d100 stores it as a Failure set
 * read on a natural 1. The group is `groupId` and its members `memberIds`. Answers the two
 * components' names.
 */
export async function storeChoiceWorld({ systemId, taskId, groupId, memberIds, ...world }) {
  const { mode, formula, fixed, gold, hours } = world;
  const systems = foundry.utils.deepClone(game.settings.get('fabricate', 'craftingSystems'));
  const system = systems.find((entry) => entry.id === systemId);
  const [first, second] = system.components;
  const own = { rollFormula: '1d1 + 19', dc: 10, thresholdMode: 'meet', dcScope: 'task' };
  const tiers = [
    { id: 'parity-tier-yield', name: 'Yield', success: true, dc: 0 },
    { id: 'parity-tier-ruin', name: 'Ruined', success: false, dc: -10 },
  ];
  const check = system.gatheringCraftingCheck ?? {};
  system.gatheringCraftingCheck = {
    ...check,
    enabled: true,
    simple: own,
    routed: { ...own, type: 'relative', relativeOutcomes: tiers },
    d100: { ...check.d100, failureRule: 'natural1' },
    failureResultPolicy: 'perRecord',
  };
  if (gold) system.requirements = { ...system.requirements, currency: { enabled: true } };
  const member = (component, index) => ({
    id: memberIds[index],
    componentId: component.id,
    quantity: index + 1,
    ...(formula && { selectionRange: { from: index + 1, to: index + 1 } }),
  });
  const members = [first, second].map((component, index) => member(component, index));
  if (gold) members[0] = { ...members[0], kind: 'currency', unit: 'gp', quantity: gold };
  const group = {
    id: groupId,
    alternatives: members,
    ...(formula && { chooser: 'rolled', selectionFormula: formula }),
  };
  const results = [
    ...(fixed ? [{ id: `${taskId}-kept`, componentId: second.id, quantity: fixed }] : []),
    group,
  ];
  const set = {
    id: `${taskId}-found`,
    name: mode === 'routed' ? 'Yield' : '',
    ...(mode === 'routed' && { checkOutcomeIds: ['parity-tier-yield'] }),
    ...(mode === 'd100' && { name: 'Failure', role: 'failure' }),
    results,
  };
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.resolutionMode = mode;
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          enabled: true,
          resultGroups: mode === 'd100' ? [...(task.resultGroups ?? []), set] : [set],
          timeRequirement: { minutes: 0, hours, days: 0, months: 0, years: 0 },
        }
      : task
  );
  await game.settings.set('fabricate', 'craftingSystems', systems);
  await game.settings.set('fabricate', 'gatheringConfig', config);
  return [first.name, second.name];
}

/** In-page: `runId` as `actorId`'s run manager reads it on this client, its choice fields named. */
export function choiceFacts({ actorId, runId }) {
  const runs = game.fabricate.getGatheringRunManager();
  const actor = game.actors.get(actorId);
  runs.invalidateCache?.(actor);
  const run = runs.getRun(actor, runId) ?? null;
  const owed = run?.pendingAwardChoices ?? [];
  return {
    status: run?.status ?? null,
    revision: run?.runRevision ?? null,
    drawn: (run?.groupAwards ?? []).flatMap((award) =>
      (award.selections ?? []).map((selection) => selection.alternativeId)
    ),
    owed: owed.map((choice) => (choice.alternatives ?? []).map((member) => member.id)),
    settled: owed.map((choice) => choice.outcome ?? null),
  };
}

/** In-page: the actor's Items named `names`, each `[name, quantity]`, sorted. */
export function heldByName({ actorId, names }) {
  return game.actors
    .get(actorId)
    .items.filter((item) => names.includes(item.name))
    .map((item) => [item.name, Number(item.system?.quantity ?? 0)])
    .sort(([left, low], [right, high]) => left.localeCompare(right) || low - high);
}

/** In-page (player): `chooseAward` of `picks` for the group on `runId`, under `requestId`. */
export async function chooseOnClient({ actorId, runId, picks, requestId }) {
  const actor = game.actors.get(actorId);
  const run = game.fabricate.getGatheringRunManager().getRun(actor, runId);
  const reply = await game.fabricate.executeJournalRunCommand(
    {
      actorUuid: actor.uuid,
      runType: 'gathering',
      runId,
      expectedRevision: run?.runRevision ?? 0,
      action: 'chooseAward',
      requestId,
      payload: { choiceId: 'parity-choice', picks },
    },
    { interactive: false }
  );
  return { success: reply?.success === true, reason: reply?.reason ?? reply?.code ?? null };
}

/** In-page (player): which of `secrets` the stored run `runId` holds on the actor. */
export function runHolds({ actorId, runId, secrets }) {
  const runs = game.fabricate.getGatheringRunManager();
  const actor = game.actors.get(actorId);
  runs.invalidateCache?.(actor);
  const stored = JSON.stringify(runs.getRun(actor, runId) ?? {});
  return secrets.filter((secret) => stored.includes(secret));
}

/** A total of the Items named `name` in a `heldByName` answer. */
const total = (held, name) =>
  held.filter(([held]) => held === name).reduce((sum, [, count]) => sum + count, 0);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

/**
 * A choice row: `world` is what `storeChoiceWorld` stores, and `act(c, where, names)` gathers and
 * answers `{ facts, checks, what }`. The row puts back the stored world, the Items of both names
 * and, through `keep`, whatever else it changes.
 */
const choiceRow = (id, world, act, keep = async () => async () => {}) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, environmentId: SPEC.environmentId, taskId: TASK };
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    const stored = await c.gm.evaluate(captureStored);
    const restoreMore = await keep(c, where);
    const names = await c.gm.evaluate(storeChoiceWorld, {
      ...where,
      groupId: GROUP,
      memberIds: MEMBERS,
      hours: 0,
      ...world,
    });
    const held = await Promise.all(
      names.map((name) => c.gm.evaluate(heldItems, { actorId, name }))
    );
    const after = async () => {
      const failed = [];
      const step = async (name, run) => {
        try {
          await run();
        } catch (error) {
          failed.push(`${name}: ${error?.message ?? error}`);
        }
      };
      await step('player app', () =>
        c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) })
      );
      for (const [index, name] of names.entries()) {
        await step(name, () =>
          c.gm.evaluate(restoreHeldItems, { actorId, name, held: held[index] })
        );
      }
      await step('more', restoreMore);
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      await step('stored', () => c.gm.evaluate(restoreStored, { stored }));
      await c.reloadGm();
      if (failed.length > 0) throw new Error(`${id} could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const { facts, checks, what } = await act(c, where, names);
      return chatLog(c, `Chat log: ${expectFacts(facts, checks, what)}`);
    });
  },
});

/** Gather once as the GM; after a reload, the run as stored and the Items held. */
async function gatherAndRead(c, where, names, gather = gatherOnce) {
  const before = await c.gm.evaluate(heldByName, { actorId: where.actorId, names });
  const gathered = await c.gm.evaluate(gather, where);
  await c.reloadGm();
  const run = await c.gm.evaluate(choiceFacts, { actorId: where.actorId, runId: gathered.runId });
  const held = await c.gm.evaluate(heldByName, { actorId: where.actorId, names });
  return { gathered, run, before, held };
}

const rolledRow = choiceRow(
  'GA140',
  { mode: 'simple', formula: '2' },
  async (c, where, [first, second]) => {
    const facts = await gatherAndRead(c, where, [first, second]);
    const { gathered, run, before, held } = facts;
    return {
      facts,
      what: 'a rolled choice group in a Simple set',
      checks: {
        'the attempt succeeds': gathered.accepted && run.status === 'succeeded',
        'the run records the one draw the roll read': same(run.drawn, [MEMBERS[1]]),
        'and owes no pick': run.owed.length === 0,
        'the drawn member is awarded at its amount':
          total(held, second) === total(before, second) + 2,
        'the member not drawn is not': total(held, first) === total(before, first),
      },
    };
  }
);

const pickRow = choiceRow(
  'GA141',
  { mode: 'simple', fixed: 1 },
  async (c, where, [first, second]) => {
    const { actorId } = where;
    const gathered = await gatherAndRead(c, where, [first, second]);
    const runId = gathered.gathered.runId;
    await c.reloadPlayer();
    await openPlayerApp(c.player, actorId, 'journal');
    await expectState(c.player, `${PLAYER_APP} [data-journal-state]`, 'the Journal');
    const pick = { actorId, runId, picks: [MEMBERS[1]] };
    const chosen = await c.player.evaluate(chooseOnClient, { ...pick, requestId: 'parity-pick' });
    const settled = await c.gm.evaluate(heldByName, { actorId, names: [first, second] });
    const again = await c.player.evaluate(chooseOnClient, { ...pick, requestId: 'parity-again' });
    const run = await c.gm.evaluate(choiceFacts, { actorId, runId });
    const held = await c.gm.evaluate(heldByName, { actorId, names: [first, second] });
    const facts = { ...gathered, chosen, settled, again, after: run, held };
    const items = (list) => list.filter(([name]) => name === second).length;
    return {
      facts,
      what: "a player's choice settled by the gatherer's owner",
      checks: {
        'the attempt succeeds and owes the pick':
          gathered.run.status === 'succeeded' && same(gathered.run.owed, [MEMBERS]),
        'the attempt awards its fixed result alone':
          total(gathered.held, second) === total(gathered.before, second) + 1 &&
          total(gathered.held, first) === total(gathered.before, first),
        "the owner's pick is accepted": chosen.success,
        'it stacks on the Item the attempt made':
          total(settled, second) === total(gathered.held, second) + 2 &&
          items(settled) === items(gathered.held),
        'the run records it awarded': same(run.settled, ['awarded']),
        'a second request is refused and awards nothing': !again.success && same(held, settled),
      },
    };
  }
);

const routedGoldRow = choiceRow(
  'GA142',
  { mode: 'routed', formula: '1', gold: GOLD },
  async (c, where, [, second]) => {
    const facts = await gatherAndRead(c, where, [second]);
    const credit = await c.gm.evaluate(creditFacts, {
      actorId: where.actorId,
      runId: facts.gathered.runId,
    });
    const { gathered, run, before, held } = facts;
    return {
      facts: { ...facts, credit },
      what: 'a Routed group drawing a gold member',
      checks: {
        'the attempt lands Yield': gathered.accepted && run.status === 'succeeded',
        'the run records the gold member drawn': same(run.drawn, [MEMBERS[0]]),
        'its credit is one applied rewards effect':
          credit.kind === 'awardRewards' &&
          credit.phase === 'applied' &&
          same(credit.credits, [`${GOLD} gp`]),
        'the member not drawn is not awarded': same(held, before),
      },
    };
  },
  async (c, where) => {
    const prior = await c.gm.evaluate(captureCurrency, where);
    await writeCurrencyConfig(c.gm, gpLadder(prior.currency, GP));
    return async () => {
      await writeCurrencyConfig(c.gm, prior.currency);
      await c.gm.evaluate(restoreCurrency, { ...where, prior });
    };
  }
);

/** The player starts the blind place, which draws the task, submitting a roll prompt if one shows;
 *  answers the run it made. */
async function startBlind(c, where) {
  const { actorId } = where;
  const seen = await c.gm.evaluate(runIds, { actorId });
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, actorId, 'gathering');
  await expectState(c.player, BLIND_CARD, 'the blind place');
  await c.player.locator(BLIND_CARD).first().click();
  await c.player.locator(`${PLAYER_APP} [data-gathering-blind-attempt]`).first().click();
  const prompted = await c.player
    .locator(PROMPT_SUBMIT)
    .first()
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (prompted) await c.player.locator(PROMPT_SUBMIT).first().click();
  const blindRun = { actorId, seen, environmentId: BLIND.id };
  await c.gm.waitForFunction(newRunAt, blindRun, { timeout: 30_000 });
  return c.gm.evaluate(newRunAt, blindRun);
}

/** In-page (GM): `actorId`'s newest run at `environmentId` not in `seen`, waiting or finished, as
 *  `{ id, status }`. Runs that already wait elsewhere are never read. */
export function newRunAt({ actorId, seen, environmentId }) {
  const runs = game.fabricate.getGatheringRunManager();
  const actor = game.actors.get(actorId);
  const known = new Set(seen);
  const run = [...runs.getActiveRuns(actor), ...runs.getRunHistory(actor)].find(
    (entry) => entry.environmentId === environmentId && !known.has(entry.id)
  );
  return run ? { id: run.id, status: run.status } : null;
}

const opaqueTimedRow = choiceRow(
  'GA143',
  { mode: 'simple', hours: 2 },
  async (c, where) => {
    const { actorId } = where;
    await c.gm.evaluate(createBlindPlace, {
      systemId: where.systemId,
      place: { ...BLIND, events: [] },
    });
    const started = await startBlind(c, where);
    const secrets = [...MEMBERS, GROUP];
    const waiting = await c.player.evaluate(runHolds, { actorId, runId: started.id, secrets });
    const waitingRun = await c.player.evaluate(choiceFacts, { actorId, runId: started.id });
    await c.gm.evaluate((seconds) => game.time.advance(seconds), TWO_HOURS);
    await finishInJournal(c, started.id);
    await c.reloadPlayer();
    const run = await c.player.evaluate(choiceFacts, { actorId, runId: started.id });
    const facts = { started, waiting, waitingRun, run };
    return {
      facts,
      what: "an opaque blind place's timed choice",
      checks: {
        'the player starts the blind place and its run waits': started.status === 'waitingTime',
        'nothing of the group is on its run while it waits':
          waiting.length === 0 && waitingRun.owed.length === 0,
        'once finished, the run names its two members to the player':
          run.status === 'succeeded' && same(run.owed, [MEMBERS]),
        'and holds no draw': run.drawn.length === 0,
      },
    };
  },
  async (c) => {
    const places = await c.gm.evaluate(storedPlaces);
    const worldTime = await c.gm.evaluate(() => game.time.worldTime);
    return async () => {
      await c.gm.evaluate(restoreClock, { worldTime });
      await c.gm.evaluate(putPlaces, { places });
    };
  }
);

const failureRow = choiceRow(
  'GA145',
  { mode: 'd100', formula: '1' },
  async (c, where, [first, second]) => {
    const facts = await gatherAndRead(c, where, [first, second], gatherOnNatural1);
    const { gathered, run, before, held } = facts;
    return {
      facts,
      what: "a d100 Failure set's rolled choice group",
      checks: {
        'the attempt fails on the natural 1': gathered.accepted && run.status === 'failed',
        'the run records the first member drawn': same(run.drawn, [MEMBERS[0]]),
        'it is awarded, and the other member is not':
          total(held, first) === total(before, first) + 1 &&
          total(held, second) === total(before, second),
      },
    };
  }
);

export const CHOICE_AWARD_ROWS = Object.freeze([
  rolledRow,
  pickRow,
  routedGoldRow,
  opaqueTimedRow,
  failureRow,
]);
