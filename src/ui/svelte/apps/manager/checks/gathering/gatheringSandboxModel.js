/**
 * The Checks rail's gathering sandbox, as words: the system a roll reads with the staged check in
 * it, the task and place choices, and what one engine attempt did, its fired note, its d100 drop
 * rules and its "What happens" rows. Pure; every string comes through `localizeOr`.
 */
import {
  gatheringBaseDc,
  gatheringTaskDifficulty,
} from '../../../../../../systems/gatheringCheckTarget.js';
import { normalizeCheckEvaluation } from '../../../../../../systems/normalize/checkEvaluation.js';
import { plural } from '../../../../../presenters/iterative/iterativeRest.js';
import { localizeOr } from '../../../../util/localizeOr.js';
import { triggerDiceGroups } from '../checkTriggerPresets.js';
import { summariseRule, TIER_LIST_JOIN } from '../checkTriggerSummary.js';
import { environmentComposes } from '../forcedEventReadiness.js';

const formatSigned = (n) => (n > 0 ? `+${n}` : String(n).replace('-', '\u{2212}'));

/** `system` with every staged gathering slot in its check, as the sandbox's attempt reads it. */
export function sandboxSystem(system, drafts) {
  const saved = system?.gatheringCraftingCheck ?? {};
  return {
    ...system,
    gatheringCraftingCheck: {
      ...saved,
      ...drafts.failureCosts,
      enabled: drafts.active !== false,
      simple: drafts.simple ?? saved.simple,
      routed: drafts.routed ?? saved.routed,
      progressive: drafts.progressive ?? saved.progressive,
      d100: drafts.d100 ?? saved.d100,
    },
  };
}

/** The staged drop rules an attempt reads over its place's own, or null when none is staged. */
export function sandboxRules(drafts) {
  return drafts?.dropModifierMode ? { dropModifierMode: drafts.dropModifierMode } : null;
}

/**
 * The difficulty the chosen task is graded at, as a Preview-as record: its own DC override, else
 * its tier's, else the check's, by the engine's one reader. Only Simple and Routed read a DC.
 */
export function sandboxRecord(slot, task, mode) {
  if (!task || !['simple', 'routed'].includes(mode)) return null;
  const difficulty = gatheringTaskDifficulty(slot, task);
  return {
    id: `task:${task.id}`,
    name: task.name || task.id,
    dc: gatheringBaseDc(slot, task),
    adjustment: difficulty.adjustmentOverride,
    successes: difficulty.successesOverride,
  };
}

/**
 * A Progressive task's order as the engine spends it: its first success set's results, each at
 * its component's difficulty. A result with no difficulty leaves no order, as the engine refuses.
 */
export function sandboxOrder(task, components = []) {
  const set = (task?.resultGroups ?? []).find((group) => group?.role !== 'failure');
  const difficulties = (set?.results ?? []).map((result) => {
    const id = result?.componentId ?? result?.systemItemId;
    const difficulty = Number(components.find((component) => component?.id === id)?.difficulty);
    return Number.isFinite(difficulty) ? difficulty : null;
  });
  return {
    difficulties: difficulties.includes(null) ? [] : difficulties,
    fromTask: true,
  };
}

/** Where the attempt rolls, said only while no picker names it: one place, or none at all. */
function placeLine(places, place) {
  if (places.length > 1) return '';
  if (!place) {
    return localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.NoPlace',
      'No environment uses this task, so no biome, weather or time modifier applies.'
    );
  }
  return localizeOr(
    'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.PlaceIn',
    'In {environment}',
    {
      environment: place.name || place.id,
    }
  );
}

/**
 * The tasks the sandbox offers, the chosen one, the enabled places of `systemId` that compose it,
 * and the chosen place: each choice falls back to the first offered.
 */
export function sandboxChoices({ tasks, environments, systemId, taskId, environmentId }) {
  const offered = (Array.isArray(tasks) ? tasks : []).filter((task) => task?.enabled !== false);
  const task = offered.find((entry) => entry.id === taskId) ?? offered[0] ?? null;
  const places = (Array.isArray(environments) ? environments : []).filter(
    (place) =>
      place?.enabled !== false &&
      String(place?.craftingSystemId) === String(systemId) &&
      task &&
      environmentComposes(place, task, 'task')
  );
  const place = places.find((entry) => entry.id === environmentId) ?? places[0] ?? null;
  const option = (record) => ({ value: record.id, label: record.name || record.id });
  return {
    task,
    place,
    taskOptions: offered.map(option),
    placeOptions: places.map(option),
    placeLine: placeLine(places, place),
  };
}

/** The sentence context the trigger list states its rules in, for the slot `mode` rolls. */
function summaryContext(mode, slot, events) {
  const evaluation = normalizeCheckEvaluation(slot?.evaluation);
  const fixed = slot?.type === 'fixed';
  const outcomes = mode === 'routed' ? (fixed ? slot?.fixedOutcomes : slot?.relativeOutcomes) : [];
  return {
    diceGroups:
      mode === 'd100'
        ? []
        : triggerDiceGroups({ evaluation, rollFormula: slot?.rollFormula }, localizeOr),
    tierNames: Object.fromEntries((outcomes ?? []).map((tier) => [tier.id, tier.name])),
    tierJoin: localizeOr(TIER_LIST_JOIN.key, TIER_LIST_JOIN.fallback),
    counting: mode !== 'd100' && evaluation.product === 'count',
    progressive: mode === 'progressive',
    eventNames: Object.fromEntries((events ?? []).map((event) => [event?.id, event?.name])),
  };
}

/** The first fired trigger's sentence and how many more fired, or null when none fired. */
function firedNote(result, { mode, slot, events }) {
  const triggers = slot?.checkBreakage?.triggers ?? [];
  const fired = (result.firedIds ?? []).map((id) => triggers.find((trigger) => trigger?.id === id));
  const [first, ...rest] = fired.filter(Boolean);
  if (!first) return null;
  const more =
    rest.length === 1
      ? localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.MoreFiredOne',
          '+1 more trigger fired'
        )
      : localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.MoreFired',
          '+{n} more triggers fired',
          { n: rest.length }
        );
  return {
    kind: 'fired',
    sentence: summariseRule(first, summaryContext(mode, slot, events)),
    more: rest.length > 0 ? more : '',
  };
}

/** d100's thrown rows: each final chance as listed, and whether the face reached it. */
function dropRows(result, components) {
  if (result.mode !== 'd100') return [];
  const named = (row) => components.find((component) => component?.id === row.componentId)?.name;
  return (result.outcome?.checkResult?.itemRows ?? []).map((row) => ({
    id: row.resultRowId ?? row.id,
    label: localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.DropRow',
      '{name} · {chance}%',
      {
        name: row.name || named(row) || row.componentId || row.id,
        chance: Math.round(Number(row.finalDropRate) || 0),
      }
    ),
    hit: row.dropped === true,
  }));
}

/** What the attempt awards, in its mode's words; a failure names its set only when it is awarded. */
function resultMeta(result, mode) {
  const { status, checkResult, resultGroups = [] } = result.outcome ?? {};
  if (status === 'failed') {
    return result.awards === true
      ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.FailureSet', 'The Failure set')
      : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Nothing', 'Nothing');
  }
  if (mode === 'd100') {
    const hits = (checkResult?.itemRows ?? []).filter((row) => row.dropped === true).length;
    if (hits === 0)
      return localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Nothing', 'Nothing');
    return plural(
      hits,
      localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.DropsOne', '1 drop rule hit'),
      localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Drops', '{n} drop rules hit', {
        n: hits,
      })
    );
  }
  if (mode === 'routed')
    return localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Tier',
      '{tier}: its result set',
      { tier: checkResult?.outcome ?? '' }
    );
  if (mode === 'progressive') {
    const n = resultGroups.length;
    return plural(
      n,
      localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.StagesOne', '1 stage awarded'),
      localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Stages', '{n} stages awarded', {
        n,
      })
    );
  }
  return localizeOr(
    'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.SuccessSet',
    'The Success set'
  );
}

/** One "What happens" row. */
const row = (id, icon, label, meta, tone = 'neutral') => ({ id, icon, label, meta, tone });

/** What the attempt's events did: none without a place, else each one it drew, named. */
function eventMeta(result, events, place) {
  if (!place) {
    return localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.EventNoPlace',
      'None, with no environment'
    );
  }
  const names = Object.fromEntries((events ?? []).map((event) => [event?.id, event?.name]));
  const drawn = (result.outcome?.checkResult?.events ?? []).filter((event) => event?.id);
  if (drawn.length === 0) {
    return localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.EventNone',
      'None happened'
    );
  }
  return drawn
    .map((event) => {
      const name = names[event.id] ?? event.name ?? event.id;
      return event.forced
        ? localizeOr(
            'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.EventForced',
            '“{event}” forced',
            { event: name }
          )
        : localizeOr(
            'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.EventDrawn',
            '“{event}” happened',
            { event: name }
          );
    })
    .join(', ');
}

/** The attempt's result, stamina, node and event, each only where the system has it. */
function whatHappens(result, mode, events, place) {
  const failed = result.outcome?.status === 'failed';
  const rows = [
    row(
      'result',
      'fas fa-box-open',
      localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Result', 'Result'),
      resultMeta(result, mode),
      failed ? 'danger' : 'success'
    ),
  ];
  const { stamina, node } = result;
  if (stamina?.enabled) {
    const spent = localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Spent',
      '{n} spent',
      { n: stamina.spent }
    );
    const meta = stamina.fromTriggers
      ? localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.SpentTriggered',
          '{n} spent, {delta} from a trigger',
          {
            n: stamina.spent,
            delta: formatSigned(-stamina.fromTriggers),
          }
        )
      : spent;
    rows.push(
      row(
        'stamina',
        'fas fa-bolt',
        localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Stamina', 'Stamina'),
        meta
      )
    );
  }
  if (node?.enabled) {
    const meta = node.used
      ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.NodeUsed', 'Uses a unit')
      : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.NodeUntouched', 'Untouched');
    rows.push(
      row(
        'node',
        'fas fa-mountain',
        localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Node', 'Node'),
        meta
      )
    );
  }
  rows.push(
    row(
      'event',
      'fas fa-masks-theater',
      localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Event', 'Event'),
      eventMeta(result, events, place)
    )
  );
  return rows;
}

/** The rail's outcome card for a d100 attempt, in the readout's own shape. */
function d100Readout(result, preview) {
  const rows = result.outcome?.checkResult?.itemRows ?? [];
  const hits = rows.filter((entry) => entry.dropped === true).length;
  const failedBy = result.outcome?.checkResult?.failedBy?.rule ?? null;
  const failed = result.outcome?.status === 'failed';
  let detail = localizeOr(
    'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.RewardRule',
    'Rewards follow the system’s reward rule.'
  );
  if (failedBy) {
    detail =
      failedBy === 'trigger'
        ? localizeOr(
            'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.FailedByTrigger',
            'A trigger failed the attempt.'
          )
        : localizeOr(
            'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.FailedByRule',
            'The failure rule failed the attempt.'
          );
  }
  let title = localizeOr(
    'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.NoHits',
    'No drop rule hit'
  );
  let icon = 'fas fa-xmark';
  if (failed) {
    title = localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Failed',
      'The attempt failed'
    );
    icon = 'fas fa-ban';
  } else if (hits > 0) {
    title = resultMeta(result, 'd100');
    icon = 'fas fa-check';
  }
  const { data, roll } = result.outcome?.checkResult ?? {};
  // The attempt's one d100: the face its triggers read, else the roll its drop rules share.
  const face = data?.d100Face ?? roll;
  return {
    ...preview,
    medallion: Number.isInteger(face) ? { value: String(face), caption: 'd100' } : null,
    rollLabel: localizeOr('FABRICATE.Admin.Manager.Checks.Simulator.RollAgain', 'Roll again'),
    breakdown: '',
    total: String(hits),
    totalValue: hits,
    targetLine: localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.HitsOf',
      'of {total} drop rules hit',
      { total: rows.length }
    ),
    card: {
      tone: failed || hits === 0 ? 'danger' : 'success',
      icon,
      title,
      detail,
    },
  };
}

/** Progressive's card states what the engine awarded, never the page's own spend of the roll. */
function progressiveCard(result) {
  const failed = result.outcome?.status === 'failed';
  return {
    tone: failed ? 'danger' : 'success',
    icon: failed ? 'fas fa-circle-xmark' : 'fas fa-circle-check',
    title: resultMeta(result, 'progressive'),
    detail: '',
  };
}

/** d100 rolls no formula and reads no character value, so its card is always ready to roll. */
const d100Base = (preview) => ({
  ...preview,
  kind: 'd100',
  hasFormula: true,
  unreadable: false,
  resolved: true,
  dynamicNote: null,
  abstain: null,
  additionalDice: null,
});

/** Why a refused attempt did not resolve, in one short sentence. */
function refusalDetail(result) {
  if (result.refusal === 'task') {
    return localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.RefusedTask',
      'There is no enabled task to roll. Add one to this system’s task library.'
    );
  }
  if (result.refusal === 'engine') {
    return localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.RefusedEngine',
      'Gathering is not running in this world yet, so nothing can roll.'
    );
  }
  return (
    result.message ||
    localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.RefusedUnknown',
      'The engine refused this attempt without saying why.'
    )
  );
}

/** The card for an attempt that did not resolve: no roll to show, and the reason why. */
function refusalReadout(result, base) {
  return {
    ...base,
    result,
    refusal: result.refusal,
    resolved: true,
    rollLabel: localizeOr('FABRICATE.Admin.Manager.Checks.Simulator.RollAgain', 'Roll again'),
    medallion: null,
    breakdown: '',
    total: '',
    totalValue: null,
    targetLine: '',
    count: null,
    award: null,
    note: null,
    drops: [],
    rows: [],
    card: {
      tone: 'danger',
      band: 'refused',
      icon: 'fas fa-ban',
      title: localizeOr(
        'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Refused',
        'This attempt can’t resolve'
      ),
      detail: refusalDetail(result),
    },
  };
}

/**
 * The readout the Outcome preview card draws for the sandbox: the route's own for a formula mode,
 * whose `result` is already the attempt's check, or d100's here; once rolled, its note is the
 * first fired trigger and its drop rules and "What happens" rows are the attempt's own. The
 * engine's attempt is the only award, so the route's own Progressive spend is dropped, and no
 * extra dice are offered, as the sandbox's attempt rolls none.
 * @param {?object} result `runGatheringSandbox`'s answer, null before a roll.
 * @param {object} context `preview`, the route's readout; `mode`; `slot`, the staged check whose
 *   triggers fired; the library `events` and `components`, for names; the chosen `place`.
 */
export function sandboxReadout(
  result,
  { preview, mode, slot, events = [], components = [], place = null }
) {
  const base = mode === 'd100' ? d100Base(preview) : { ...preview, additionalDice: null };
  if (!result) return { ...base, result: null };
  if (result.refusal) return refusalReadout(result, base);
  const fired = firedNote(result, { mode, slot, events });
  return {
    ...(mode === 'd100' ? { ...d100Readout(result, base), result } : base),
    // The numbers shown are the engine's attempt, not the page's reading of the formula.
    resolved: true,
    award: null,
    ...(mode === 'progressive' && { card: progressiveCard(result) }),
    note: fired ?? (mode === 'd100' ? null : preview.note),
    drops: dropRows(result, components),
    rows: whatHappens(result, mode, events, place),
  };
}
