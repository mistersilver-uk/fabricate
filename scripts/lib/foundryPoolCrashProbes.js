/**
 * Gathering effect recovery in real Foundry: the GM's page dies part-way through a targeted
 * start, before its pool writes, between its node and stamina writes, and after both but before the
 * journal records them, and the GM reloads and releases the claim the dead command left. Each recovery must spend the task's
 * stamina and node exactly once, commit the run as recovered, and change nothing when run again.
 * GA98: the page also dies while the start's `consume` effect is using up the bait the task
 * consumes, before its write and after it lands; recovery never settles that effect, so the run
 * is left `recoveryRequired` for the GM, the bait taken at most once, stamina and node untouched.
 * A companion of the Pool Write Key probes, which seed the world it reuses.
 */

import { waitForGameReady } from './foundrySessions.js';

/**
 * The crashes: the run-record write that never answers and whether it landed first, or, with
 * `atStamina`, the stamina write that follows it; and which pools were written before the page died.
 */
export const POOL_CRASHES = Object.freeze([
  { id: 'crash-before-pool', write: 1, landed: true, node: false, stamina: false },
  { id: 'crash-between-pools', write: 1, atStamina: true, node: true, stamina: false },
  { id: 'crash-after-pool', write: 2, landed: false, node: true, stamina: true },
]);

/** GA98: crashes inside `consume`, before and after its write lands, each with its own place. */
export const CONSUME_CRASHES = Object.freeze([
  { id: 'crash-before-consume', consume: true, landed: false },
  { id: 'crash-in-consume', consume: true, landed: true },
]);

/** The bait the consuming task holds the actor to: one of a stack of three per start. */
const BAIT = Object.freeze({ held: 3, taken: 1 });

/**
 * In page, as the GM: make the task consume one of the seeded item, give the actor a stack of
 * three, and start with the stack's first write hanging forever, after landing when `landed`.
 */
async function crashConsume({ actorId, environmentId, systemId, taskId, itemId, bait, landed }) {
  const { foundry, game } = globalThis;
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const task = config.systems[systemId].tasks.find((entry) => entry.id === taskId);
  const componentId = task.resultGroups[0].results[0].componentId;
  const match = { type: 'component', componentId };
  task.consumedRequirements = [{ options: [{ quantity: bait.taken, match }] }];
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const actor = game.actors.get(actorId);
  const data = { ...game.items.get(itemId).toObject(), system: { quantity: bait.held } };
  const [stack] = await actor.createEmbeddedDocuments('Item', [data]);
  const reached = new Promise((resolve) => {
    const original = stack.update;
    stack.update = async function crashing(...args) {
      if (landed) await original.apply(this, args);
      resolve(true);
      return new Promise(() => {});
    };
  });
  await game.fabricate.setSelectedGatheringActorId(actorId);
  void game.fabricate.startGatheringAttempt({ rememberedActorId: actorId, environmentId, taskId });
  const timeout = new Promise((resolve) => setTimeout(() => resolve(false), 30_000));
  return Promise.race([reached, timeout]);
}

/** In page, as the GM: the task consumes nothing again, so the other probes see it as seeded. */
async function unsetConsume({ systemId, taskId }) {
  const { foundry, game } = globalThis;
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const task = config.systems[systemId].tasks.find((entry) => entry.id === taskId);
  delete task.consumedRequirements;
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/**
 * In page, as the GM: start the attempt with the `write`th run-record write of the actor hanging
 * forever, after landing when `landed`, or with the first stamina write after it hanging unsent.
 * Resolves once the hang is reached; the start never does.
 */
async function crashStart({ actorId, environmentId, taskId, write, landed, atStamina }) {
  const { game } = globalThis;
  const actor = game.actors.get(actorId);
  let seen = 0;
  const reached = new Promise((resolve) => {
    const hang = (original) =>
      async function crashing(...args) {
        const written = JSON.stringify(args);
        if (written.includes('gatheringRuns')) seen += 1;
        const target = atStamina ? 'gatheringState' : 'gatheringRuns';
        if (!written.includes(target) || seen !== write) return original.apply(this, args);
        if (landed) await original.apply(this, args);
        resolve(true);
        return new Promise(() => {});
      };
    // `setFlag` writes through `update`, so hanging `update` alone counts each write once.
    actor.update = hang(actor.update);
  });
  await game.fabricate.setSelectedGatheringActorId(actorId);
  void game.fabricate.startGatheringAttempt({ rememberedActorId: actorId, environmentId, taskId });
  const timeout = new Promise((resolve) => setTimeout(() => resolve(false), 30_000));
  return Promise.race([reached, timeout]);
}

/** In page, as the reloaded GM: release the claim the dead command left, which runs recovery. */
async function releaseClaim() {
  const { game } = globalThis;
  const pages = game.journal.contents.flatMap((entry) => entry.pages?.contents ?? []);
  const claimId =
    pages.map((page) => page.getFlag?.('fabricate', 'journalRunClaimId')).find(Boolean) ?? null;
  if (!claimId) return { claimId, result: null };
  const result = await game.fabricate.reconcileJournalRunAuthority({
    claimId,
    disposition: 'reconciled',
  });
  return { claimId: Boolean(claimId), result: JSON.parse(JSON.stringify(result ?? null)) };
}

/** In page: the actor's run, its stamina and the place's node, as stored. */
function storedRun({ actorId, environmentId, systemId, taskId }) {
  const { game } = globalThis;
  const actor = game.actors.get(actorId);
  const runs = actor.getFlag('fabricate', 'gatheringRuns') ?? {};
  const run =
    [...Object.values(runs.active ?? {}), ...Object.values(runs.history ?? {})].find(
      (entry) => entry?.environmentId === environmentId
    ) ?? null;
  const journal = run?.executionJournal ?? null;
  const economy = journal?.effects?.find((effect) => effect.effectId === 'economy') ?? null;
  const consume = journal?.effects?.find((effect) => effect.effectId === 'consume') ?? null;
  const store = game.fabricate.getGatheringEnvironmentStore();
  const held = actor.items.contents.map((item) => Number(item.system?.quantity ?? 0));
  return {
    status: journal?.status ?? null,
    consume: consume?.phase ?? null,
    held,
    recovered: journal?.outcome?.recovered === true,
    economy: economy ? { phase: economy.phase, receipt: economy.receipt ?? null } : null,
    stamina: actor.getFlag('fabricate', 'gatheringState')?.stamina?.[systemId]?.current ?? null,
    node: store.get(environmentId)?.nodeRuntime?.[taskId]?.current ?? null,
  };
}

/** One crash, the GM's reload and two releases, observed after each step. */
async function runCrash({ page, seeded, spec, crash }) {
  const where = {
    actorId: seeded.actorIds[crash.id],
    environmentId: `pool-key-${crash.id}`,
    systemId: seeded.systemId,
    taskId: spec.taskId,
  };
  const reached = crash.consume
    ? await page.evaluate(crashConsume, {
        ...where,
        itemId: seeded.itemId,
        bait: BAIT,
        landed: crash.landed,
      })
    : await page.evaluate(crashStart, { ...where, ...crash });
  await page.reload();
  await waitForGameReady(page);
  const crashed = await page.evaluate(storedRun, where);
  const released = await page.evaluate(releaseClaim);
  const recovered = await page.evaluate(storedRun, where);
  const again = await page.evaluate(releaseClaim);
  const after = await page.evaluate(storedRun, where);
  if (crash.consume) await page.evaluate(unsetConsume, where);
  return { ...crash, reached, crashed, released, recovered, again, after };
}

/** Every crash in turn, each answering alone so the other still reports. */
export async function runPoolCrashProbes({ page, seeded, spec }) {
  const crashes = [];
  for (const crash of [...POOL_CRASHES, ...CONSUME_CRASHES]) {
    try {
      crashes.push(await runCrash({ page, seeded, spec, crash }));
    } catch (error) {
      crashes.push({ ...crash, error: String(error?.message ?? error) });
    }
  }
  return crashes;
}

/** The verdicts: each crash recovers once into a committed run, and a second pass moves nothing. */
export function poolCrashAssertions(crashes, spec) {
  const spent = { stamina: spec.max - spec.cost, node: spec.nodeMax - 1 };
  return crashes.flatMap((crash) => {
    if (crash.consume) return consumeCrashAssertions(crash, spec);
    const { crashed = {}, recovered = {}, after = {} } = crash;
    const left = {
      stamina: crash.stamina ? spent.stamina : spec.max,
      node: crash.node ? spent.node : null,
    };
    return [
      {
        id: `${crash.id}-leaves-the-start-applying`,
        passed:
          crash.reached === true &&
          crashed.status === 'planned' &&
          crashed.economy?.phase === 'applying' &&
          crashed.stamina === left.stamina &&
          crashed.node === left.node,
        detail: { want: left, crashed },
      },
      {
        id: `${crash.id}-recovers-once-on-reload`,
        passed:
          crash.reached === true &&
          crash.released?.result?.success === true &&
          recovered.status === 'committed' &&
          recovered.recovered === true &&
          recovered.stamina === spent.stamina &&
          recovered.node === spent.node &&
          recovered.economy?.receipt?.stamina?.charged === spec.cost,
        detail: { want: spent, ...crash },
      },
      {
        id: `${crash.id}-second-release-moves-nothing`,
        passed:
          after.status === 'committed' &&
          after.stamina === spent.stamina &&
          after.node === spent.node,
        detail: { again: crash.again, after },
      },
    ];
  });
}

/** GA98's verdicts: the bait is taken once if its write landed, and the run is left for the GM. */
function consumeCrashAssertions(crash, spec) {
  const { crashed = {}, recovered = {}, after = {} } = crash;
  const left = [crash.landed ? BAIT.held - BAIT.taken : BAIT.held];
  // A pool the start never charged: full, or not yet seeded.
  const untouched = (stamina) => stamina === null || stamina === spec.max;
  return [
    {
      id: `GA98-${crash.id}-leaves-consume-applying-with-the-bait-taken-at-most-once`,
      passed:
        crash.reached === true &&
        crashed.status === 'planned' &&
        crashed.consume === 'applying' &&
        JSON.stringify(crashed.held) === JSON.stringify(left) &&
        untouched(crashed.stamina),
      detail: { want: left, crashed },
    },
    {
      id: `GA98-${crash.id}-recovery-flags-the-run-for-the-gm-and-spends-nothing-more`,
      passed:
        crash.released?.result?.success === true &&
        recovered.status === 'recoveryRequired' &&
        after.status === 'recoveryRequired' &&
        JSON.stringify(after.held) === JSON.stringify(left) &&
        untouched(after.stamina) &&
        after.node === null,
      detail: { recovered, after },
    },
  ];
}
