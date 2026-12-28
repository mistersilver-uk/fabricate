/**
 * A gathering outcome's choice groups, drawn once when its terminal is planned. A rolled group's
 * draws become plain rows of their set, each with a row id of its own, and a group the player
 * picks becomes a pending choice the Journal settles. What the draw recorded rides the plan to the
 * terminal record and is written with it, before any effect runs, so nothing is drawn twice.
 */
import { isChoiceGroup } from '../models/Result.js';
import { iterableToArray as list } from '../utils/scalars.js';

import { awardRoutedResults, groupEvidenceFields, memberResultRow } from './choiceGroupAward.js';
import { gatheringAwardableSets } from './gatheringAwardableSets.js';
import { blindIgnoringReveals } from './gatheringBlindView.js';

/** A drawn row: crafting's `carrier:member` row id for a member's first draw, then `:2`, `:3` for
 *  each repeat a draw with replacement makes, so no two draws share a planned amount. */
function drawnRow(row, carrier, seen) {
  const base = memberResultRow(row, carrier).resultRowId;
  const count = (seen.get(base) ?? 0) + 1;
  seen.set(base, count);
  return { ...row, resultRowId: count === 1 ? base : `${base}:${count}` };
}

/**
 * `resultGroups` with each choice group drawn: answers the sets as they award, every group
 * replaced by its draws or, for the player's, by nothing yet, with the `groupAwards` and
 * `pendingAwardChoices` crafting records.
 */
export async function drawGatheringChoices(resultGroups, { actor, Roll }) {
  const drawn = [];
  const groupAwards = [];
  const pendingAwardChoices = [];
  for (const group of list(resultGroups)) {
    if (!list(group?.results).some(isChoiceGroup)) {
      drawn.push(group);
      continue;
    }
    const results = [];
    const seen = new Map();
    const awardOne = async (row, carrier) => {
      results.push(carrier ? drawnRow(row, carrier, seen) : row);
    };
    const award = await awardRoutedResults([group], { actor, Roll, awardOne });
    groupAwards.push(...award.groupAwards);
    pendingAwardChoices.push(...award.pendingAwardChoices);
    drawn.push({ ...group, results });
  }
  return { resultGroups: drawn, groupAwards, pendingAwardChoices };
}

/** `items` carrying `planned`'s currency plan and choice draws, as fields no list copies. */
export function carryAwardPlan(items, planned) {
  Object.defineProperties(items, {
    currencyPlan: { value: list(planned?.currencyPlan) },
    awardChoices: { value: planned?.awardChoices ?? null },
  });
  return items;
}

/**
 * The terminal record's choice fields from the plan, each only when it holds an entry, so a run
 * without a choice is written as before. On an opaque blind run the rolled draws are not written,
 * as no other award of it is, and the player's own pending choice is.
 */
export function withChoiceEvidence(history, { plan, environment, viewer }) {
  const choices = plan?.createdResults?.awardChoices;
  if (!choices) return history;
  const opaque = blindIgnoringReveals({ environment, viewer });
  const fields = groupEvidenceFields({
    ...(!opaque && { groupAwards: choices.groupAwards }),
    pendingAwardChoices: choices.pendingAwardChoices,
  });
  for (const [key, entries] of Object.entries(fields)) {
    if (entries.length > 0) history.payload[key] = entries;
  }
  return history;
}

/**
 * A start or maturity with no run journal cannot draw or settle a choice: one refusal for a task
 * whose awardable sets hold a choice group, worded as a configuration error.
 */
export function unversionedChoiceRefusals({ task, versionedContext }, failureAwards) {
  if (versionedContext) return [];
  const sets = gatheringAwardableSets(task, { failureAwards });
  const holds = sets.some((set) => list(set?.results).some(isChoiceGroup));
  return holds ? ['A reward choice needs a versioned gathering run'] : [];
}
