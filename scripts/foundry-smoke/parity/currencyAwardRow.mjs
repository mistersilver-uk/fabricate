/**
 * GA111: a gathering result set awards a currency, on real Foundry with dnd5e. Wildwood stores
 * d100 with a natural 1 failing the attempt, its currency on, and Scrape Ridge Moss holds a Failure
 * set of seven gold; the world's ladder leads with gold at `system.currency.gp`. The GM gathers
 * once on a natural 1. After a reload the run, found by its id, applied a credit effect of its own
 * after the Items, recording seven gold, and the actor holds seven more gold. The row closes the
 * manager, then puts back the system, the whole gathering config, the world's currency config, and
 * the actor's gold and runs.
 */

import { gpLadder, writeCurrencyConfig } from '../pageOps/iterativeForge.mjs';

import { gatherOnNatural1 } from './d100FailureAwardRow.mjs';
import { captureFailureCosts, chatLog, restoreFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { MANAGER, closeApplication } from './nav.mjs';
import { expectFacts } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const FAILURE_SET = 'parity-moss-gold';
const AMOUNT = 7;
const GP = Object.freeze({
  id: 'gp',
  label: 'Gold',
  abbreviation: 'gp',
  actorPath: 'system.currency.gp',
  contains: [],
});

/** In-page: the system's currency switch, the world's currency config and the actor's gold. */
export function captureCurrency({ systemId, actorId }) {
  const system = game.fabricate.getCraftingSystemManager().getSystem(systemId);
  return {
    requirements: foundry.utils.deepClone(system.requirements ?? {}),
    currency: foundry.utils.deepClone(game.settings.get('fabricate', 'currencyConfig') ?? {}),
    gold: Number(game.actors.get(actorId)?.system?.currency?.gp ?? 0),
  };
}

/**
 * In-page (GM): Wildwood stores d100 failing on a natural 1 under `perRecord`, with its currency
 * on, and `taskId` holds a Failure set crediting `amount` gold.
 */
export async function storeCurrencyFailureSet({ systemId, taskId, setId, amount }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const system = csm.getSystem(systemId);
  const check = foundry.utils.deepClone(system.gatheringCraftingCheck);
  await csm.updateSystem(systemId, {
    requirements: { ...system.requirements, currency: { enabled: true } },
    gatheringCraftingCheck: {
      ...check,
      enabled: true,
      d100: { ...check.d100, failureRule: 'natural1' },
      failureResultPolicy: 'perRecord',
    },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  const gold = { id: `${setId}-gold`, kind: 'currency', unit: 'gp', quantity: amount };
  const failure = { id: setId, name: 'Failure', role: 'failure', results: [gold] };
  slice.resolutionMode = 'd100';
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? { ...task, resultGroups: [...(task.resultGroups ?? []).filter((g) => !g.role), failure] }
      : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page: run `runId` as stored, its credit effect and the effect before it, and the gold held. */
export function creditFacts({ actorId, runId }) {
  const actor = game.actors.get(actorId);
  const run = game.fabricate.getGatheringRunManager().getRun(actor, runId) ?? null;
  const effects = run?.executionJournal?.effects ?? [];
  const index = effects.findIndex((effect) => effect.effectId === 'rewards');
  const credit = effects[index] ?? null;
  return {
    status: run?.status ?? null,
    kind: credit?.kind ?? null,
    phase: credit?.phase ?? null,
    before: effects[index - 1]?.effectId ?? null,
    credits: (credit?.receipt?.currencyCredits ?? []).map(
      (entry) => `${entry.amount} ${entry.unit}`
    ),
    gold: Number(actor?.system?.currency?.gp ?? 0),
  };
}

/** In-page: the system's currency switch and the actor's gold, as before the row. */
export async function restoreCurrency({ systemId, actorId, prior }) {
  await game.fabricate
    .getCraftingSystemManager()
    .updateSystem(systemId, { requirements: prior.requirements });
  await game.actors.get(actorId)?.update({ 'system.currency.gp': prior.gold });
}

const currencyAwardRow = {
  id: 'GA111',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const priorCurrency = await c.gm.evaluate(captureCurrency, where);
    const after = async () => {
      // An open manager keeps the system it read, and would save it over the one put back.
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const failed = [];
      const step = async (name, run) => {
        try {
          await run();
        } catch (error) {
          failed.push(`${name}: ${error?.message ?? error}`);
        }
      };
      await step('currency config', () => writeCurrencyConfig(c.gm, priorCurrency.currency));
      await step('currency', () =>
        c.gm.evaluate(restoreCurrency, { ...where, prior: priorCurrency })
      );
      failed.push(...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })));
      if (failed.length > 0) throw new Error(`GA111 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      await writeCurrencyConfig(c.gm, gpLadder(priorCurrency.currency, GP));
      await c.gm.evaluate(storeCurrencyFailureSet, {
        systemId,
        taskId: TASK,
        setId: FAILURE_SET,
        amount: AMOUNT,
      });
      const gathered = await c.gm.evaluate(gatherOnNatural1, {
        actorId,
        environmentId: SPEC.environmentId,
        taskId: TASK,
      });
      // What a fresh client reads from the stored actor and run, not the page's memory.
      await c.reloadGm();
      const facts = await c.gm.evaluate(creditFacts, { actorId, runId: gathered.runId });
      const note = expectFacts(
        { gathered, before: priorCurrency.gold, facts },
        {
          'the attempt is accepted and its run found by id': Boolean(
            gathered.accepted && gathered.runId
          ),
          'the run fails on the natural 1': facts.status === 'failed',
          'its credit is an effect of its own, after the Items':
            facts.kind === 'awardRewards' &&
            facts.phase === 'applied' &&
            facts.before === 'results',
          'the run records the credit': JSON.stringify(facts.credits) === JSON.stringify(['7 gp']),
          'the actor holds seven more gold': facts.gold === priorCurrency.gold + AMOUNT,
        },
        'a gathering Failure set crediting gold'
      );
      return chatLog(c, `Chat log: ${note}`);
    });
  },
};

export const CURRENCY_AWARD_ROWS = Object.freeze([currencyAwardRow]);
