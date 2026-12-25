/**
 * A Simple task's inspector on the real player page. GA73: the check on, the Gathering check card
 * naming its DC and the outcomes as a pass tier and a fail tier, the fail tier awarding nothing
 * because the task has no Failure set. GA74: the check off, one sentence saying no roll is needed
 * and one tier for every attempt. Neither draws a chance. Each row writes the system and puts it
 * back after it is recorded.
 */

import { PLAYER_APP } from './nav.mjs';
import { KEY, modeFactRow, reopenOnPlace, ROW } from './playerModeFactRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

/** The seeded task whose one result set is its Success set. */
export const SIMPLE_TASK_ID = 'parity-gather-moss';
const DETAIL = `${PLAYER_APP} [data-gathering-task-detail][data-detail-task-id="${SIMPLE_TASK_ID}"]`;
const CHECK = { enabled: true, simple: { rollFormula: '1d20', dc: 12, thresholdMode: 'meet' } };

/**
 * In-page: the Simple inspector at `detail`, as `{ card, dc, note, outcomes, tiers, empty,
 * chance, labels }`: which check card it draws, the DC it names, its no-roll sentence, the ladder's
 * state, each tier's heading, the empty tiers' words, whether any chance is drawn, and `keys` in
 * the page's own language.
 */
export function simpleDetailFacts({ detail, keys }) {
  const root = document.querySelector(detail);
  const text = (node) => (node?.textContent ?? '').trim();
  const card = root?.querySelector('[data-gathering-check-card]');
  const tiers = [...(root?.querySelectorAll('[data-outcome-tier]') ?? [])];
  return {
    card: card?.dataset.gatheringCheckCard ?? null,
    dc: text(card?.querySelector('[data-check-dc]')),
    note: card?.dataset.gatheringCheckCard === 'no-roll' ? text(card) : '',
    outcomes: root?.querySelector('[data-gathering-outcomes]')?.dataset.gatheringOutcomes ?? null,
    tiers: tiers.map((tier) => text(tier.querySelector('header'))),
    empty: tiers.map((tier) => text(tier.querySelector('[data-outcome-empty]'))),
    chance:
      root?.querySelector('[data-gathering-success-value]') !== null ||
      /\d+\s?%/.test(text(root?.querySelector('[data-gathering-drops-state]'))),
    labels: keys.map((key) => game.i18n.localize(key)),
  };
}

/** Reopen on the place and open the Simple task's inspector. */
async function openSimpleTask(c) {
  await reopenOnPlace(c);
  await c.player
    .locator(`${ROW(SIMPLE_TASK_ID)} .gathering-task-summary`)
    .first()
    .click();
  await expectState(c.player, `${DETAIL} [data-gathering-check-card]`, 'the Simple check slot');
  await expectState(c.player, `${DETAIL} [data-gathering-outcomes]`, 'the Simple outcomes');
}

/** GA73: the inspector with the Simple check on. */
const simpleCheckOnRow = modeFactRow('GA73', {
  write: { mode: 'simple', check: CHECK },
  async read(c) {
    await openSimpleTask(c);
    const keys = [`${KEY}OutcomePass`, `${KEY}OutcomeFail`, `${KEY}OutcomeEmpty`];
    const facts = await c.player.evaluate(simpleDetailFacts, { detail: DETAIL, keys });
    const [pass, fail, empty] = facts.labels;
    return expectFacts(
      facts,
      {
        'the check card names the DC': facts.card === 'rolls' && facts.dc.includes('12'),
        'the outcomes are a pass tier and a fail tier':
          facts.outcomes === 'rolls' &&
          facts.tiers.length === 2 &&
          facts.tiers[0].includes(pass) &&
          facts.tiers[1].includes(fail),
        'the fail tier awards nothing': facts.empty[1] === empty,
        'no chance is drawn': facts.chance === false,
      },
      'the Simple inspector with the check on'
    );
  },
});

/** GA74: the inspector with the Simple check off. */
const simpleNoRollRow = modeFactRow('GA74', {
  write: { mode: 'simple', check: { enabled: false } },
  async read(c) {
    await openSimpleTask(c);
    const keys = [`${KEY}CheckOff`, `${KEY}OutcomeEveryAttempt`];
    const facts = await c.player.evaluate(simpleDetailFacts, { detail: DETAIL, keys });
    const [off, every] = facts.labels;
    return expectFacts(
      facts,
      {
        'one sentence says no roll is needed': facts.card === 'no-roll' && facts.note.includes(off),
        'one tier stands for every attempt':
          facts.outcomes === 'no-roll' &&
          facts.tiers.length === 1 &&
          facts.tiers[0].includes(every),
        'no chance is drawn': facts.chance === false,
      },
      'the Simple inspector with the check off'
    );
  },
});

export const PLAYER_SIMPLE_DETAIL_ROWS = Object.freeze([simpleCheckOnRow, simpleNoRollRow]);
