/**
 * GA65: a real failed attempt under a stored failure cost policy. Wildwood stores Simple, a check
 * no roll can pass, half the stamina on a failure and no node spent; Scrape Ridge Moss costs 4
 * stamina and takes a node at the start. The GM gathers once for the actor: the run fails, the
 * pool ends 2 lower, the evidence nets 2 and the node count is as before, and the Journal says the
 * run spent 2 stamina and no node and failed its check, and its chat card names the check as its
 * reason, says nothing was brought back and lists nothing consumed; the frame is the chat log.
 * Before any write the row takes detached copies of all it can change, and its `after` puts every one
 * back and deletes the chat card the attempt posted, even when a write throws part way.
 */

import { chatFactsOf } from './chatFactsProbe.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { causeNamesNoTrigger, journalFactsOf } from './journalFactsProbe.mjs';
import { expectFacts } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const COST = 4;
const POOL = 10;
const NODES = 3;

/** In-page: detached copies of everything the row can change, taken before any write. */
export function captureFailureCosts({ systemId, actorId }) {
  const clone = (value) => (value === undefined ? null : foundry.utils.deepClone(value));
  const system = game.fabricate.getCraftingSystemManager().getSystem(systemId);
  const actor = game.actors.get(actorId);
  return {
    check: clone(system.gatheringCraftingCheck),
    features: clone(system.features),
    config: clone(game.settings.get('fabricate', 'gatheringConfig')),
    environments: clone(game.settings.get('fabricate', 'gatheringEnvironments')),
    state: clone(actor?.getFlag('fabricate', 'gatheringState')),
    runs: clone(actor?.getFlag('fabricate', 'gatheringRuns')),
    selectedActorId: game.fabricate.getSelectedGatheringActorId?.() ?? null,
    messageIds: game.messages.contents.map((message) => message.id),
  };
}

/** In-page: store the policy, Simple's failing check, the economy and the task's costs. */
export async function storeFailureCosts({ systemId, taskId, cost, pool, nodes }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const system = csm.getSystem(systemId);
  const config = game.settings.get('fabricate', 'gatheringConfig');
  await csm.updateSystem(systemId, {
    features: { ...system.features, chatOutput: true },
    gatheringCraftingCheck: {
      ...foundry.utils.deepClone(system.gatheringCraftingCheck),
      enabled: true,
      simple: { rollFormula: '1d20', dc: 99, thresholdMode: 'meet' },
      failureStamina: 'half',
      failureDepletesNode: false,
    },
  });
  const update = foundry.utils.deepClone(config);
  const slice = update.systems[systemId];
  slice.resolutionMode = 'simple';
  slice.economy = {
    stamina: { enabled: true, max: String(pool), start: String(pool) },
    nodes: { enabled: true },
  };
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          staminaCost: cost,
          nodes: {
            enabled: true,
            max: nodes,
            depletionTiming: 'onStart',
            respawn: { policy: 'manual' },
          },
        }
      : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', update);
}

/** In-page: everything `prior` holds put back, each step tried whatever an earlier one did, and
 * every chat card posted since the capture deleted; answers the steps that threw. */
export async function restoreFailureCosts({ systemId, actorId, prior }) {
  const failed = [];
  const step = async (name, run) => {
    try {
      await run();
    } catch (error) {
      failed.push(`${name}: ${error?.message ?? error}`);
    }
  };
  const actor = game.actors.get(actorId);
  const flag = async (key, value) => {
    await actor?.unsetFlag('fabricate', key);
    if (value !== null) await actor?.setFlag('fabricate', key, value);
  };
  await step('check', () =>
    game.fabricate.getCraftingSystemManager().updateSystem(systemId, {
      features: prior.features,
      gatheringCraftingCheck: prior.check,
    })
  );
  await step('config', () => game.settings.set('fabricate', 'gatheringConfig', prior.config));
  await step('environments', () =>
    game.settings.set('fabricate', 'gatheringEnvironments', prior.environments)
  );
  await step('state', () => flag('gatheringState', prior.state));
  await step('runs', () => flag('gatheringRuns', prior.runs));
  await step('actor', () => game.fabricate.setSelectedGatheringActorId(prior.selectedActorId));
  const kept = new Set(prior.messageIds);
  const posted = game.messages.contents.filter((message) => !kept.has(message.id));
  await step('chat', () => ChatMessage.deleteDocuments(posted.map((message) => message.id)));
  return failed;
}

/** In-page: gather `taskId` once for `actorId`; answers the pool and node count before and after,
 * the new run's status and its stamina evidence. */
export async function failOnce({ systemId, actorId, environmentId, taskId, nodes }) {
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const environments = game.fabricate.getGatheringEnvironmentStore();
  const pool = () => actor.getFlag('fabricate', 'gatheringState')?.stamina?.[systemId]?.current;
  const node = () => environments.get(environmentId)?.nodeRuntime?.[taskId]?.current ?? nodes;
  const seen = new Set(runs.getRunHistory(actor).map((record) => record.id));
  const before = { pool: pool() ?? null, node: node() };
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
  });
  const record = runs.getRunHistory(actor).find((entry) => !seen.has(entry.id)) ?? null;
  const receipt = (kind) =>
    [...(record?.executionJournal?.effects ?? [])].find(
      (effect) => effect?.kind === kind && effect.phase === 'applied'
    )?.receipt ?? null;
  return {
    accepted: started?.accepted === true,
    // A refusal's code, so a row can tell why a start did not go ahead.
    code: started?.blockedReasons?.[0]?.code ?? started?.code ?? null,
    runId: record?.id ?? null,
    status: record?.status ?? null,
    // The amounts are the journal's receipts; a stored run's evidence keeps only the listing's.
    stamina: {
      charged: receipt('commitGatheringEconomy')?.stamina?.charged ?? null,
      refundedAmount: receipt('refundGatheringStamina')?.refundedAmount ?? null,
    },
    before,
    after: { pool: pool() ?? null, node: node() },
  };
}

/** The GM's chat sidebar on its newest card. */
export async function chatLog(c, note) {
  await c.gm.evaluate(async () => {
    await ui.sidebar.expand?.();
    ui.sidebar.changeTab?.('chat', 'primary');
    const log = document.querySelector('#chat .chat-scroll, #chat-log, #chat .chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  });
  await c.gm.waitForTimeout(800);
  return { page: c.gm, root: '#sidebar', size: null, note };
}

const failedAttemptRow = {
  id: 'GA65',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, actorId: c.ids.actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const after = async () => {
      const failed = await c.gm.evaluate(restoreFailureCosts, { ...where, prior });
      if (failed.length > 0) throw new Error(`GA65 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      await c.gm.evaluate(storeFailureCosts, { ...where, cost: COST, pool: POOL, nodes: NODES });
      const facts = await c.gm.evaluate(failOnce, {
        ...where,
        environmentId: SPEC.environmentId,
        nodes: NODES,
      });
      const net =
        (Number(facts.stamina.charged) || 0) - (Number(facts.stamina.refundedAmount) || 0);
      const halfCost = Math.ceil(COST / 2);
      const journal = await c.gm.evaluate(journalFactsOf, {
        actorId: c.ids.actorId,
        runId: facts.runId,
      });
      const card = await c.gm.evaluate(chatFactsOf, { messageIds: prior.messageIds });
      const note = expectFacts(
        { ...facts, journal, card },
        {
          'the attempt is accepted and fails': facts.accepted && facts.status === 'failed',
          'the evidence charges the full cost and nets half of it, rounded up':
            facts.stamina.charged === COST && net === halfCost,
          'the pool, seeded full, ends lower by the net cost only':
            facts.after.pool === POOL - halfCost,
          'the node count is as it was': facts.after.node === facts.before.node,
          'the Journal says it spent the net stamina and no node, the node having come back':
            journal.facts?.stamina === halfCost && journal.facts?.node === null,
          'the Journal names the check as its cause, and nothing more':
            journal.facts?.cause === 'check' && causeNamesNoTrigger(journal.facts),
          'its chat card names the check as its reason and says nothing was brought back':
            card.found && card.failed && card.reason === 'check' && card.nothingBack,
          'and lists nothing consumed, as the task uses nothing up': card.consumed.length === 0,
          'and its text holds no "undefined" or unfilled slot': card.unfilled === false,
        },
        'a failed attempt under half stamina and no node spent'
      );
      return chatLog(c, `Chat log: ${note}`);
    });
  },
};

export const FAILURE_COST_ROWS = Object.freeze([failedAttemptRow]);
