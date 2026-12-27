/**
 * What a Routed task's try-out roll awards, as the engine answered it: the outcome the total
 * reached and the band it met, the result sets the engine awarded, and the chip that says so.
 * Granted needs the engine's own succeeded-and-awards answer. An outcome no set is assigned to,
 * or one several sets share, is refused before it costs anything, so it never reads as awarding;
 * the router's reading of the draft only says why.
 */
import { gatheringRoutedTiers } from '../../../../../systems/gatheringRoutedGroups.js';

import {
  bandOf,
  gatheringSetName,
  isFloorTier,
  routedTierStates,
} from './gatheringRoutedResultsModel.js';
import { tryCheck } from './gatheringTaskTryModel.js';

const asArray = (value) => (Array.isArray(value) ? value : []);

/** The tier the attempt reached, by its id, else its name; null when nothing was rolled. */
function reachedTier(check, tiers) {
  const id = check?.data?.outcomeId;
  const name = String(check?.outcome ?? '').trim();
  return tiers.find((tier) => tier.id === id) ?? tiers.find((tier) => tier.name === name) ?? null;
}

/** Each set, in quotes, by its name or the one an unnamed set goes by, joined. */
function quotedSets(groups, sets, text) {
  return sets
    .map((group) => {
      const index = groups.findIndex((each) => each?.id === group?.id);
      const name = gatheringSetName(index === -1 ? group : groups[index], Math.max(index, 0), text);
      return text('FABRICATE.Admin.Manager.Environment.Tasks.Try.SetQuoted', '“{name}”', { name });
    })
    .join(', ');
}

/** The band the total reached, `{ name, band, meets }`: `meets` unless it is the floor tier,
 * which every lower roll reaches too. */
function reachedBand(tier, label, system, check, text) {
  const routed = system?.gatheringCraftingCheck?.routed;
  const stored = [...asArray(routed?.relativeOutcomes), ...asArray(routed?.fixedOutcomes)];
  const outcome = stored.find((entry) => entry?.id === tier?.id) ?? tier;
  const dc = Number(check?.data?.dc);
  const base = Number.isFinite(dc) ? dc : null;
  const band = tier ? bandOf(outcome, routed, base, text, { offset: false }) : '';
  return { name: label, band, meets: !isFloorTier(outcome, routed) };
}

/** Why a refused roll awards nothing: the router's reading of the draft, else the engine's. */
function refusedNote(state, label, groups, result, text) {
  if (state.state === 'shared') {
    const names = state.sets.map((index) => gatheringSetName(groups[index], index, text));
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.SharedNote',
      '{tier} is assigned to {sets}, so a player’s attempt is refused before it costs anything. Keep it on one set.',
      { tier: label, sets: names.join(', ') }
    );
  }
  if (state.state === 'unassigned') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.UnassignedNote',
      '{tier} is assigned to no result set, so a player’s attempt is refused before it costs anything. Assign {tier} to a set to award it.',
      { tier: label }
    );
  }
  return String(result?.message ?? '');
}

/**
 * The rail's reading of a held Routed attempt, or null before a roll or with no total:
 * `{ chip, rows, note, reached, summary }`. `chip` is `{ label, tone, state }`, `state` one of
 * `granted`, `failed` and `refused`; `rows` are the outcome reached and what it awards; `reached`
 * names the band for the maths line; `summary` is the live region's sentence after the chip.
 */
export function routedTryReading({ task, system, result, text }) {
  const check = tryCheck(result);
  if (!check || result?.refusal === 'start') return null;
  const groups = asArray(task?.resultGroups);
  const tier = reachedTier(check, gatheringRoutedTiers(system?.gatheringCraftingCheck));
  const label = tier?.label ?? (String(check.outcome ?? '').trim() || '?');
  const [state] = tier ? routedTierStates([tier], groups) : [{ state: 'unnamed', sets: [] }];
  const nothing = text('FABRICATE.Admin.Manager.Environment.Tasks.Try.Nothing', 'Nothing');
  const chip = (state, key, fallback, tone) => ({ label: text(key, fallback), tone, state });
  const refused =
    Boolean(result?.refusal) || state.state === 'unassigned' || state.state === 'shared';
  const granted = !refused && result?.outcome?.status === 'succeeded' && result?.awards === true;
  const awarded = !refused && result?.awards === true ? asArray(result.outcome?.resultGroups) : [];
  const awards = awarded.length > 0 ? quotedSets(groups, awarded, text) : nothing;
  const head = refused
    ? chip('refused', 'FABRICATE.Admin.Manager.Environment.Tasks.Try.Refused', 'Refused', 'danger')
    : granted
      ? chip(
          'granted',
          'FABRICATE.Admin.Manager.Environment.Tasks.Try.Granted',
          'Granted',
          'positive'
        )
      : chip('failed', 'FABRICATE.Admin.Manager.Environment.Tasks.Try.Failed', 'Failed', 'danger');
  const note = refused
    ? refusedNote(state, label, groups, result, text)
    : granted
      ? ''
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Try.FailedNote',
          '{tier} is a failing outcome, so the attempt fails.',
          { tier: label }
        );
  return {
    chip: head,
    rows: [
      {
        id: 'outcome',
        icon: 'fas fa-code-branch',
        label: text('FABRICATE.Admin.Manager.Environment.Tasks.Try.Outcome', 'Outcome'),
        value: label,
      },
      {
        id: 'awards',
        icon: 'fas fa-box-open',
        label: text('FABRICATE.Admin.Manager.Environment.Tasks.Try.Awards', 'Awards'),
        value: awards,
        danger: refused,
      },
    ],
    note,
    reached: reachedBand(tier, label, system, check, text),
    summary: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.RoutedSummary',
      'Outcome {tier}, awards {awards}.',
      { tier: label, awards }
    ),
  };
}
