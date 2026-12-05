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
  deltaText,
} from '../../../../../../presenters/iterative/iterativeCards.js';
import { namedMaterials } from '../../../../../../presenters/iterative/iterativeMaterials.js';
import {
  iterativeRefusalCopy,
  withoutUnspent,
} from '../../../../../../presenters/iterative/iterativeRefusalCopy.js';
import { commaText } from '../../../../../../presenters/iterative/iterativeRuleText.js';
import { cloneRollData } from '../../../checks/checkPreview.js';
import { formatSigned } from '../../../checks/checksCopy.js';
import {
  conditionCount,
  effectSummary,
  statusChangeLine,
} from '../../../iterative/iterativeEffectCopy.js';

import {
  choosablePreviewOutcomes,
  chosenCheckSummary,
  previewAgainst,
  previewCheckUsable,
} from './previewCheck.js';

const K = Object.freeze({
  take: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Take',
  takeBusy: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TakeBusy',
  rolling: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardRolling',
  noCheck: 'FABRICATE.App.Journal.Iterative.Card.NoCheck',
  noCost: 'FABRICATE.App.Journal.Iterative.Card.NoCost',
  rollsCheck: 'FABRICATE.App.Journal.Iterative.Card.Rolls',
  checkName: 'FABRICATE.App.Journal.Iterative.Card.CheckName',
  costs: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardCosts',
  cost: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardCost',
  rollsDc: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardRollsDc',
  rollsUnder: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardRollsUnder',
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

const SUB_LINE_NOTES = new Set(['rolls', 'none', 'hazard']);

/** "Rolls DC 10" or "Rolls under 12" while the action's own plan reads a target, else "Rolls the {check}", or "No check". */
function rollsText(card, ctx, action) {
  const { localize } = ctx;
  if (!card.check) return localize(K.noCheck);
  const plan = ctx.planFor(action);
  const { kind, target } = previewCheckUsable(plan) ? previewAgainst(plan) : {};
  const key = { over: K.rollsDc, under: K.rollsUnder }[kind];
  if (key && Number.isFinite(target)) return localize(key, { dc: target });
  return localize(K.rollsCheck, { check: ctx.checkName || localize(K.checkName) });
}

/** "Costs Heat 5, Integrity 3 · Rolls DC 10", led by the hazard that holds now. */
function subLine(card, ctx, action) {
  const { localize } = ctx;
  const costs = card.costs.map(({ counterId, amount }) =>
    localize(K.cost, { counter: ctx.labels.counter(counterId), amount })
  );
  const paid = costs.length > 0 ? localize(K.costs, { costs: commaText(costs, localize) }) : '';
  const lead = card.note === 'hazard' ? card.noteText : '';
  const free = card.noCost ? localize(K.noCost) : '';
  return [lead, paid || free, rollsText(card, ctx, action)].filter(Boolean).join(' · ');
}

/**
 * The sub-line: the card's own note, except a setup fault, which reads in the GM's words.
 */
function noteOf(card, ctx, action) {
  const { localize } = ctx;
  if (SUB_LINE_NOTES.has(card.note)) {
    return { text: subLine(card, ctx, action), tone: card.noteTone };
  }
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

const statusLabelOf = (stepTerms, id) =>
  arrayOrEmpty(stepTerms.statuses).find((status) => status.id === id)?.label ?? id;

const NUMERIC_AMOUNT = /^\d+(?:\.\d+)?$/;

/**
 * One refused effect in the card's own delta form ("Shape +8") when its amount is a numeric literal
 * and it applies every session, else the editor's full summary so no condition or formula is lost.
 */
function refusedEffectText(effect, { stepTerms, labels, say, localize }) {
  const amount = String(effect?.amount ?? '').trim();
  const counterId = effect?.target?.counterId;
  const plain = effect?.target?.kind !== 'status' && conditionCount(effect?.when) === 0;
  if (plain && NUMERIC_AMOUNT.test(amount) && labels.counter(counterId)) {
    return deltaText(effect.op ?? 'add', labels.counter(counterId), amount, localize);
  }
  const names = {
    counterLabel: labels.counter(counterId),
    statusLabel: statusLabelOf(stepTerms, effect?.target?.statusId),
  };
  return effectSummary(effect, names, say);
}

/** The refused card's reading: the effects that would apply, or "no change". */
function refusedReading(action, check, ctx) {
  const { state, stepTerms, labels, localize } = ctx;
  const say = (key, fallback) => localizeWith(localize, key, undefined, fallback);
  const effects =
    check === null
      ? arrayOrEmpty(action.effects)
      : applyingEffects({ state, action, stepTerms, check });
  const summaries = effects.map((effect) =>
    refusedEffectText(effect, { stepTerms, labels, say, localize })
  );
  const words = summaries.length > 0 ? commaText(summaries, localize) : localize(K.noChange);
  return { refused: true, changed: [], text: words };
}

/** The status effects one dry resolution applies or removes, in the editor's words. */
function statusReading(entry, { stepTerms, localize }) {
  const say = (key, fallback) => localizeWith(localize, key, undefined, fallback);
  return arrayOrEmpty(entry.statusChanges)
    .map((row) => statusChangeLine(row, statusLabelOf(stepTerms, row?.statusId), say))
    .filter(Boolean);
}

/**
 * What one dry resolution of `action` at `check` changes, or, when refused, the effects that
 * would apply at that outcome (every authored effect with no check).
 */
function outcomeReading(action, check, ctx) {
  const { state, stepTerms, rollData, prerequisiteRollData, labels, localize } = ctx;
  // The chips read counter deltas, so a card never advances the circumstance and draws no die for it.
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
  if (!outcome.ok) return refusedReading(action, check, ctx);
  const chips = deltaChips(outcome.entry.changed, { labels, localize });
  const statuses = statusReading(outcome.entry, ctx);
  const words = commaText([...chips.map((chip) => chip.label), ...statuses], localize);
  return { refused: false, changed: chips, statuses, text: words || localize(K.noChange) };
}

const signed = (delta) => (delta === 0 ? '0' : formatSigned(delta, { plus: true }));

/**
 * The one counter whose amount differs between outcomes, with the chips every outcome shares, or
 * `null` when a reading is refused or states a status, or none or several counters vary, so the
 * per-outcome line keeps each status.
 */
function keyedCounter(readings) {
  if (readings.some((reading) => reading.refused || reading.statuses.length > 0)) return null;
  const deltaOf = (reading, id) =>
    reading.changed.find((chip) => chip.counterId === id)?.delta ?? 0;
  const ids = new Set(readings.flatMap((reading) => reading.changed.map((chip) => chip.counterId)));
  const alike = (id) =>
    readings.every((reading) => deltaOf(reading, id) === deltaOf(readings[0], id));
  const varying = [...ids].filter((id) => !alike(id));
  if (varying.length !== 1) return null;
  const shared = readings[0].changed.filter((chip) => chip.counterId !== varying[0]);
  return { id: varying[0], shared: shared.map((chip) => chip.label), deltaOf };
}

/** The collapsed line: one text when every outcome reads alike, else the keyed amounts while the key shows. */
function effectLine(readings, perOutcome, { labels, localize }, keyed) {
  if (new Set(readings.map((reading) => reading.text)).size === 1) return readings[0].text;
  const found = keyed ? keyedCounter(readings) : null;
  if (!found) return perOutcome.join(' · ');
  const values = readings.map((reading) => signed(found.deltaOf(reading, found.id))).join(' / ');
  const lead = localize(K.single, { counter: labels.counter(found.id), values });
  return commaText([lead, ...found.shared], localize);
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
  const note = noteOf(card, ctx, action);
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
