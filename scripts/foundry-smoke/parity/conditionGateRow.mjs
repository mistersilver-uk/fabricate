/**
 * GA93: the weather gate on the real player page. Wildwood's weather is switched on and clear, and
 * Dig Bitterroot needs rain: its inspector cannot attempt it and a start through the API is refused
 * with `CONDITIONS_BLOCKED`, its requirements naming the GM's Rain label. With the weather set to
 * rain, the reopened inspector can attempt it. An open window does not re-read a setting written
 * behind it, so each write waits for the player's client to hold it, then reopens the player app.
 * The row puts the slice's conditions and the task's weather back after it is recorded, and
 * fails if they do not read back as they were.
 */

import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { patchGatheringSlice } from './gatheringWrites.mjs';
import { closeApplication, PLAYER_APP, PLAYER_SIZE } from './nav.mjs';
import { reopenOnPlace, ROW } from './playerModeFactRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-root';
const DETAIL = `${PLAYER_APP} [data-gathering-task-detail][data-detail-task-id="${TASK}"]`;
const ATTEMPT = `${DETAIL} [data-gathering-attempt]`;

/** The slice's conditions with the weather on at `current`, the time of day off. */
const weatherAt = (current) => ({
  weather: {
    enabled: true,
    current,
    values: [
      { id: 'clear', label: 'Clear' },
      { id: 'rain', label: 'Rain' },
    ],
  },
  timeOfDay: { enabled: false, current: '', values: [] },
});

/** In-page: what this row overwrites, the slice's conditions and the task's weather, as stored. */
export function storedWeather({ systemId, taskId }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const clone = (value) => (value === undefined ? null : foundry.utils.deepClone(value));
  return {
    conditions: clone(slice?.conditions),
    weather: clone(slice?.tasks?.find((task) => task.id === taskId)?.weather),
  };
}

/** In-page: whether this client's copy of the slice holds `current` as its weather. */
export function holdsWeather({ systemId, current }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  return slice?.conditions?.weather?.current === current;
}

/** In-page: a start of `taskId` through the public API, as the refusal code or `accepted`. */
export async function startOutcome({ environmentId, taskId }) {
  const result = await game.fabricate.startGatheringAttempt({ environmentId, taskId });
  if (result?.accepted === true) return 'accepted';
  return result?.blockedReasons?.[0]?.code ?? result?.reason?.code ?? result?.code ?? 'unknown';
}

/** In-page: the task's inspector: its Attempt state, reason and requirement lines, with the header's weather. */
export function attemptFacts({ attempt, detail }) {
  const lines = document.querySelectorAll(`${detail} [data-gathering-blocked] li`);
  return {
    blocked: document.querySelector(attempt)?.dataset.gatheringAttemptBlocked ?? null,
    reason: document.querySelector(`${detail} [data-gathering-attempt-reason]`) !== null,
    header: document.querySelector('.actor-bar-weather')?.textContent.trim() ?? null,
    requires: [...lines].map((line) => line.textContent.trim()),
  };
}

/** Reopen on the seeded place and open the task's inspector. */
async function openTask(c) {
  await reopenOnPlace(c);
  await c.player
    .locator(`${ROW(TASK)} .gathering-task-summary`)
    .first()
    .click();
  await expectState(c.player, ATTEMPT, "Dig Bitterroot's Attempt");
  return c.player.evaluate(attemptFacts, { attempt: ATTEMPT, detail: DETAIL });
}

export const conditionGateRow = {
  id: 'GA93',
  app: 'player',
  async drive(c) {
    const { systemId } = await seeded(c);
    const prior = await c.gm.evaluate(storedWeather, { systemId, taskId: TASK });
    const store = (conditions, weather) =>
      c.gm.evaluate(patchGatheringSlice, {
        systemId,
        ...(conditions ? { set: { conditions } } : { unset: ['conditions'] }),
        tasks: { [TASK]: { weather: weather ?? undefined } },
      });
    const storeWeather = async (current) => {
      await store(weatherAt(current), ['rain']);
      await c.player.waitForFunction(holdsWeather, { systemId, current }, { timeout: 15_000 });
    };
    const after = async () => {
      // The world is put back even when the player page cannot close its app.
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
      } finally {
        await store(prior.conditions, prior.weather);
      }
      const restored = await c.gm.evaluate(storedWeather, { systemId, taskId: TASK });
      if (JSON.stringify(restored) !== JSON.stringify(prior)) {
        throw new Error(`GA93 left the weather changed: ${JSON.stringify({ prior, restored })}`);
      }
    };
    return restoring(c, after, async () => {
      const where = { environmentId: SPEC.environmentId, taskId: TASK };
      await storeWeather('clear');
      const clear = await openTask(c);
      const refused = await c.player.evaluate(startOutcome, where);
      await storeWeather('rain');
      const rain = await openTask(c);
      const note = expectFacts(
        { clear, refused, rain },
        {
          'under clear weather the inspector cannot attempt the rain task':
            clear.blocked === 'true' && clear.reason,
          'its requirements name the Rain label alone':
            clear.requires.length === 1 && clear.requires[0].includes('Rain'),
          'and a start through the API is refused for its conditions':
            refused === 'CONDITIONS_BLOCKED',
          'the header names the weather the task is gated on each time':
            clear.header === 'Clear' && rain.header === 'Rain',
          'under rain the inspector can attempt it': rain.blocked === 'false' && !rain.reason,
        },
        'the weather gate on a rain task'
      );
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};
