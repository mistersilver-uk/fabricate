/**
 * The Preview's action cards (`ui-entity-editors` § Iterative Recipe Preview): C7's card for each
 * allowed action, with the GM's sub-line, an effect line read from dry resolutions, one per
 * choosable check tier, each passing `refusingRollDie`, so building a card draws no die, and the
 * materials it uses up, every one counted as held (issue 3070).
 */
import { actorRollData } from '../../../../../../../systems/checkTarget.js';
import {
  iterativeCheckOff,
  landedCheckSummary,
} from '../../../../../../../systems/iterative/checkLanding.js';
import { preflightAttempt } from '../../../../../../../systems/iterative/preflightAttempt.js';
import {
  applyingEffects,
  resolveAttempt,
} from '../../../../../../../systems/iterative/resolveAttempt.js';
import { localizeWith } from '../../../../../../../utils/localizeWithFallback.js';
import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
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
import {
  deltaChips,
  outcomeNames,
} from '../../../../../../presenters/iterative/iterativeSessions.js';
import { cloneRollData } from '../../../checks/checkPreview.js';
import { formatSigned } from '../../../checks/checksCopy.js';
import { effectSummary } from '../../../iterative/iterativeEffectCopy.js';

import { choosablePreviewOutcomes, chosenCheckSummary } from './previewCheck.js';
import { refusingRollDie } from './previewDice.js';

const K = Object.freeze({
  short: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardShort',
  take: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Take',
  takeBusy: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TakeBusy',
  rolling: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardRolling',
  noChange: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoChange',
  takeAt: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TakeAt',
  takeAtBusy: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TakeAtBusy',
  tier: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EffectTier',
  single: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EffectSingle',
  fxKey: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.FxKey',
  uses: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Uses',
  or: 'FABRICATE.App.Journal.Iterative.List.Or',
  generic: 'FABRICATE.App.Journal.Reason.OperationFailed',
});

/** A card that can be taken reads C7's own note: its hazard, else whether it rolls the check. */
function workingNote(card) {
  return { text: card.noteText ?? '', tone: card.note === 'hazard' ? 'danger' : 'muted' };
}

/**
 * The sub-line: unmet prerequisites or requirements, a short cost, a setup fault in the GM's words,
 * else working.
 */
function noteOf(card, pressed, ctx) {
  const { preflight } = pressed;
  const { labels, localize } = ctx;
  if (card.note === 'prerequisite' || card.note === 'needs') {
    return { text: card.noteText, tone: 'muted' };
  }
  if (preflight.reason === 'cost-unaffordable') {
    const { counterId, value, amount } = preflight.detail;
    const counter = labels.counter(counterId);
    return { text: localize(K.short, { counter, value, amount }), tone: 'danger' };
  }
  if (!preflight.ok) {
    const result = { success: false, reason: preflight.reason, detail: preflight.detail };
    const generic = localize(K.generic);
    const sentence = iterativeRefusalCopy(result, {
      card,
      counters: ctx.counterLabels,
      localize,
      generic,
      audience: 'gm',
    });
    return { text: withoutUnspent(sentence, localize), tone: 'muted' };
  }
  return workingNote(card);
}

/**
 * What one dry resolution of `action` at `check` changes, or, when refused, the effects that
 * would apply at that tier (every authored effect with no check).
 */
function tierReading(action, check, ctx) {
  const { state, library, rollData, prerequisiteRollData, labels, localize } = ctx;
  // A card reads counter deltas only, so it never advances the circumstance and draws no die for it.
  const input = {
    state,
    action,
    library,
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
        : applyingEffects({ state, action, library, check });
    const statusLabel = (id) =>
      arrayOrEmpty(library.statuses).find((status) => status.id === id)?.label ?? id;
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

/** The one counter every tier changes alone, or `null`. */
function singleCounter(readings) {
  if (readings.some((reading) => reading.refused)) return null;
  const ids = new Set(readings.flatMap((reading) => reading.changed.map((chip) => chip.counterId)));
  return ids.size === 1 ? [...ids][0] : null;
}

const signed = (delta) => (delta === 0 ? '0' : formatSigned(delta, { plus: true }));

/** The collapsed line: one text when every tier reads alike, else the amounts while the key shows. */
function effectLine(readings, perTier, { labels, localize }, keyed) {
  if (new Set(readings.map((reading) => reading.text)).size === 1) return readings[0].text;
  const counterId = keyed ? singleCounter(readings) : null;
  if (!counterId) return perTier.join(' · ');
  const values = readings.map((reading) => signed(reading.changed[0]?.delta ?? 0)).join(' / ');
  return localize(K.single, { counter: labels.counter(counterId), values });
}

const NO_CHECK_CASES = Object.freeze([{ id: '', tier: '', check: null }]);

/**
 * `{ line, detail, choices }`: the collapsed effect line, every tier's full reading, and the
 * tiers the card's press may choose, each `{ id, name, text }` (none while the check is off).
 */
function effectOf(action, ctx, { cases: rolled, keyed }) {
  const rolls = rolled.length > 0;
  const cases = rolls ? rolled : NO_CHECK_CASES;
  const readings = cases.map(({ id, tier, check }) => ({
    id,
    tier,
    ...tierReading(action, check, ctx),
  }));
  const perTier = readings.map((reading) =>
    ctx.localize(K.tier, { tier: reading.tier, changes: reading.text })
  );
  const detail = rolls ? perTier.join('\n') : readings[0].text;
  const choosing = rolls && !iterativeCheckOff(ctx.library?.check);
  const choices = choosing ? readings.map(({ id, tier, text }) => ({ id, name: tier, text })) : [];
  return { line: effectLine(readings, perTier, ctx, keyed), detail, choices };
}

/**
 * The card's one "Uses {materials}" chip in ActionCard's `options: null` form, the materials
 * comma-joined and each one's options "or"-joined (`proto:5230`), so no material reads as two.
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
  const action = ctx.library.actions.find((entry) => entry?.id === card.actionId);
  const { state, library, rollData, prerequisiteRollData, localize } = ctx;
  const preflight = preflightAttempt({ state, action, library, rollData, prerequisiteRollData });
  const note = noteOf(card, { action, preflight }, ctx);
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
      // Choose mode takes a lone tier with no question, so its name states that tier.
      ...(only && {
        takeAt: {
          ready: localize(K.takeAt, { action: card.name, tier: only.name }),
          busy: localize(K.takeAtBusy, { action: card.name, tier: only.name }),
        },
      }),
    },
  };
}

/** The cases a rolling `action` reads: its own plan's choosable tiers, or the one Landing Outcome while the check is off. */
function checkCases(ctx, action) {
  if (action.check !== 'roll') return [];
  if (iterativeCheckOff(ctx.library?.check)) {
    const routed = ctx.terms?.craftingCheck?.routed ?? null;
    const landed = landedCheckSummary(ctx.library.check, routed);
    const tier = outcomeNames(ctx.terms.craftingCheck).get(landed?.outcomeId) || landed?.outcomeId;
    return landed ? [{ id: landed.outcomeId, tier, check: landed }] : [];
  }
  const plan = ctx.planFor(action);
  return choosablePreviewOutcomes(plan).map((tier) => ({
    id: tier.id,
    tier: tier.name,
    check: chosenCheckSummary(plan, tier.id),
  }));
}

/**
 * The plan of each rolling action the step allows, as its own difficulty rolls it. Choose mode is
 * offered while any one of them has a choosable tier, so `others` gates that offer.
 */
export const rollingPlans = ({ library, planFor }) =>
  allowedActions(library)
    .filter((action) => action.check === 'roll')
    .map((action) => planFor(action));

/**
 * The tier names the key line reads, or `[]` for none: only while the check is on and every
 * rolling action's choosable tiers are non-empty and identical, compared as ordered `id:name`.
 */
function sharedTierNames(ctx, shared) {
  if (iterativeCheckOff(ctx.library?.check)) return [];
  const lists = allowedActions(ctx.library)
    .filter((action) => action.check === 'roll')
    .map((action) => shared.get(action.id).cases);
  const identity = (cases) => cases.map(({ id, tier }) => `${id}:${tier}`).join('|');
  const [first] = lists;
  const alike =
    lists.length > 0 &&
    lists.every((cases) => cases.length > 0 && identity(cases) === identity(first));
  return alike ? first.map(({ tier }) => tier) : [];
}

/**
 * `{ cards, allowed, fxKey }` of the running step `state`: one card per allowed action, how many
 * the step allows, and the key to the tier amounts, `''` unless every rolling action takes the
 * same tiers. `ctx` holds the dry run's `state`, `library`, `actor`, the GM's `labels`,
 * `counterLabels`, `planFor(action)` (the plan the action's own difficulty rolls), the
 * material `names` and `localize`.
 */
export function previewCards(ctx) {
  const rollData = cloneRollData(ctx.actor);
  const context = { ...ctx, rollData, prerequisiteRollData: actorRollData(ctx.actor) };
  const views = ctx.state
    ? cardViews({ ...context, takeAction: true, ended: false, waiting: false, availableAt: null })
    : [];
  const shared = new Map(
    allowedActions(ctx.library).map((action) => [action.id, { cases: checkCases(ctx, action) }])
  );
  const tiers = sharedTierNames(ctx, shared);
  for (const entry of shared.values()) entry.keyed = tiers.length > 0;
  const fxKey = tiers.length > 0 ? ctx.localize(K.fxKey, { tiers: tiers.join(' / ') }) : '';
  return {
    cards: views.map((card) => previewCard(card, context, shared)),
    allowed: allowedActions(ctx.library).length,
    fxKey,
  };
}
