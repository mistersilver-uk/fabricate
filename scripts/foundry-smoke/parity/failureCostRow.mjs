/**
 * GA65: a real failed attempt under a stored failure cost policy. Wildwood stores Simple, a check
 * no roll can pass, half the stamina on a failure and no node spent; Scrape Ridge Moss costs 4
 * stamina and takes a node at the start. The GM gathers once for the actor: the run fails, the
 * pool ends 2 lower, the evidence nets 2 and the node count is as before; the frame is the chat log.
 * Everything the row writes is put back after its record.
 */

import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { restoreGatheringMode } from './gatheringSeed.mjs';
import { expectFacts } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const COST = 4;
const POOL = 10;
const NODES = 3;

/** In-page: store the policy, Simple's failing check, the economy and the task's costs; answers
 * what it replaced, for `restoreFailureCosts`. */
export async function storeFailureCosts({ systemId, taskId, cost, pool, nodes }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const system = csm.getSystem(systemId);
  const prior = { check: system.gatheringCraftingCheck, features: system.features };
  const config = game.settings.get('fabricate', 'gatheringConfig');
  prior.task = config.systems[systemId].tasks.find((task) => task.id === taskId);
  await csm.updateSystem(systemId, {
    features: { ...system.features, chatOutput: true },
    gatheringCraftingCheck: {
      ...prior.check,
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
  return prior;
}

/** In-page: the check, features and task as `prior` holds them, and the actor's pool removed. */
export async function restoreFailureCosts({ systemId, actorId, prior }) {
  const csm = game.fabricate.getCraftingSystemManager();
  await csm.updateSystem(systemId, {
    features: prior.features,
    gatheringCraftingCheck: prior.check,
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  delete slice.economy;
  slice.tasks = slice.tasks.map((task) => (task.id === prior.task.id ? prior.task : task));
  await game.settings.set('fabricate', 'gatheringConfig', config);
  await game.actors.get(actorId)?.update({
    [`flags.fabricate.gatheringState.stamina.-=${systemId}`]: null,
  });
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
  return {
    accepted: started?.accepted === true,
    status: record?.status ?? null,
    stamina: record?.economyEvidence?.stamina ?? null,
    before,
    after: { pool: pool() ?? null, node: node() },
  };
}

/** The GM's chat sidebar on its newest card. */
async function chatLog(c, note) {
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
    let prior = null;
    const after = async () => {
      if (prior) await c.gm.evaluate(restoreFailureCosts, { ...where, prior });
      await restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    };
    return restoring(c, after, async () => {
      prior = await c.gm.evaluate(storeFailureCosts, {
        ...where,
        cost: COST,
        pool: POOL,
        nodes: NODES,
      });
      const facts = await c.gm.evaluate(failOnce, {
        ...where,
        environmentId: SPEC.environmentId,
        nodes: NODES,
      });
      const net =
        (Number(facts.stamina?.charged) || 0) - (Number(facts.stamina?.refundedAmount) || 0);
      const halfCost = Math.ceil(COST / 2);
      const note = expectFacts(
        facts,
        {
          'the attempt is accepted and fails': facts.accepted && facts.status === 'failed',
          'the evidence charges the full cost and nets half of it, rounded up':
            facts.stamina?.charged === COST && net === halfCost,
          'the pool, seeded full, ends lower by the net cost only':
            facts.after.pool === POOL - halfCost,
          'the node count is as it was': facts.after.node === facts.before.node,
        },
        'a failed attempt under half stamina and no node spent'
      );
      return chatLog(c, `Chat log: ${note}`);
    });
  },
};

export const FAILURE_COST_ROWS = Object.freeze([failedAttemptRow]);
