/**
 * GA106: the `1.39.0` routed tier ids migration, on real Foundry. The row stores the seeded world
 * as `1.38.0` left a Routed system: Scrape Ridge Moss in Routed mode, its sets named for the check's
 * tiers and listing none, one set named for no tier. The GM client is reloaded, so the module runs
 * the migration on boot. After it the Success set lists the Success tier's id, the other set lists
 * none and the console detail names it. The tier is then renamed in the stored check, as the
 * Checks Studio writes it, and the GM gathers: the Success set is awarded, matched by item id, and
 * the Journal states the target the roll needed and its margin, and the chat card names the
 * renamed tier in its result pill, with no reason. The
 * row closes the manager first and restores the whole stored config, deletes the gather's chat
 * card, then reloads. It walks after the upgrade rows, since each reload elects Hedgerow's mode.
 */

import { chatFactsOf } from './chatFactsProbe.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { journalFactsOf } from './journalFactsProbe.mjs';
import { MANAGER, closeApplication } from './nav.mjs';
import { expectFacts } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const BY_NAME_VERSION = '1.38.0';
const NOTICE_LABEL = '1.39.0 gathering routed tier ids';
const SUCCESS_TIER = 'ga106-success';
const SETS = { success: 'ga106-set-success', unmatched: 'ga106-set-bountiful' };

/** In-page: the stored settings the row changes, as stored, to put back. */
export function captureStored() {
  const read = (key) => JSON.parse(JSON.stringify(game.settings.get('fabricate', key) ?? null));
  return {
    migrationVersion: read('migrationVersion'),
    craftingSystems: read('craftingSystems'),
    gatheringConfig: read('gatheringConfig'),
    messageIds: game.messages.contents.map((message) => message.id),
  };
}

/** In-page: write back what {@link captureStored} read, the version last, and delete the chat
 * cards posted since. */
export async function restoreStored({ stored }) {
  const kept = new Set(stored.messageIds);
  const posted = game.messages.contents.filter((message) => !kept.has(message.id));
  await ChatMessage.deleteDocuments(posted.map((message) => message.id));
  await game.settings.set('fabricate', 'craftingSystems', stored.craftingSystems);
  await game.settings.set('fabricate', 'gatheringConfig', stored.gatheringConfig);
  await game.settings.set('fabricate', 'migrationVersion', stored.migrationVersion);
}

/**
 * In-page: store `systemId` as `1.38.0` left a Routed system that routed by name: a check whose
 * roll always lands its Success tier, the slice in Routed mode, and `taskId`'s sets named for the
 * tiers, listing none, beside one named for no tier, each set awarding its own component.
 * Answers `{ success, unmatched }`, the component each set awards.
 */
export async function storeByNameWorld({ systemId, taskId, version, tierId, sets }) {
  const systems = JSON.parse(JSON.stringify(game.settings.get('fabricate', 'craftingSystems')));
  const system = systems.find((entry) => entry.id === systemId);
  system.gatheringCraftingCheck = {
    ...system.gatheringCraftingCheck,
    enabled: true,
    routed: {
      type: 'relative',
      rollFormula: '1d1 + 30',
      dc: 12,
      relativeOutcomes: [
        { id: 'ga106-failure', name: 'Failure', success: false, dc: -100 },
        { id: tierId, name: 'Success', success: true, dc: 0 },
      ],
      fixedOutcomes: [],
    },
  };
  const config = JSON.parse(JSON.stringify(game.settings.get('fabricate', 'gatheringConfig')));
  const slice = config.systems[systemId];
  const task = slice.tasks.find((entry) => entry.id === taskId);
  const success = task.resultGroups[0].results[0].componentId;
  const unmatched = system.components.find((entry) => entry.id !== success).id;
  const set = (id, name, componentId) => ({
    id,
    name,
    results: [{ id: `${id}-result`, componentId, quantity: 1 }],
  });
  task.resultGroups = [
    set(sets.success, 'Success', success),
    set(sets.unmatched, 'Bountiful', unmatched),
  ];
  task.enabled = true;
  slice.resolutionMode = 'routed';
  await game.settings.set('fabricate', 'craftingSystems', systems);
  await game.settings.set('fabricate', 'gatheringConfig', config);
  await game.settings.set('fabricate', 'migrationVersion', version);
  return { success, unmatched };
}

/** In-page: each stored set of `taskId` in `systemId`, as `{ id, ids }`, and the stored version. */
export function storedSets({ systemId, taskId }) {
  const config = game.settings.get('fabricate', 'gatheringConfig');
  const task = config.systems?.[systemId]?.tasks?.find((entry) => entry.id === taskId);
  return {
    version: game.settings.get('fabricate', 'migrationVersion'),
    sets: (task?.resultGroups ?? []).map((group) => ({
      id: group.id,
      ids: [...(group.checkOutcomeIds ?? [])],
    })),
  };
}

/** In-page: rename `tierId` of `systemId`'s routed check, as the Checks Studio stores it. */
export async function renameTier({ systemId, tierId, name }) {
  const manager = game.fabricate.getCraftingSystemManager();
  const check = manager.getSystem(systemId).gatheringCraftingCheck;
  const routed = JSON.parse(JSON.stringify(check.routed));
  routed.relativeOutcomes = routed.relativeOutcomes.map((tier) =>
    tier.id === tierId ? { ...tier, name } : tier
  );
  await manager.updateSystem(systemId, { gatheringCraftingCheck: { ...check, routed } });
  return manager
    .getSystem(systemId)
    .gatheringCraftingCheck.routed.relativeOutcomes.find((tier) => tier.id === tierId)?.name;
}

/** In-page: start `taskId` as the GM's gatherer; answers the newest run's status and the ids of
 * the sets it awarded, matched by id, never by position. */
export async function gatherOnce({ actorId, environmentId, taskId }) {
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const seen = new Set(runs.getRunHistory(actor).map((record) => record.id));
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
  });
  const record = runs.getRunHistory(actor).find((entry) => !seen.has(entry.id)) ?? null;
  const effect = record?.executionJournal?.effects?.find((entry) => entry.effectId === 'results');
  const awarded = [...(effect?.receipt ?? record?.createdResults ?? [])];
  return {
    accepted: started?.accepted === true,
    code: started?.code ?? null,
    runId: record?.id ?? null,
    status: record?.status ?? null,
    outcome: record?.checkResult?.outcome ?? null,
    outcomeId: record?.checkResult?.data?.outcomeId ?? null,
    componentIds: awarded
      .map((entry) => String(entry?.componentId ?? ''))
      .toSorted((left, right) => left.localeCompare(right)),
  };
}

const routedTierIdsRow = {
  id: 'GA106',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    const stored = await c.gm.evaluate(captureStored);
    const after = async () => {
      await c.gm.evaluate(restoreStored, { stored });
      await c.reloadGm();
    };
    return restoring(c, after, async () => {
      const where = { systemId, taskId: TASK };
      const components = await c.gm.evaluate(storeByNameWorld, {
        ...where,
        version: BY_NAME_VERSION,
        tierId: SUCCESS_TIER,
        sets: SETS,
      });
      const before = await c.gm.evaluate(storedSets, where);
      const mark = c.gmConsole().length;
      await c.reloadGm();
      const details = c
        .gmConsole()
        .slice(mark)
        .filter((line) => line.includes(NOTICE_LABEL));
      await c.hideNotifications();
      const upgraded = await c.gm.evaluate(storedSets, where);
      const listed = Object.fromEntries(upgraded.sets.map((set) => [set.id, set.ids]));
      const renamed = await c.gm.evaluate(renameTier, {
        systemId,
        tierId: SUCCESS_TIER,
        name: 'Abundant',
      });
      const gathered = await c.gm.evaluate(gatherOnce, {
        actorId: c.ids.actorId,
        environmentId: SPEC.environmentId,
        taskId: TASK,
      });
      const journal = await c.gm.evaluate(journalFactsOf, {
        actorId: c.ids.actorId,
        runId: gathered.runId,
      });
      const card = await c.gm.evaluate(chatFactsOf, { messageIds: stored.messageIds });
      const note = expectFacts(
        { before, upgraded, details, renamed, gathered, journal, card },
        {
          'the world was stored at 1.38.0 with no set listing a tier':
            before.version === BY_NAME_VERSION && before.sets.every((set) => set.ids.length === 0),
          'the reload moved the stored version past it': upgraded.version !== BY_NAME_VERSION,
          'the Success set lists the Success tier':
            listed[SETS.success]?.join(',') === SUCCESS_TIER,
          'the set named for no tier lists none': listed[SETS.unmatched]?.length === 0,
          'the console detail names the unlisted set': details.some((line) =>
            line.includes('Bountiful')
          ),
          'the tier was renamed': renamed === 'Abundant',
          'the renamed tier awards the Success set alone, matched by id':
            gathered.accepted &&
            gathered.status === 'succeeded' &&
            gathered.outcomeId === SUCCESS_TIER &&
            components.success !== components.unmatched &&
            gathered.componentIds.join(',') === components.success,
          'the Journal states the target the roll needed and its margin, and no cause':
            Number.isFinite(journal.facts?.target) &&
            Number.isFinite(journal.facts?.margin) &&
            journal.facts?.cause === null,
          'the chat card names the renamed tier in its result pill, and no reason':
            card.found && !card.failed && card.outcome === 'Abundant' && card.reason === null,
          'and its text holds no "undefined" or unfilled slot': card.unfilled === false,
        },
        'a world routed by name, upgraded, then its tier renamed'
      );
      return { page: c.gm, root: '#sidebar', size: null, note };
    });
  },
};

export const ROUTED_TIER_ID_ROWS = Object.freeze([routedTierIdsRow]);
