/**
 * The Preview's action cards (`ui-entity-editors` § Iterative Recipe Preview): C7's card for each
 * allowed action, with the GM's sub-line and an effect line read from dry resolutions, one per
 * choosable check tier, each passing `refusingRollDie`, so building a card draws no die.
 */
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
import {
  iterativeRefusalCopy,
  withoutUnspent,
} from '../../../../../../presenters/iterative/iterativeRefusalCopy.js';
import { commaText } from '../../../../../../presenters/iterative/iterativeRuleText.js';
import { deltaChips } from '../../../../../../presenters/iterative/iterativeSessions.js';
import { cloneRollData } from '../../../checks/checkPreview.js';
import { formatSigned } from '../../../checks/checksCopy.js';
import { effectSummary } from '../../../iterative/iterativeEffectCopy.js';

import {
  choosablePreviewOutcomes,
  chosenCheckSummary,
  previewCheckUsable,
} from './previewCheck.js';
import { refusingRollDie } from './previewDice.js';

const K = Object.freeze({
  short: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardShort',
  costs: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardCosts',
  cost: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardCost',
  rolls: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardRolls',
  noCost: 'FABRICATE.App.Journal.Iterative.Card.NoCost',
  noCheck: 'FABRICATE.App.Journal.Iterative.Card.NoCheck',
  take: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Take',
  takeBusy: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TakeBusy',
  rolling: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CardRolling',
  noChange: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoChange',
  tier: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EffectTier',
  single: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EffectSingle',
  fxKey: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.FxKey',
  generic: 'FABRICATE.App.Journal.Reason.OperationFailed',
});

/** A card's sub-line beyond its requirements: its hazard, then its costs, then its check. */
function workingNote(card, { action, preflight }, ctx) {
  const { labels, localize } = ctx;
  const costs = preflight.costs.map((cost) =>
    localize(K.cost, { counter: labels.counter(cost.counterId), amount: cost.amount })
  );
  const segments = [
    card.note === 'hazard' ? card.noteText : '',
    costs.length > 0
      ? localize(K.costs, { costs: commaText(costs, localize) })
      : localize(K.noCost),
    localize(action.check === 'roll' ? K.rolls : K.noCheck),
  ];
  return {
    text: segments.filter(Boolean).join(' · '),
    tone: card.note === 'hazard' ? 'danger' : 'muted',
  };
}

/** The sub-line: unmet requirements, a short cost, a setup fault in the GM's words, else working. */
function noteOf(card, pressed, ctx) {
  const { preflight } = pressed;
  const { labels, localize } = ctx;
  if (card.note === 'needs') return { text: card.noteText, tone: 'muted' };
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
  return workingNote(card, pressed, ctx);
}

/**
 * What one dry resolution of `action` at `check` changes, or, when refused, the effects that
 * would apply at that tier (every authored effect with no check).
 */
function tierReading(action, check, ctx) {
  const { state, library, rollData, labels, localize } = ctx;
  const input = { state, action, library, rollData, check, rollDie: refusingRollDie };
  const outcome = resolveAttempt(input);
  if (!outcome.ok) {
    const say = (key, fallback) => localizeWith(localize, key, undefined, fallback);
    const effects =
      check === null
        ? arrayOrEmpty(action.effects)
        : applyingEffects({ state, action, library, check });
    const summaries = effects.map((effect) =>
      effectSummary(effect, { counterLabel: labels.counter(effect?.target?.counterId) }, say)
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

function effectLine(readings, perTier, { labels, localize }) {
  if (new Set(readings.map((reading) => reading.text)).size === 1) return readings[0].text;
  const counterId = singleCounter(readings);
  if (!counterId) return perTier.join(' · ');
  const values = readings.map((reading) => signed(reading.changed[0]?.delta ?? 0)).join(' / ');
  return localize(K.single, { counter: labels.counter(counterId), values });
}

const NO_CHECK_CASES = Object.freeze([{ tier: '', check: null }]);

/** `{ line, detail }`: the collapsed effect line, and every tier's full reading. */
function effectOf(action, ctx) {
  const rolls = action.check === 'roll' && ctx.cases.length > 0;
  const cases = rolls ? ctx.cases : NO_CHECK_CASES;
  const readings = cases.map(({ tier, check }) => ({ tier, ...tierReading(action, check, ctx) }));
  const perTier = readings.map((reading) =>
    ctx.localize(K.tier, { tier: reading.tier, changes: reading.text })
  );
  const detail = rolls ? perTier.join('\n') : readings[0].text;
  return { line: effectLine(readings, perTier, ctx), detail };
}

function previewCard(card, ctx) {
  const action = ctx.library.actions.find((entry) => entry?.id === card.actionId);
  const { state, library, rollData, localize } = ctx;
  const preflight = preflightAttempt({ state, action, library, rollData });
  const note = noteOf(card, { action, preflight }, ctx);
  return {
    actionId: card.actionId,
    // Only a Roll-mode press waits, on its check, and a dry run saves nothing.
    card: { ...card, noteTone: note.tone, busyNote: localize(K.rolling) },
    note: note.text,
    effect: effectOf(action, ctx),
    ariaLabel: {
      ready: localize(K.take, { action: card.name }),
      busy: localize(K.takeBusy, { action: card.name }),
    },
  };
}

/**
 * `{ cards, allowed, fxKey }` of the running step `state`: one card per allowed action, how many
 * the step allows, and the key to the tier amounts, `''` with no usable check. `ctx` holds the
 * dry run's `state`, `library`, `actor`, the GM's `labels`, `counterLabels`, `plan` and `localize`.
 */
export function previewCards(ctx) {
  const usable = previewCheckUsable(ctx.plan);
  const tiers = usable ? choosablePreviewOutcomes(ctx.plan) : [];
  const rollData = cloneRollData(ctx.actor);
  const cases = tiers.map((tier) => ({
    tier: tier.name,
    check: chosenCheckSummary(ctx.plan, tier.id),
  }));
  const context = { ...ctx, rollData, cases };
  const views = ctx.state
    ? cardViews({ ...context, takeAction: true, ended: false, waiting: false, availableAt: null })
    : [];
  const fxKey = usable
    ? ctx.localize(K.fxKey, { tiers: tiers.map((tier) => tier.name).join(' / ') })
    : '';
  return {
    cards: views.map((card) => previewCard(card, context)),
    allowed: allowedActions(ctx.library).length,
    fxKey,
  };
}
