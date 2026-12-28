/**
 * The in-app outcome of a gathering attempt on real Foundry, each attempt made from the dnd5e
 * player's app with the GM connected; the frame is the player app on its outcome.
 *
 * - GA130: Wildwood stores Routed, a relative check whose roll always lands its Thick Tuft tier;
 *   the outcome draws the verdict, the Journal link, the check's Needed and Margin rows, and the
 *   ladder marks that one tier "Your roll".
 * - GA131: Wildwood stores Progressive, two steps of DC 20 and a roll of 20 (GA116's world); the
 *   inspector's steps carry the Journal's state chips, one Reached and one Not reached.
 * - GA132: Dig Bitterroot takes an hour under d100; the outcome waits with its Ready at, and after
 *   the GM advances the hour it turns to the run's verdict without a reload.
 * - GA133: the opaque blind place Bramble Hollow over the moss; the outcome takes the inspector's
 *   place, marked hidden, with the Journal link and no task, item or cost in its text or markup.
 * - GA134: GA65's world, a Simple check no roll can pass and the moss costing 4 stamina; the outcome
 *   reads failed, says why, states what it spent and lists no created item.
 *
 * Each row captures the systems, the gathering config, the places, the actor's run and state
 * flags, its Items, the selected actor and the chat log, and puts each back in its own step,
 * throwing what failed once the world and a fresh GM client are back.
 */

import { createBlindPlace, removeBlindPlace } from './blindGatheringRow.mjs';
import { actorItemCounts, restoreActorItems } from './d100FailureEventsRow.mjs';
import { captureFailureCosts, restoreFailureCosts, storeFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { closeApplication, MANAGER, openPlayerApp, PLAYER_APP, PLAYER_SIZE } from './nav.mjs';
import { storePlayerCheckWorld } from './playerRoutedProgressiveRows.mjs';
import { storeProgressiveOrderWorld } from './progressiveOrderRow.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const MOSS = 'parity-gather-moss';
const ROOT_TASK = 'parity-gather-root';
const PROMPT = `${PLAYER_APP} [data-roll-prompt]`;
// An outcome past its busy head: every phase but busy offers the Journal.
const SETTLED = `${PLAYER_APP} [data-gathering-outcome]:has([data-gathering-outcome-journal])`;
const ONE_HOUR = 3600;
const TIERS = Object.freeze([
  { id: 'ga130-wither', name: 'Withered Patch', dc: -5, success: false },
  { id: 'ga130-tuft', name: 'Thick Tuft', dc: 0, success: true },
  { id: 'ga130-carpet', name: 'Velvet Carpet', dc: 5, success: true },
]);
const BLIND = Object.freeze({
  id: 'parity-blind-ga133',
  name: 'Bramble Hollow',
  taskIds: [MOSS],
  events: [],
});

/**
 * In-page (player): the outcome card's facts, as strings, booleans and counts; `secrets` lists
 * words its text and markup must not hold.
 */
export function outcomeFacts({ secrets = [] } = {}) {
  const app = document.querySelector('#fabricate-app');
  const card = app?.querySelector('[data-gathering-outcome]') ?? null;
  if (!card) return { found: false };
  // Each hook is one of the fixed names below, so the selector needs no escaping.
  // ratchet-exempt(lint): a literal attribute name, not user input.
  const has = (hook) => card.querySelector(`[${hook}]`) !== null;
  const text = card.textContent ?? '';
  const markup = card.outerHTML;
  const reached = [...app.querySelectorAll('[data-outcome-rolled="true"]')];
  return {
    found: true,
    phase: card.dataset.gatheringOutcome ?? null,
    hidden: 'gatheringOutcomeHidden' in card.dataset,
    journal: has('data-gathering-outcome-journal'),
    message: has('data-gathering-outcome-message'),
    roll: has('data-gathering-outcome-roll') || has('data-gathering-outcome-rolled'),
    spent: has('data-gathering-outcome-spent'),
    awarded: has('data-gathering-outcome-awarded'),
    readyAt: has('data-gathering-outcome-ready-at'),
    evidence: [...card.querySelectorAll('[data-check-evidence]')].map(
      (row) => row.dataset.checkEvidence
    ),
    reached: reached.map((tier) => tier.textContent.replaceAll(/\s+/g, ' ').trim()),
    steps: [...app.querySelectorAll('[data-gathering-step-state]')].map(
      (chip) => chip.dataset.gatheringStepState
    ),
    named: secrets.filter((secret) => text.includes(secret) || markup.includes(secret)),
    unfilled: /\bundefined\b|\{[A-Za-z]+\}/.test(text),
  };
}

/** In-page (GM): give `taskId` an hour to run, under the seeded d100 mode. */
export async function timeTask({ systemId, taskId }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? { ...task, timeRequirement: { minutes: 0, hours: 1, days: 0, months: 0, years: 0 } }
      : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page (player): the names `taskId` and its items carry, which an opaque outcome must hold
 *  none of. */
export function taskSecrets({ systemId, taskId }) {
  const system = game.fabricate.getCraftingSystemManager().getSystem(systemId);
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const task = (slice?.tasks ?? []).find((entry) => entry.id === taskId);
  const componentIds = new Set(
    [
      ...(task?.dropRows ?? []).map((row) => row.componentId),
      ...(task?.resultGroups ?? []).flatMap((group) =>
        (group.results ?? []).map((result) => result.componentId)
      ),
    ].filter(Boolean)
  );
  const items = (system?.components ?? []).filter((component) => componentIds.has(component.id));
  return [task?.name, ...items.map((component) => component.name)].filter(Boolean);
}

/** Open the player app on `place`, then on `taskId`'s inspector when one is named. */
async function openOn(c, place, taskId = null) {
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, c.ids.actorId, 'gathering');
  const card = `${PLAYER_APP} .gathering-env-card[data-environment-id="${place}"]`;
  await expectState(c.player, card, 'the place');
  await c.player.locator(card).first().click();
  if (!taskId) return;
  const row = `${PLAYER_APP} .gathering-task-row[data-task-id="${taskId}"] .gathering-task-summary`;
  await expectState(c.player, row, 'the task row');
  await c.player.locator(row).first().click();
  await expectState(
    c.player,
    `${PLAYER_APP} [data-gathering-task-detail][data-detail-task-id="${taskId}"]`,
    'the task inspector'
  );
}

/** Press `attempt`, roll the prompt when one opens, and wait for an outcome past its busy head. */
async function attemptInApp(c, attempt) {
  await c.player.locator(attempt).first().click();
  await c.player.waitForSelector(`${PROMPT}, ${SETTLED}`, { timeout: 30_000 });
  if ((await c.player.locator(PROMPT).count()) > 0) {
    await c.player.locator(`${PROMPT} button[type="submit"]`).first().click();
  }
  await expectState(c.player, SETTLED, 'the outcome');
}

const INSPECTOR_ATTEMPT = `${PLAYER_APP} [data-gathering-task-detail] [data-gathering-attempt]`;

/** One row: `write` stores its world, `read` attempts and answers its frame's note. */
function outcomeRow(id, { write, read }) {
  return {
    id,
    app: 'player',
    setup: seeded,
    async drive(c) {
      const { systemId } = await seeded(c);
      const actorId = c.ids.actorId;
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const stored = await c.gm.evaluate(captureStored);
      const prior = await c.gm.evaluate(captureFailureCosts, { systemId, actorId });
      const held = await c.gm.evaluate(actorItemCounts, { actorId });
      const time = await c.gm.evaluate(() => game.time.worldTime);
      const made = { blind: null };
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
        if (made.blind)
          await step('blind place', () => c.gm.evaluate(removeBlindPlace, made.blind));
        await step('items', () => c.gm.evaluate(restoreActorItems, { actorId, held }));
        await step('costs', async () => {
          failed.push(...(await c.gm.evaluate(restoreFailureCosts, { systemId, actorId, prior })));
        });
        await step('stored', () => c.gm.evaluate(restoreStored, { stored }));
        await step('time', () =>
          c.gm.evaluate((at) => game.time.advance(at - game.time.worldTime), time)
        );
        await step('reload', () => c.reloadGm());
        if (failed.length > 0) throw new Error(`${id} could not restore ${failed.join('; ')}`);
      };
      return restoring(c, after, async () => {
        await write(c, { systemId, made });
        const note = await read(c, { systemId });
        return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
      });
    },
  };
}

const routedRow = outcomeRow('GA130', {
  async write(c, { systemId }) {
    await c.gm.evaluate(storePlayerCheckWorld, {
      systemId,
      taskId: MOSS,
      mode: 'routed',
      check: {
        failureResultPolicy: 'perRecord',
        // A total of 20 against DC 20: a margin of 0, the Thick Tuft tier every time.
        routed: { type: 'relative', rollFormula: '1d1 + 19', dc: 20, relativeOutcomes: TIERS },
      },
      sets: TIERS.map((tier) => ({ id: `${tier.id}-set`, ids: [tier.id] })),
    });
  },
  async read(c) {
    await openOn(c, SPEC.environmentId, MOSS);
    await attemptInApp(c, INSPECTOR_ATTEMPT);
    const facts = await c.player.evaluate(outcomeFacts, {});
    return expectFacts(
      facts,
      {
        'the outcome reads succeeded and offers the Journal':
          facts.phase === 'succeeded' && facts.journal,
        'it states the check the Journal records, Needed and Margin among its rows':
          facts.evidence.length >= 2,
        'the ladder marks one tier "Your roll", the Thick Tuft':
          facts.reached.length === 1 && facts.reached[0].includes('Thick Tuft'),
        'no line holds "undefined" or an unfilled slot': facts.unfilled === false,
      },
      'a Routed outcome in the player app'
    );
  },
});

const stepsRow = outcomeRow('GA131', {
  async write(c, { systemId }) {
    await c.gm.evaluate(storeProgressiveOrderWorld, { systemId, taskId: MOSS, hours: 0 });
  },
  async read(c) {
    await openOn(c, SPEC.environmentId, MOSS);
    await attemptInApp(c, INSPECTOR_ATTEMPT);
    const facts = await c.player.evaluate(outcomeFacts, {});
    return expectFacts(
      facts,
      {
        'the outcome reads succeeded': facts.phase === 'succeeded',
        'the steps carry the Journal’s chips, Reached then Not reached':
          JSON.stringify(facts.steps) === JSON.stringify(['reached', 'notReached']),
        'no line holds "undefined" or an unfilled slot': facts.unfilled === false,
      },
      'a Progressive outcome in the player app'
    );
  },
});

const timedRow = outcomeRow('GA132', {
  async write(c, { systemId }) {
    await c.gm.evaluate(timeTask, { systemId, taskId: ROOT_TASK });
  },
  async read(c) {
    await openOn(c, SPEC.environmentId, ROOT_TASK);
    await attemptInApp(c, INSPECTOR_ATTEMPT);
    const waiting = await c.player.evaluate(outcomeFacts, {});
    await c.gm.evaluate((seconds) => game.time.advance(seconds), ONE_HOUR + 60);
    await expectState(
      c.player,
      `${PLAYER_APP} [data-gathering-outcome]:not([data-gathering-outcome="waiting"])`,
      'the verdict after the hour'
    );
    const done = await c.player.evaluate(outcomeFacts, {});
    return expectFacts(
      { waiting, done },
      {
        'the timed start waits, with Ready at and the Journal':
          waiting.phase === 'waiting' && waiting.readyAt && waiting.journal,
        'after the hour it reads the run’s verdict, with no reload':
          ['succeeded', 'failed'].includes(done.phase) && !done.readyAt,
      },
      'a timed d100 outcome in the player app'
    );
  },
});

const blindRow = outcomeRow('GA133', {
  async write(c, { systemId, made }) {
    made.blind = await c.gm.evaluate(createBlindPlace, { systemId, place: BLIND });
  },
  async read(c, { systemId }) {
    const secrets = await c.gm.evaluate(taskSecrets, { systemId, taskId: MOSS });
    await openOn(c, BLIND.id);
    await attemptInApp(c, `${PLAYER_APP} [data-gathering-blind-attempt]`);
    const facts = await c.player.evaluate(outcomeFacts, { secrets: [...secrets, 'stamina'] });
    return expectFacts(
      facts,
      {
        'the outcome is marked hidden and offers the Journal': facts.hidden && facts.journal,
        'it names no task, item or cost in its text or markup': facts.named.length === 0,
        'it draws no roll, Spent, award or cause':
          !facts.roll && !facts.spent && !facts.awarded && !facts.message,
      },
      'an opaque blind outcome in the player app'
    );
  },
});

const failedRow = outcomeRow('GA134', {
  async write(c, { systemId }) {
    await c.gm.evaluate(storeFailureCosts, { systemId, taskId: MOSS, cost: 4, pool: 10, nodes: 3 });
  },
  async read(c) {
    await openOn(c, SPEC.environmentId, MOSS);
    await attemptInApp(c, INSPECTOR_ATTEMPT);
    const facts = await c.player.evaluate(outcomeFacts, {});
    return expectFacts(
      facts,
      {
        'the outcome reads failed and says why': facts.phase === 'failed' && facts.message,
        'it states its roll and what it spent': facts.roll && facts.spent,
        'it lists no created item': facts.awarded === false,
        'no line holds "undefined" or an unfilled slot': facts.unfilled === false,
      },
      'a failed outcome with its cost in the player app'
    );
  },
});

export const IN_APP_OUTCOME_ROWS = Object.freeze([
  routedRow,
  stepsRow,
  timedRow,
  blindRow,
  failedRow,
]);
