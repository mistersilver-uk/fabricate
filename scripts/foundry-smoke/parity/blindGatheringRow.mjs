/**
 * GA70: a blind place at `dangerLevelOnly`, read on the real player page. The player's listing
 * holds one opaque row and names no task, task id or event; the GM page's listing of the same
 * place names them all, which proves the place has them to leak. The row writes the place, two
 * events and the rule, and puts them back after it is recorded.
 */

import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { closeApplication, openPlayerApp, PLAYER_APP, PLAYER_SIZE } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const BLIND = Object.freeze({
  id: 'parity-blind-bramble',
  name: 'Bramble Hollow',
  taskIds: ['parity-gather-root', 'parity-gather-moss'],
  events: [
    { id: 'parity-event-adder', name: 'Coiled Adder' },
    { id: 'parity-event-mire', name: 'Sucking Mire' },
  ],
});
const CARD = `${PLAYER_APP} .gathering-env-card[data-environment-id="${BLIND.id}"]`;

/**
 * In-page: give `systemId` the two `events` and the `dangerLevelOnly` rule, and with `reveals` a
 * reveal policy, so the place lists what the gatherer has found there, then create the blind place
 * over `taskIds`; answers what `removeBlindPlace` needs to put the world back.
 */
export async function createBlindPlace({ systemId, place, reveals = false }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
  const slice = config.systems[systemId];
  const previous = { rules: slice.rules ?? null, events: slice.events ?? null };
  const events = place.events.map((event) => ({
    ...event,
    description: `${event.name}, for the blind row.`,
    enabled: true,
    craftingSystemId: systemId,
    weight: 20,
  }));
  slice.rules = {
    ...slice.rules,
    eventVisibility: 'dangerLevelOnly',
    // A place that lists what the gatherer has found there.
    ...(reveals && { revealPolicy: 'onAttempt' }),
  };
  slice.events = [...(slice.events ?? []), ...events];
  await game.settings.set('fabricate', 'gatheringConfig', config);
  await game.fabricate.getGatheringEnvironmentStore().create({
    id: place.id,
    craftingSystemId: systemId,
    name: place.name,
    description: `${place.name}, for the blind row.`,
    img: 'icons/magic/nature/tree-spirit-green.webp',
    enabled: true,
    selectionMode: 'blind',
    compositionMode: 'manual',
    enabledTaskIds: place.taskIds,
    enabledEventIds: place.events.map((event) => event.id),
  });
  return { systemId, environmentId: place.id, previous };
}

/** In-page: undo `createBlindPlace` from the `made` it answered. */
export async function removeBlindPlace({ systemId, environmentId, previous }) {
  await game.fabricate.getGatheringEnvironmentStore().delete(environmentId);
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
  const slice = config.systems[systemId];
  for (const field of ['rules', 'events']) {
    if (previous[field] === null) delete slice[field];
    else slice[field] = previous[field];
  }
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/**
 * In-page: what this page's own listing sends about the place `environmentId`, as
 * `{ rows, opaque, named, eventEntries }`, or null when the place is not listed. `named` holds the
 * `secrets` (task ids and names, event ids and names) the listing's JSON for the place contains.
 */
export async function blindListingFacts({ actorId, environmentId, secrets }) {
  const listing = await game.fabricate.listGatheringForActor({ rememberedActorId: actorId });
  const place = (listing?.environments ?? []).find((entry) => entry.id === environmentId);
  if (!place) return null;
  const json = JSON.stringify(place);
  const rows = place.tasks ?? [];
  return {
    rows: rows.length,
    opaque: rows.filter((row) => row.blind === true && row.name === null).length,
    named: secrets.filter((secret) => json.includes(secret)),
    eventEntries: rows.reduce((sum, row) => sum + (row.rich?.events?.length ?? 0), 0),
  };
}

const SECRETS = [
  ...BLIND.taskIds,
  ...SPEC.tasks.filter((task) => BLIND.taskIds.includes(task.id)).map((task) => task.name),
  ...BLIND.events.flatMap((event) => [event.id, event.name]),
];

export const blindPlaceRow = {
  id: 'GA70',
  app: 'player',
  async drive(c) {
    const { systemId } = await seeded(c);
    const made = await c.gm.evaluate(createBlindPlace, { systemId, place: BLIND });
    const after = async () => {
      // The world is put back even when the player page cannot close its app.
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
      } finally {
        await c.gm.evaluate(removeBlindPlace, made);
      }
    };
    return restoring(c, after, async () => {
      const read = { actorId: c.ids.actorId, environmentId: BLIND.id, secrets: SECRETS };
      const gm = await c.gm.evaluate(blindListingFacts, read);
      await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
      await openPlayerApp(c.player, c.ids.actorId, 'gathering');
      await expectState(c.player, CARD, `the ${BLIND.name} card`);
      await c.player.locator(CARD).first().click();
      const player = await c.player.evaluate(blindListingFacts, read);
      const note = expectFacts(
        { gm, player },
        {
          'the GM listing names every task and event of the place':
            gm?.named.length === SECRETS.length,
          'the player listing sends one opaque row': player?.rows === 1 && player.opaque === 1,
          'the player listing names no task or event': player?.named.length === 0,
          'the player listing sends no event entry': player?.eventEntries === 0,
        },
        'the blind place at dangerLevelOnly'
      );
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};
