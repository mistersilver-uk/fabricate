/**
 * The player's task facts under each resolution mode, read on the real player page. GA71: a d100
 * system whose failure rule is a natural 1, and its timed task's inspector, which names the wait
 * and the rule among the finds. GA72: the system in Simple, its task strips reading "No roll" with
 * the check off and "Pass / fail" with it on. Each row writes the system and puts it back after it
 * is recorded.
 */

import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { closeApplication, openPlayerApp, PLAYER_APP, PLAYER_SIZE } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

export const KEY = 'FABRICATE.App.Gathering.Detail.';
const CARD = `${PLAYER_APP} .gathering-env-card[data-environment-id="${SPEC.environmentId}"]`;
export const ROW = (taskId) => `${PLAYER_APP} .gathering-task-row[data-task-id="${taskId}"]`;
const DETAIL = `${PLAYER_APP} [data-gathering-task-detail][data-detail-task-id="${SPEC.timedTaskId}"]`;
const RULE_HINT = `${DETAIL} [data-gathering-drops-hints] [data-gathering-failure-rule]`;

/**
 * In-page: give `systemId` its gathering check with `check` merged in and, when `mode` is given,
 * that mode on its slice; answers what `restoreModeFacts` needs to put both back.
 */
export async function storeModeFacts({ systemId, check, mode = null }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const previousCheck = foundry.utils.deepClone(csm.getSystem(systemId).gatheringCraftingCheck);
  await csm.updateSystem(systemId, { gatheringCraftingCheck: { ...previousCheck, ...check } });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
  const previousMode = config.systems[systemId].resolutionMode ?? null;
  if (mode) {
    config.systems[systemId].resolutionMode = mode;
    await game.settings.set('fabricate', 'gatheringConfig', config);
  }
  return { systemId, previousCheck, previousMode };
}

/** In-page: undo `storeModeFacts` from the `made` it answered. */
export async function restoreModeFacts({ systemId, previousCheck, previousMode }) {
  const csm = game.fabricate.getCraftingSystemManager();
  await csm.updateSystem(systemId, { gatheringCraftingCheck: previousCheck });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
  if (config.systems[systemId].resolutionMode === previousMode) return;
  if (previousMode === null) delete config.systems[systemId].resolutionMode;
  else config.systems[systemId].resolutionMode = previousMode;
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/**
 * In-page: the timed task's inspector facts, as `{ duration, rule, ruleText, ruleLabel, chance }`.
 * `rule` is the failure-rule hint's rule and `ruleText` its words; `chance` says the task's row still
 * draws its success chance.
 */
export function timedDetailFacts({ detail, ruleHint, row, labelKey }) {
  const hint = document.querySelector(ruleHint);
  return {
    duration: (
      document.querySelector(`${detail} [data-gathering-duration]`)?.textContent ?? ''
    ).trim(),
    rule: hint?.dataset.gatheringFailureRule ?? null,
    ruleText: (hint?.textContent ?? '').trim(),
    ruleLabel: game.i18n.localize(labelKey),
    chance: document.querySelector(`${row} [data-gathering-success]`) !== null,
  };
}

/**
 * In-page: every task strip of the rows `rows` matches, as `{ rows, rolls, values, chances }`:
 * how many rows, each strip's `rolls` and value words, and how many rows draw a chance.
 */
export function stripFacts({ rows }) {
  const found = [...document.querySelectorAll(rows)];
  const strips = found.map((row) => row.querySelector('[data-gathering-check]'));
  return {
    rows: found.length,
    rolls: strips.map((strip) => strip?.dataset.gatheringCheckRolls ?? null),
    values: strips.map((strip) =>
      (strip?.querySelector('[data-gathering-check-value]')?.textContent ?? '').trim()
    ),
    chances: found.filter((row) => row.querySelector('[data-gathering-success]')).length,
  };
}

/** In-page: each of `keys` in the page's own language. */
export function localizedLabels({ keys }) {
  return keys.map((key) => game.i18n.localize(key));
}

/** Reopen the player app on the seeded place, so its listing reads the system as just written. */
export async function reopenOnPlace(c) {
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, c.ids.actorId, 'gathering');
  await expectState(c.player, CARD, 'the seeded place');
  await c.player.locator(CARD).first().click();
  await expectState(c.player, ROW(SPEC.timedTaskId), 'the timed task row');
}

/** One row that writes the system with `write`, reads the page with `read`, then puts it back. */
export function modeFactRow(id, { write, read }) {
  return {
    id,
    app: 'player',
    async drive(c) {
      const { systemId } = await seeded(c);
      const made = await c.gm.evaluate(storeModeFacts, { systemId, ...write });
      const after = async () => {
        // The world is put back even when the player page cannot close its app.
        try {
          await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
        } finally {
          await c.gm.evaluate(restoreModeFacts, made);
        }
      };
      return restoring(c, after, async () => {
        const note = await read(c, systemId);
        return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
      });
    },
  };
}

/** GA71: the timed d100 task's inspector under a natural 1 failure rule. */
const d100FactsRow = modeFactRow('GA71', {
  write: { check: { d100: { failureRule: 'natural1', failureBelow: 5 } } },
  async read(c) {
    await reopenOnPlace(c);
    await c.player
      .locator(`${ROW(SPEC.timedTaskId)} .gathering-task-summary`)
      .first()
      .click();
    await expectState(c.player, RULE_HINT, 'the failure rule among the finds');
    const facts = await c.player.evaluate(timedDetailFacts, {
      detail: DETAIL,
      ruleHint: RULE_HINT,
      row: ROW(SPEC.timedTaskId),
      labelKey: `${KEY}FailureRuleNatural1`,
    });
    return expectFacts(
      facts,
      {
        'the inspector names the wait': facts.duration !== '',
        'the finds name the natural 1 rule in the localized words':
          facts.rule === 'natural1' && facts.ruleText === facts.ruleLabel,
        'the task row keeps its success chance': facts.chance,
      },
      'the timed d100 task under a natural 1 rule'
    );
  },
});

/** GA72: the place's task strips in Simple, the check off and then on. */
const simpleStripsRow = modeFactRow('GA72', {
  write: { mode: 'simple', check: { enabled: false } },
  async read(c, systemId) {
    const rows = `${PLAYER_APP} .gathering-task-row`;
    await reopenOnPlace(c);
    const off = await c.player.evaluate(stripFacts, { rows });
    await c.gm.evaluate(storeModeFacts, {
      systemId,
      check: { enabled: true, simple: { rollFormula: '1d20', dc: 12, thresholdMode: 'meet' } },
    });
    await reopenOnPlace(c);
    const on = await c.player.evaluate(stripFacts, { rows });
    const labels = await c.player.evaluate(localizedLabels, {
      keys: [`${KEY}CheckNoRoll`, `${KEY}CheckPassFail`],
    });
    const every = (facts, rolls, label) =>
      facts.rows > 0 &&
      facts.rolls.every((value) => value === rolls) &&
      facts.values.every((value) => value === label);
    return expectFacts(
      { off, on, labels },
      {
        'with the check off every strip reads No roll': every(off, 'false', labels[0]),
        'with the check on every strip reads Pass / fail': every(on, 'true', labels[1]),
        'no Simple row draws a chance': off.chances === 0 && on.chances === 0,
      },
      'the Simple task strips'
    );
  },
});

export const PLAYER_MODE_FACT_ROWS = Object.freeze([d100FactsRow, simpleStripsRow]);
