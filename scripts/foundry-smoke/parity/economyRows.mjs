/**
 * The Economy tab's Resource nodes card in a real world: GA75 switches nodes on and makes the
 * defaults refill, GA76 makes them add dice, each read back from the world setting; GA78 lets
 * world time pass over a pool in Mossback Glade under three rules. Each row restores the world
 * clock, Wildwood's slice and the glade's pools afterwards, also when it fails.
 */

import { gatheringSection, M, restoring, seeded, shown, SPEC } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { storedSlice, storeGatheringSlices } from './gatheringWrites.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const CARD = `${M} #manager-gathering-settings-panel-economy [data-economy-nodes-card]`;
const SWITCH = `${CARD} [data-economy-nodes-switch]`;
const DICE = `${CARD} [data-gathering-task-node-amount]`;
const TASK = 'parity-gather-root';
const DAY = 86_400;

/** The clock, Wildwood's slice and the glade's pools as they were, and the step that puts them
 * back; the clock first, so pools it moves are then put back too. */
async function keeping(c) {
  const { systemId } = await seeded(c);
  const worldTime = await c.gm.evaluate(() => game.time.worldTime);
  const slice = await c.gm.evaluate(storedSlice, { systemId });
  const runtime = await c.gm.evaluate(gladeRuntime, { environmentId: SPEC.environmentId });
  const after = async () => {
    await c.gm.evaluate(restoreClock, { worldTime });
    await c.gm.evaluate(storeGatheringSlices, { slices: { [systemId]: slice } });
    await c.gm.evaluate(storeGladeRuntime, { environmentId: SPEC.environmentId, runtime });
  };
  return { systemId, after };
}

/** Pick `value` in the select whose trigger carries `hook`, inside the card. */
async function choose(page, hook, value) {
  await page.locator(`${CARD} [${hook}]`).first().click();
  await page.locator(`[data-popover-option="${value}"]`).first().click({ timeout: 10_000 });
}

/** Open Wildwood's Economy tab. */
async function openEconomy(c, systemId) {
  await gatheringSection(c, { id: systemId, name: GATHERING_SYSTEM }, 'settings');
  await c.gm.locator(`${M} #manager-gathering-settings-tab-economy`).first().click();
  await expectState(c.gm, SWITCH, 'the Resource nodes switch');
}

/** Wildwood's Economy tab with resource nodes on and the defaults over world time. */
async function economyTab(c, systemId) {
  await openEconomy(c, systemId);
  if ((await c.gm.locator(SWITCH).first().getAttribute('aria-checked')) !== 'true') {
    await c.gm.locator(SWITCH).first().click();
  }
  await expectState(c.gm, `${CARD} [data-economy-node-defaults]`, 'the defaults for a new pool');
  await choose(c.gm, 'data-gathering-task-node-respawn', 'overTime');
}

/** In-page: the stored node block of `systemId`'s economy. */
export function storedNodes({ systemId }) {
  return game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.economy?.nodes;
}

/** In-page: the glade's `nodeRuntime`. */
export function gladeRuntime({ environmentId }) {
  const store = game.fabricate.getGatheringEnvironmentStore();
  return store.list().find((environment) => environment.id === environmentId)?.nodeRuntime ?? {};
}

/** In-page: put the world clock back to `worldTime`. */
export async function restoreClock({ worldTime }) {
  const delta = worldTime - game.time.worldTime;
  if (delta !== 0) await game.time.advance(delta);
}

/** In-page: store `runtime` as the glade's `nodeRuntime`. */
export async function storeGladeRuntime({ environmentId, runtime }) {
  const store = game.fabricate.getGatheringEnvironmentStore();
  await store.patchNodeRuntime(environmentId, () => structuredClone(runtime));
}

/** A defaults row: `pick` sets the rule in the card, `facts` judge the stored block. */
const defaultsRow = (id, { what, pick, facts }) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId, after } = await keeping(c);
    return restoring(c, after, async () => {
      await economyTab(c, systemId);
      await pick(c.gm);
      await expectState(c.gm, `${CARD} [data-economy-node-summary]`, 'the summary');
      // Each press writes at once; wait for the last write to land.
      let nodes = null;
      for (let turn = 0; turn < 50 && !facts.settled(nodes); turn += 1) {
        await c.gm.waitForTimeout(200);
        nodes = await c.gm.evaluate(storedNodes, { systemId });
      }
      return shown(c, expectFacts({ nodes }, facts.checks(nodes), what));
    });
  },
});

const refillRow = defaultsRow('GA75', {
  what: 'nodes on, new pools refill to full',
  pick: (page) => choose(page, 'data-gathering-task-node-gain-mode', 'refill'),
  facts: {
    settled: (nodes) => nodes?.defaults?.respawn?.gainMode === 'refill',
    checks: (nodes) => ({
      'resource nodes are on in the world': nodes?.enabled === true,
      'the stored defaults refill over world time':
        nodes?.defaults?.respawn?.policy === 'overTime' &&
        nodes?.defaults?.respawn?.gainMode === 'refill',
    }),
  },
});

const diceRow = defaultsRow('GA76', {
  what: 'new pools regain 2d4 nodes',
  async pick(page) {
    await choose(page, 'data-gathering-task-node-gain-mode', 'expression');
    await page.locator(DICE).first().fill('2d4');
    await page.locator(DICE).first().press('Enter');
  },
  facts: {
    settled: (nodes) => nodes?.defaults?.respawn?.amountExpression === '2d4',
    checks: (nodes) => ({
      'the stored defaults roll dice':
        nodes?.defaults?.respawn?.gainMode === 'expression' &&
        nodes?.defaults?.respawn?.amountExpression === '2d4',
    }),
  },
});

/** In-page: give `taskId` a pool of 5 under `respawn`, emptied in the glade from now. */
export async function emptyGladePool({ systemId, taskId, environmentId, respawn }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.economy = { ...slice.economy, nodes: { ...slice.economy?.nodes, enabled: true } };
  const pool = { enabled: true, max: 5, depletionTiming: 'onSuccess', respawn };
  slice.tasks = slice.tasks.map((task) => (task.id === taskId ? { ...task, nodes: pool } : task));
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const lastEvaluatedWorldTime = game.time.worldTime;
  await game.fabricate
    .getGatheringEnvironmentStore()
    .patchNodeRuntime(environmentId, (runtime) => ({
      ...runtime,
      [taskId]: { current: 0, respawn: { lastEvaluatedWorldTime } },
    }));
}

/** In-page: advance the clock by `seconds` and answer the glade's count of `taskId` once it is
 * `expected`, or once it has changed and stood still, or at a 15 second ceiling. The row's after
 * step puts the clock back. */
export async function countAfter({ seconds, taskId, environmentId, expected }) {
  const store = game.fabricate.getGatheringEnvironmentStore();
  const count = () =>
    store.list().find((environment) => environment.id === environmentId)?.nodeRuntime?.[taskId]
      ?.current;
  const start = count();
  await game.time.advance(seconds);
  let last = start;
  for (let turn = 0, still = 0; turn < 150 && last !== expected && still < 5; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const now = count();
    still = now === last && now !== start ? still + 1 : 0;
    last = now;
  }
  return last;
}

const overTime = (rule, days) => ({
  policy: 'overTime',
  intervalUnit: 'days',
  intervalAmount: days,
  ...rule,
});

const worldTimeRow = {
  id: 'GA78',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId, after } = await keeping(c);
    return restoring(c, after, async () => {
      const counts = {};
      const rules = {
        'adds 2 a day, over 3 days': [overTime({ gainMode: 'guaranteed', gainAmount: 2 }, 1), 3, 5],
        'refills every day, over 1 day': [overTime({ gainMode: 'refill' }, 1), 1, 5],
        'adds 2 from a formula each 2 days, over 4 days': [
          overTime({ gainMode: 'expression', amountExpression: '2' }, 2),
          4,
          4,
        ],
      };
      const place = { systemId, taskId: TASK, environmentId: SPEC.environmentId };
      for (const [name, [respawn, days, expected]] of Object.entries(rules)) {
        await c.gm.evaluate(emptyGladePool, { ...place, respawn });
        counts[name] = await c.gm.evaluate(countAfter, { ...place, seconds: days * DAY, expected });
      }
      await openEconomy(c, systemId);
      await expectState(c.gm, `${CARD} [data-economy-node-strip]`, 'the pool strip');
      const note = expectFacts(
        { counts },
        {
          'N=2 from 0 of 5 over 3 days gives 5': counts['adds 2 a day, over 3 days'] === 5,
          'refill gives a full pool': counts['refills every day, over 1 day'] === 5,
          'formula 2 over 2 intervals gives 4':
            counts['adds 2 from a formula each 2 days, over 4 days'] === 4,
        },
        'pools regain nodes as world time passes'
      );
      return shown(c, note);
    });
  },
};

export const ECONOMY_ROWS = Object.freeze({ refillRow, diceRow, worldTimeRow });
