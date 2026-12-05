/**
 * The Preview's action cards (`ui-entity-editors` § Iterative Recipe Preview): the journal
 * `ActionCard`'s card for each allowed action, with the GM's sub-line, an effect line read from dry
 * resolutions, one per choosable check outcome, each passing `refusingRollDie`, so building a card
 * draws no die, and the materials it uses up, every one counted as held (issue 3070).
 */
import { actorRollData } from '../../../../../../../systems/checkTarget.js';
import {
  iterativeCheckOff,
  landedCheckSummary,
} from '../../../../../../../systems/iterative/checkLanding.js';
import { refusingRollDie } from '../../../../../../../systems/iterative/expression.js';
import {
  applyingEffects,
  resolveAttempt,
} from '../../../../../../../systems/iterative/resolveAttempt.js';
import { localizeWith } from '../../../../../../../utils/localizeWithFallback.js';
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
import {
  deltaChips,
  outcomeNames,
} from '../../../../../../presenters/iterative/iterativeAttempts.js';
import {
  allowedActions,
  cardViews,
} from '../../../../../../presenters/iterative/iterativeCards.js';
import { namedMaterials } from '../../../../../../presenters/iterative/iterativeMaterials.js';
import {
  iterativeRefusalCopy,
  withoutUnspent,
} from '../../../../../../presenters/iterative/iterativeRefusalCopy.js';
import { commaText } from '../../../../../../presenters/iterative/iterativeRuleText.js';
import { cloneRollData } from '../../../checks/checkPreview.js';
import { formatSigned } from '../../../checks/checksCopy.js';
import { effectSummary } from '../../../iterative/iterativeEffectCopy.js';

import { choosablePreviewOutcomes, chosenCheckSummary } from './previewCheck.js';

const K = Object.freeze({
  take: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Take',
  takeBusy: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TakeBusy',
  rolling: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardRolling',
  noChange: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoChange',
  takeAt: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TakeAt',
  takeAtBusy: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TakeAtBusy',
  outcome: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EffectOutcome',
  single: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EffectSingle',
  fxKey: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.FxKey',
  uses: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Uses',
  or: 'FABRICATE.App.Journal.Iterative.List.Or',
  generic: 'FABRICATE.App.Journal.Reason.OperationFailed',
});

/**
 * The sub-line: the card's own note, except a setup fault, which reads in the GM's words.
 */
function noteOf(card, ctx) {
  const { localize } = ctx;
  if (card.note !== 'setup') return { text: card.noteText ?? '', tone: card.noteTone };
  const result = { success: false, reason: card.reason, detail: card.setupDetail };
  const sentence = iterativeRefusalCopy(result, {
    card,
    counters: ctx.counterLabels,
    localize,
    generic: localize(K.generic),
    audience: 'gm',
  });
  return { text: withoutUnspent(sentence, localize), tone: 'muted' };
}

/**
 * What one dry resolution of `action` at `check` changes, or, when refused, the effects that
 * would apply at that outcome (every authored effect with no check).
 */
function outcomeReading(action, check, ctx) {
  const { state, stepTerms, rollData, prerequisiteRollData, labels, localize } = ctx;
  // A card reads counter deltas only, so it never advances the circumstance and draws no die for it.
  const input = {
    state,
    action,
    stepTerms,
    rollData,
    prerequisiteRollData,
    check,
    rollDie: refusingRollDie,
    advance: false,
  };
  const outcome = resolveAttempt(input);
  if (!outcome.ok) {
    const say = (key, fallback) => localizeWith(localize, key, undefined, fallback);
    const effects =
      check === null
        ? arrayOrEmpty(action.effects)
        : applyingEffects({ state, action, stepTerms, check });
    const statusLabel = (id) =>
      arrayOrEmpty(stepTerms.statuses).find((status) => status.id === id)?.label ?? id;
    const summaries = effects.map((effect) =>
      effectSummary(
        effect,
        {
          counterLabel: labels.counter(effect?.target?.counterId),
          statusLabel: statusLabel(effect?.target?.statusId),
        },
        say
      )
    );
    const words = summaries.length > 0 ? commaText(summaries, localize) : localize(K.noChange);
    return { refused: true, changed: [], text: words };
  }
  const chips = deltaChips(outcome.entry.changed, { labels, localize });
  const words = commaText(
    chips.map((chip) => chip.label),
    localize
  );
  return { refused: false, changed: chips, text: words || localize(K.noChange) };
}

/** The one counter every outcome changes alone, or `null`. */
function singleCounter(readings) {
  if (readings.some((reading) => reading.refused)) return null;
  const ids = new Set(readings.flatMap((reading) => reading.changed.map((chip) => chip.counterId)));
  return ids.size === 1 ? [...ids][0] : null;
}

const signed = (delta) => (delta === 0 ? '0' : formatSigned(delta, { plus: true }));

/** The collapsed line: one text when every outcome reads alike, else the amounts while the key shows. */
function effectLine(readings, perOutcome, { labels, localize }, keyed) {
  if (new Set(readings.map((reading) => reading.text)).size === 1) return readings[0].text;
  const counterId = keyed ? singleCounter(readings) : null;
  if (!counterId) return perOutcome.join(' · ');
  const values = readings.map((reading) => signed(reading.changed[0]?.delta ?? 0)).join(' / ');
  return localize(K.single, { counter: labels.counter(counterId), values });
}

const NO_CHECK_CASES = Object.freeze([{ id: '', outcome: '', check: null }]);

/**
 * `{ line, detail, choices }`: the collapsed effect line, every outcome's full reading, and the
 * outcomes the card's press may choose, each `{ id, name, text }` (none while the check is off).
 */
function effectOf(action, ctx, { cases: rolled, keyed }) {
  const rolls = rolled.length > 0;
  const cases = rolls ? rolled : NO_CHECK_CASES;
  const readings = cases.map(({ id, outcome, check }) => ({
    id,
    outcome,
    ...outcomeReading(action, check, ctx),
  }));
  const perOutcome = readings.map((reading) =>
    ctx.localize(K.outcome, { outcome: reading.outcome, changes: reading.text })
  );
  const detail = rolls ? perOutcome.join('\n') : readings[0].text;
  const choosing = rolls && !iterativeCheckOff(ctx.stepTerms?.check);
  const choices = choosing
    ? readings.map(({ id, outcome, text }) => ({ id, name: outcome, text }))
    : [];
  return { line: effectLine(readings, perOutcome, ctx, keyed), detail, choices };
}

/**
 * The card's one "Uses {materials}" chip in ActionCard's `options: null` form, the materials
 * comma-joined and each one's options "or"-joined, so no material reads as two.
 */
function usesOf(action, { names, localize }) {
  const alternatives = (labels) =>
    labels.slice(1).reduce((first, last) => localize(K.or, { first, last }), labels[0] ?? '');
  const materials = namedMaterials(action, names, localize).map((material) =>
    alternatives(material.options.map((option) => option.label))
  );
  if (materials.length === 0) return [];
  const label = localize(K.uses, { materials: commaText(materials, localize) });
  return [{ id: 'uses', label, options: null }];
}

function previewCard(card, ctx, shared) {
  const action = ctx.stepTerms.actions.find((entry) => entry?.id === card.actionId);
  const { localize } = ctx;
  const note = noteOf(card, ctx);
  const { choices, ...effect } = effectOf(action, ctx, shared.get(action.id));
  const [only] = choices.length === 1 ? choices : [null];
  return {
    actionId: card.actionId,
    // Only a Roll-mode press waits, on its check, and a dry run saves nothing.
    card: { ...card, noteTone: note.tone, busyNote: localize(K.rolling) },
    note: note.text,
    effect,
    choices,
    materials: usesOf(action, ctx),
    ariaLabel: {
      ready: localize(K.take, { action: card.name }),
      busy: localize(K.takeBusy, { action: card.name }),
      // Choose mode takes a lone outcome with no question, so its name states that outcome.
      ...(only && {
        takeAt: {
          ready: localize(K.takeAt, { action: card.name, outcome: only.name }),
          busy: localize(K.takeAtBusy, { action: card.name, outcome: only.name }),
        },
      }),
    },
  };
}

/** The cases a rolling `action` reads: its own plan's choosable outcomes, or the one Landing Outcome while the check is off. */
function checkCases(ctx, action) {
  if (action.check !== 'roll') return [];
  if (iterativeCheckOff(ctx.stepTerms?.check)) {
    const routed = ctx.terms?.craftingCheck?.routed ?? null;
    const landed = landedCheckSummary(ctx.stepTerms.check, routed);
    const outcome =
      outcomeNames(ctx.terms.craftingCheck).get(landed?.outcomeId) || landed?.outcomeId;
    return landed ? [{ id: landed.outcomeId, outcome, check: landed }] : [];
  }
  const plan = ctx.planFor(action);
  return choosablePreviewOutcomes(plan).map((outcome) => ({
    id: outcome.id,
    outcome: outcome.name,
    check: chosenCheckSummary(plan, outcome.id),
  }));
}

/**
 * The plan of each rolling action the step allows, as its own difficulty rolls it. Choose mode is
 * offered while any one of them has a choosable outcome, so `others` gates that offer.
 */
export const rollingPlans = ({ stepTerms, planFor }) =>
  allowedActions(stepTerms)
    .filter((action) => action.check === 'roll')
    .map((action) => planFor(action));

/**
 * The outcome names the key line reads, or `[]` for none: only while the check is on and every
 * rolling action's choosable outcomes are non-empty and identical, compared as ordered `id:name`.
 */
function sharedOutcomeNames(ctx, shared) {
  if (iterativeCheckOff(ctx.stepTerms?.check)) return [];
  const lists = allowedActions(ctx.stepTerms)
    .filter((action) => action.check === 'roll')
    .map((action) => shared.get(action.id).cases);
  const identity = (cases) => cases.map(({ id, outcome }) => `${id}:${outcome}`).join('|');
  const [first] = lists;
  const alike =
    lists.length > 0 &&
    lists.every((cases) => cases.length > 0 && identity(cases) === identity(first));
  return alike ? first.map(({ outcome }) => outcome) : [];
}

/**
 * `{ cards, allowed, fxKey }` of the running step `state`: one card per allowed action, how many
 * the step allows, and the key to the outcome amounts, `''` unless every rolling action takes the
 * same outcomes. `ctx` holds the dry run's `state`, `stepTerms`, `actor`, the GM's `labels`,
 * `counterLabels`, `planFor(action)` (the plan the action's own difficulty rolls), the
 * material `names` and `localize`.
 */
export function previewCards(ctx) {
  const rollData = cloneRollData(ctx.actor);
  const context = {
    ...ctx,
    rollData,
    prerequisiteRollData: actorRollData(ctx.actor),
    checkName: ctx.terms?.craftingCheck?.routed?.name,
  };
  const views = ctx.state
    ? cardViews(
        { ...context, takeAction: true, ended: false, waiting: false, availableAt: null },
        { setupDetail: true }
      )
    : [];
  const shared = new Map(
    allowedActions(ctx.stepTerms).map((action) => [action.id, { cases: checkCases(ctx, action) }])
  );
  const outcomes = sharedOutcomeNames(ctx, shared);
  for (const entry of shared.values()) entry.keyed = outcomes.length > 0;
  const fxKey =
    outcomes.length > 0 ? ctx.localize(K.fxKey, { outcomes: outcomes.join(' / ') }) : '';
  return {
    cards: views.map((card) => previewCard(card, context, shared)),
    allowed: allowedActions(ctx.stepTerms).length,
    fxKey,
  };
}
