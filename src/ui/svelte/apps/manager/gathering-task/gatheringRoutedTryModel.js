/**
 * What a Routed task's try-out roll awards, read through the one router as the engine reads it:
 * the outcome the total reached, the result set assigned to it, and the chip that says so. An
 * outcome no set is assigned to, or one several sets share, is refused before it costs anything,
 * so it never reads as awarding.
 */
import { gatheringRoutedTiers } from '../../../../../systems/gatheringRoutedGroups.js';

import { gatheringSetName, routedTierStates } from './gatheringRoutedResultsModel.js';
import { tryCheck } from './gatheringTaskTryModel.js';

const asArray = (value) => (Array.isArray(value) ? value : []);

/** The tier the attempt reached, by its id, else its name; null when nothing was rolled. */
function reachedTier(check, tiers) {
  const id = check?.data?.outcomeId;
  const name = String(check?.outcome ?? '').trim();
  return tiers.find((tier) => tier.id === id) ?? tiers.find((tier) => tier.name === name) ?? null;
}

/** The sets `state` names, joined, each by the one name an unnamed set goes by. */
function setNames(groups, indexes, text) {
  return indexes.map((index) => gatheringSetName(groups[index], index, text)).join(', ');
}

/**
 * The rail's reading of a held Routed attempt, `{ chip, rows, note }`, or null before a roll:
 * `chip` is `{ label, tone }`; `rows` are `{ id, icon, label, value, danger }` fact rows, the
 * outcome reached and what it awards; `note` says why an outcome awards nothing.
 */
export function routedTryReading({ task, system, result, text }) {
  const check = tryCheck(result);
  if (!check) return null;
  const groups = asArray(task?.resultGroups);
  const tiers = gatheringRoutedTiers(system?.gatheringCraftingCheck);
  const tier = reachedTier(check, tiers);
  const label = tier?.label ?? (String(check.outcome ?? '').trim() || '?');
  const [state] = tier ? routedTierStates([tier], groups) : [{ state: 'unnamed', sets: [] }];
  const outcome = {
    id: 'outcome',
    icon: 'fas fa-code-branch',
    label: text('FABRICATE.Admin.Manager.Environment.Tasks.Try.Outcome', 'Outcome'),
    value: label,
  };
  const awards = (value, danger = false) => ({
    id: 'awards',
    icon: 'fas fa-box-open',
    label: text('FABRICATE.Admin.Manager.Environment.Tasks.Try.Awards', 'Awards'),
    value,
    danger,
  });
  const nothing = text('FABRICATE.Admin.Manager.Environment.Tasks.Try.Nothing', 'Nothing');
  const chip = (key, fallback, tone) => ({ label: text(key, fallback), tone });
  const refused = chip(
    'FABRICATE.Admin.Manager.Environment.Tasks.Try.Refused',
    'Refused',
    'danger'
  );
  if (state.state === 'shared') {
    return {
      chip: refused,
      rows: [outcome, awards(nothing, true)],
      note: text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Try.SharedNote',
        '{tier} is assigned to {sets}, so a player’s attempt is refused before it costs anything. Keep it on one set.',
        { tier: label, sets: setNames(groups, state.sets, text) }
      ),
    };
  }
  if (state.state === 'unassigned') {
    return {
      chip: refused,
      rows: [outcome, awards(nothing, true)],
      note: text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Try.UnassignedNote',
        'No result set is assigned {tier}, so a player’s attempt is refused before it costs anything. Assign it on a set to award it.',
        { tier: label }
      ),
    };
  }
  if (tier?.success === true && state.sets.length === 1) {
    return {
      chip: chip('FABRICATE.Admin.Manager.Environment.Tasks.Try.Granted', 'Granted', 'positive'),
      rows: [outcome, awards(setNames(groups, state.sets, text))],
      note: '',
    };
  }
  // A failing outcome awards what the engine awarded under the system's policy, else nothing.
  const awarded = result?.awards === true ? asArray(result.outcome?.resultGroups) : [];
  const names = awarded.map((group) => {
    const index = groups.findIndex((each) => each?.id === group?.id);
    return index === -1
      ? gatheringSetName(group, 0, text)
      : gatheringSetName(groups[index], index, text);
  });
  return {
    chip: chip('FABRICATE.Admin.Manager.Environment.Tasks.Try.Failed', 'Failed', 'negative'),
    rows: [outcome, awards(names.length > 0 ? names.join(', ') : nothing)],
    note: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.FailedNote',
      '{tier} is a failing outcome, so the attempt fails.',
      { tier: label }
    ),
  };
}
