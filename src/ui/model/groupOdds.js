/**
 * The group odds (resolution-modes § Group Odds): the exact chance that a group check succeeds,
 * for a single roll, for one person making the whole check, with the fewest helpers and with full
 * help, for one roll or for stages (the separate rolls of a staged check). Every figure is a convolution of listed outcomes, never a sample, and triggers are
 * ignored. The previewed character's roll data and modifiers stand for every roller.
 *
 * The answer for a set of subjects averages evenly over the subjects that are switched on. A
 * subject whose odds cannot be listed is left out and named with its reason; when none can be
 * listed the answer is null, never 0. A progressive check has no chance to pass, so it answers
 * the mean number of results recovered, averaged separately.
 */
import { resolveActiveCraftingCheckFormula } from '../../systems/checkModifierResolver.js';
import { craftingCheckAnchorDc, selectedCheckTier } from '../../systems/craftingCheckRefusal.js';
import { isGroupSubject } from '../../systems/groupCheck/groupSettings.js';
import { resolveSalvageCheck } from '../../systems/salvageCheckUsability.js';

import {
  GROUP_ODDS_WORK_LIMIT,
  GroupOddsWorkLimit,
  WorkBudget,
  helpTotal,
  join,
  mapScores,
  stageTotal,
} from './groupOddsMath.js';
import {
  buildRollPlan,
  chanceToPass,
  helperScalar,
  meanResults,
  helperMark,
  marginOver,
  reaches,
  scoreSpread,
  unknown,
} from './groupOddsPlan.js';

export { GROUP_ODDS_WORK_LIMIT } from './groupOddsMath.js';

/** The record a subject's check is graded against, as the engine resolves it. */
function recordFor(kind, draft, subject) {
  if (kind === 'crafting') {
    const tier = selectedCheckTier(draft, subject);
    return {
      id: tier?.id ?? '__default',
      name: tier?.name ?? '',
      dc: craftingCheckAnchorDc(draft, subject),
      adjustment: tier?.adjustment ?? null,
      successes: tier?.successes ?? null,
    };
  }
  const override = subject?.salvage?.dcOverride;
  const own = Number(draft?.dc);
  const dc = Number.isFinite(override)
    ? Math.trunc(override)
    : Number.isFinite(own)
      ? Math.trunc(own)
      : 15;
  return {
    id: '__default',
    name: '',
    dc,
    adjustment: subject?.salvage?.adjustmentOverride ?? null,
    successes: subject?.salvage?.successesOverride ?? null,
  };
}

function checkDraft(system, kind) {
  return kind === 'crafting'
    ? resolveActiveCraftingCheckFormula(system).config
    : resolveSalvageCheck(system).config;
}

/** How one set of scores reads: a chance to pass, or the mean results a progressive check recovers. */
function measurer(context, plan, family, budget) {
  if (plan.kind === 'progressive') {
    const difficulties = context.resultDifficulties?.(context.subject);
    if (!Array.isArray(difficulties) || difficulties.length === 0) return null;
    const awardMode = context.draft?.awardMode || 'equal';
    return (scores, read) => meanResults(scores, { difficulties, awardMode }, read, budget);
  }
  return (scores, read) => chanceToPass(plan, family, scores, read, budget);
}

function oneRollOdds({ context, settings, budget }) {
  const base = buildRollPlan({ context });
  const spread = scoreSpread({ context, built: base, budget });
  if (!spread.ok) return spread;
  const { plan } = base;
  const measure = measurer(context, plan, spread.family, budget);
  if (!measure) return unknown('no-result-order');
  const { help } = settings;
  const cap = help.cap ?? null;
  const measureWith = (count) => {
    if (count === 0) return measure(spread.scores);
    if (help.method === 'modifier' || plan.kind === 'progressive') {
      const per = helperScalar(plan, context.actor, context.Roll);
      const extra = Math.min(cap ?? Infinity, per * count);
      const helped = scoreSpread({
        context,
        built: buildRollPlan({ context, help: extra }),
        budget,
      });
      return helped.ok ? measure(helped.scores) : null;
    }
    const mark = helperMark(plan, spread.family);
    budget.spend(spread.scores.size);
    const each = mapScores(spread.scores, (score) => {
      if (!reaches(mark, score)) return 0;
      return help.adds === 'margin' ? marginOver(mark, score) : help.amount;
    });
    return measure(join(spread.scores, helpTotal(each, count, cap, budget), budget));
  };
  const single = measure(spread.scores);
  return {
    ok: true,
    measure: plan.kind === 'progressive' ? 'results' : 'chance',
    single,
    alone: onePersonCanFinish(settings) ? single : null,
    fewest: measureWith(help.min),
    full: measureWith(help.max),
  };
}

/**
 * Whether one person can complete the whole group check: never under `required`, and never when
 * the final roll waits for helpers.
 */
function onePersonCanFinish(settings) {
  return settings.level !== 'required' && settings.help.min < 1;
}

function stageOdds({ context, settings, budget }) {
  const stages = settings.stages;
  const lone = buildRollPlan({ context });
  const singleSpread = scoreSpread({ context, built: lone, budget });
  if (!singleSpread.ok) return singleSpread;
  const singleMeasure = measurer(context, lone.plan, singleSpread.family, budget);
  if (!singleMeasure) return unknown('no-result-order');
  const spreadFor = (forced) => {
    const spreads = [];
    for (const stage of stages) {
      const built = buildRollPlan({ context, modifierIds: stage.modifierIds, forced });
      const spread = scoreSpread({ context, built, budget });
      if (!spread.ok) return spread;
      spreads.push({ ...spread, plan: built.plan });
    }
    const [first] = spreads;
    const measure = measurer(context, first.plan, first.family, budget);
    if (!measure) return unknown('no-result-order');
    const average = settings.combine === 'average';
    const read = average ? (x) => x / stages.length : undefined;
    const total = stageTotal(
      spreads.map((s) => s.scores),
      budget
    );
    return { ok: true, value: measure(total, read) };
  };
  const group = spreadFor(false);
  if (!group.ok) return group;
  let alone = group.value;
  if (settings.sameCharacter === 'refused' || settings.level === 'required') alone = null;
  else if (settings.sameCharacter === 'disadvantage') {
    const forced = spreadFor(true);
    if (!forced.ok) return forced;
    alone = forced.value;
  }
  const first = buildRollPlan({ context, modifierIds: stages[0].modifierIds }).plan;
  return {
    ok: true,
    measure: first.kind === 'progressive' ? 'results' : 'chance',
    single: singleMeasure(singleSpread.scores),
    alone,
    fewest: group.value,
    full: group.value,
  };
}

/**
 * The odds of one subject's group check, from its effective settings:
 * `{ ok: true, measure, single, alone, fewest, full, work }` or `{ ok: false, reason, work }`:
 * - `single` is one ordinary, unaided roll of the check, for a one-roll and a staged check alike.
 * - `alone` is one person doing it all from the start (a check opened `starterOnly`): the roll with
 *   no help, or every stage rolled by that person, who takes forced disadvantage on every stage,
 *   the first included, under `sameCharacter: disadvantage`. It is null where one person may not
 *   complete the check: under `level: required`; on a one-roll check when `help.min` is 1 or more;
 *   on a staged check under `sameCharacter: refused`.
 * - `fewest` and `full` assume `help.min` and `help.max` helpers on a one-roll check; on a staged
 *   check every stage is rolled by a different person, and both equal that figure.
 * Help, its cap and who may finish come from `settings`, which belong to the check, so the
 * subjects of one check cannot differ on who may finish.
 * `workLimit` bounds the convolution cost.
 */
export function subjectGroupOdds({
  system,
  kind,
  subject,
  settings,
  slot,
  evaluation,
  actor = null,
  Roll = globalThis.Roll,
  resultDifficulties = null,
  workLimit = GROUP_ODDS_WORK_LIMIT,
}) {
  const draft = checkDraft(system, kind);
  const budget = new WorkBudget(workLimit);
  const context = {
    system,
    kind,
    subject,
    actor,
    slot,
    evaluation,
    draft,
    record: recordFor(kind, draft, subject),
    Roll,
    resultDifficulties,
  };
  try {
    const answer =
      settings.rollShape === 'stages' && settings.stages.length > 1
        ? stageOdds({ context, settings, budget })
        : oneRollOdds({ context, settings, budget });
    return { ...answer, work: budget.spent };
  } catch (error) {
    if (!(error instanceof GroupOddsWorkLimit)) throw error;
    return { ...unknown('work-limit'), work: budget.spent };
  }
}

function average(values) {
  const present = values.filter((value) => value !== null && value !== undefined);
  return present.length === 0 ? null : present.reduce((a, b) => a + b, 0) / present.length;
}

function summarise(answers) {
  if (answers.length === 0) return null;
  return {
    subjects: answers.length,
    single: average(answers.map((a) => a.single)),
    alone: average(answers.map((a) => a.alone)),
    fewest: average(answers.map((a) => a.fewest)),
    full: average(answers.map((a) => a.full)),
  };
}

/**
 * The odds across `subjects` (recipes or components) of a check:
 * `{ chance, results, unknown, off }`. `chance` and `results` are each `{ subjects, single, alone, fewest, full }`.
 * `chance` averages the chance to pass and `results` the mean results recovered; each is null when no subject gave one. `unknown` lists
 * `{ id, reason }` for each switched-on subject left out, and `off` the ids that are not group subjects.
 */
export function groupOdds({ system, kind, subjects, actor = null, ...options }) {
  const chance = [];
  const results = [];
  const left = [];
  const off = [];
  for (const subject of subjects ?? []) {
    const group = isGroupSubject({ kind, system, subject });
    if (!group) {
      off.push(subject?.id ?? null);
      continue;
    }
    const answer = subjectGroupOdds({
      system,
      kind,
      subject,
      settings: group.effective,
      slot: group.slot,
      evaluation: group.evaluation,
      actor,
      ...options,
    });
    if (answer.ok) (answer.measure === 'results' ? results : chance).push(answer);
    else left.push({ id: subject?.id ?? null, reason: answer.reason });
  }
  return { chance: summarise(chance), results: summarise(results), unknown: left, off };
}
