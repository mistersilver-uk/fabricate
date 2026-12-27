/**
 * The player's gathering listing rows: an environment card drawn locked because the party is not
 * in the realm it requires, which no other row draws, then GA70's blind place, GA71 and GA72's
 * mode facts, GA73 and GA74's Simple inspector, GA92's Player picks prompt, GA93's weather gate
 * and GA97's any-one-of Tool group. The environment and its realm are written by the row and
 * removed after it is recorded, so no GM row sees them.
 */

import { blindPlaceRow } from './blindGatheringRow.mjs';
import { conditionGateRow } from './conditionGateRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { createRealmLockedEnvironment, removeRealmLockedEnvironment } from './gatheringWrites.mjs';
import { closeApplication, openPlayerApp, PLAYER_APP, PLAYER_SIZE } from './nav.mjs';
import { PLAYER_MODE_FACT_ROWS } from './playerModeFactRows.mjs';
import { PLAYER_PICKS_ROWS } from './playerPicksRow.mjs';
import { PLAYER_ROUTED_PROGRESSIVE_ROWS } from './playerRoutedProgressiveRows.mjs';
import { PLAYER_SIMPLE_DETAIL_ROWS } from './playerSimpleDetailRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { TOOL_ALTERNATIVE_PLAYER_ROWS } from './toolAlternativeRows.mjs';

const CHIP_KEY = 'FABRICATE.App.Gathering.Environments.RealmLockedChip';
const CARD = (id) => `${PLAYER_APP} .gathering-env-card.is-locked[data-environment-id="${id}"]`;
const CHIP = '.gathering-env-card-realm-alert.manager-chip';

/**
 * In-page: the realm chip of the locked card at `card`, as `{ text, label, tooltip, clipped }`, or null when the card or its chip is absent. A chip is clipped when its text
 * overflows it or it reaches past the card's edges.
 */
export function realmChipFacts({ card, chip, labelKey }) {
  const row = document.querySelector(card);
  const node = row?.querySelector(chip);
  if (!node) return null;
  const box = node.getBoundingClientRect();
  const edge = row.getBoundingClientRect();
  return {
    text: (node.textContent ?? '').trim(),
    label: game.i18n.localize(labelKey),
    tooltip: node.getAttribute('title') ?? '',
    clipped:
      box.width === 0 ||
      node.scrollWidth > node.clientWidth ||
      box.left < edge.left - 0.5 ||
      box.right > edge.right + 0.5,
  };
}

/**
 * GA38: the player's Environments column with a card locked for a realm the party is not in. The
 * chip names that state in the localized words, whole, and its reason stays a tooltip.
 */
const realmLockedCardRow = {
  id: 'GA38',
  app: 'player',
  async drive(c) {
    const { systemId } = await seeded(c);
    const environment = { ...SPEC.lockedEnvironment, taskIds: SPEC.tasks.map((task) => task.id) };
    const made = await c.gm.evaluate(createRealmLockedEnvironment, {
      systemId,
      realmName: environment.realmName,
      environment,
    });
    const after = async () => {
      // The world is put back even when the player page cannot close its app.
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
      } finally {
        await c.gm.evaluate(removeRealmLockedEnvironment, made);
      }
    };
    return restoring(c, after, async () => {
      await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
      await openPlayerApp(c.player, c.ids.actorId, 'gathering');
      await expectState(c.player, CARD(environment.id), `the ${environment.name} locked card`);
      await c.player.locator(CARD(environment.id)).first().scrollIntoViewIfNeeded();
      const facts = await c.player.evaluate(realmChipFacts, {
        card: CARD(environment.id),
        chip: CHIP,
        labelKey: CHIP_KEY,
      });
      const note = expectFacts(
        facts,
        {
          'the locked card draws the realm chip': facts !== null,
          'the chip says the localized state in full':
            Boolean(facts?.label) && facts.label !== CHIP_KEY && facts.text === facts.label,
          'the chip is whole, not clipped': facts?.clipped === false,
          'the reason is the chip tooltip': Boolean(facts?.tooltip),
        },
        'the realm-locked environment card'
      );
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};

export const PLAYER_GATHERING_ROWS = Object.freeze([
  realmLockedCardRow,
  blindPlaceRow,
  ...PLAYER_MODE_FACT_ROWS,
  ...PLAYER_SIMPLE_DETAIL_ROWS,
  ...PLAYER_ROUTED_PROGRESSIVE_ROWS,
  ...PLAYER_PICKS_ROWS,
  conditionGateRow,
  ...TOOL_ALTERNATIVE_PLAYER_ROWS,
]);
