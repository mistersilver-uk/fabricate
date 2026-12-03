/**
 * The words a refused Iterative Attempt reads (issue 3011, D-14). The reply's own `message` wins,
 * then a line interpolated from its `detail` and the pressed card, then C4's mapped sentence. A
 * counter this viewer may not see is never named, so such a refusal falls back to the mapped line.
 * The `gm` audience says how to mend a setup fault instead of asking the GM.
 */
import { journalRefusalMessage } from '../../svelte/util/journalRunReasons.js';
import { journalCommandRefusal, spentDiceNotice } from '../additionalDicePrompt.js';

import { materialNeeds } from './iterativeMaterials.js';

const K = Object.freeze({
  unknownCounter: 'FABRICATE.App.Journal.Iterative.Refusal.UnknownCounter',
  expressionInvalid: 'FABRICATE.App.Journal.Iterative.Refusal.ExpressionInvalid',
  costUnaffordable: 'FABRICATE.App.Journal.Iterative.Refusal.CostUnaffordable',
  actionUnavailable: 'FABRICATE.App.Journal.Iterative.Refusal.ActionUnavailable',
  prerequisiteUnmet: 'FABRICATE.App.Journal.Iterative.Refusal.PrerequisiteUnmet',
  prerequisiteUnmetNoActor: 'FABRICATE.App.Journal.Iterative.Refusal.PrerequisiteUnmetNoActor',
  effectDice: 'FABRICATE.App.Journal.Iterative.Refusal.EffectDice',
  materialShort: 'FABRICATE.App.Journal.Iterative.Refusal.MaterialShort',
  choiceInvalid: 'FABRICATE.App.Journal.Iterative.Refusal.MaterialChoiceInvalid',
  unspent: 'FABRICATE.App.Journal.Iterative.Refusal.Unspent',
  askGm: 'FABRICATE.App.Journal.Iterative.Refusal.AskGm',
  gmFix: 'FABRICATE.App.Journal.Iterative.Refusal.GmFix',
  supplyEmpty: 'FABRICATE.App.Journal.Iterative.Refusal.SessionSupplyEmpty',
  supplyUnavailable: 'FABRICATE.App.Journal.Iterative.Refusal.SessionSupplyUnavailable',
});

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

/** A counter's name when the viewer may see it, else `null`. */
const nameOf = (counters, id) => (typeof id === 'string' ? (counters?.[id] ?? null) : null);

/** The card's needs sentence for the one short material `detail` names, from what it holds. */
function materialShortLine({ detail, card, localize }) {
  const material = card?.materials?.find((entry) => entry.id === detail.materialId);
  if (!material || !Array.isArray(detail.held)) return null;
  const held = new Map(detail.held.map((entry) => [entry?.optionId, Number(entry?.held)]));
  return materialNeeds(material, {
    heldOf: (optionId) => held.get(optionId),
    actor: card.actorName,
    key: K.materialShort,
    localize,
  });
}

/** "{actor} doesn’t meet {names}.", or "Needs {names}." when the card names no actor. */
function prerequisiteLine({ card, localize }) {
  const names = clean(card?.prerequisites);
  if (!names) return null;
  const actor = clean(card.actorName);
  return actor
    ? localize(K.prerequisiteUnmet, { actor, names })
    : localize(K.prerequisiteUnmetNoActor, { names });
}

/** The line each interpolated reason reads, or `null` when its facts are hidden or missing. */
const LINES = Object.freeze({
  'unknown-counter': ({ detail, counters, localize }) => {
    const counter = nameOf(counters, detail.counterId);
    return counter && localize(K.unknownCounter, { counter });
  },
  'expression-invalid': ({ detail, card, counters, localize }) => {
    if (!card || card.effectIds?.includes(detail.entryId)) return null;
    const counter = nameOf(counters, card.costEntries?.[detail.entryId]);
    return counter && localize(K.expressionInvalid, { counter });
  },
  'cost-unaffordable': ({ detail, counters, localize }) => {
    const counter = nameOf(counters, detail.counterId);
    if (!counter || !Number.isFinite(detail.amount) || !Number.isFinite(detail.value)) return null;
    return localize(K.costUnaffordable, { amount: detail.amount, counter, value: detail.value });
  },
  'action-unavailable': ({ card, localize }) =>
    clean(card?.requirements) && localize(K.actionUnavailable, { requirements: card.requirements }),
  'prerequisite-unmet': prerequisiteLine,
  'session-supply-empty': ({ localize }) => localize(K.supplyEmpty),
  'session-supply-unavailable': ({ localize }) => localize(K.supplyUnavailable),
  'roll-unavailable': ({ detail, localize }) =>
    typeof detail.entryId === 'string' && detail.entryId !== '' ? localize(K.effectDice) : null,
  'material-short': materialShortLine,
  // Only a pick of the card's own option went short; a choice naming nothing reads the mapped line.
  'material-choice-invalid': ({ detail, card, localize }) =>
    card?.materials?.some(
      (material) =>
        material.id === detail.materialId &&
        material.options.some((option) => option.id === detail.optionId)
    )
      ? localize(K.choiceInvalid)
      : null,
});

function lineFor(result, context) {
  const make = LINES[result?.reason];
  return make ? make({ ...context, detail: result.detail ?? {} }) || null : null;
}

/** `sentence` without the trailing "Nothing was spent and the session wasn’t counted." */
export function withoutUnspent(sentence, localize) {
  const clause = clean(localize(K.unspent));
  return clause && sentence.endsWith(clause) ? sentence.slice(0, -clause.length).trim() : sentence;
}

/** `sentence` with each localized "Ask your GM to review it." read as the GM's own fix. */
function inVoice(sentence, audience, localize) {
  const ask = audience === 'gm' ? clean(localize(K.askGm)) : '';
  return ask ? sentence.split(ask).join(clean(localize(K.gmFix))) : sentence;
}

/**
 * The one sentence a refused `takeAction` reply reads. `card` is the pressed card (its
 * `requirements`, `prerequisites`, `costEntries`, `effectIds`, named `materials` and `actorName`),
 * `counters` the viewer's `{ counterId: label }`, and `generic` the caller's fallback. Bought
 * dice are never refunded, so a refusal after a buy drops the unspent clause and states the spend
 * instead. `audience` is `player` or `gm`.
 */
export function iterativeRefusalCopy(result, { audience = 'player', ...context }) {
  return inVoice(refusalSentence(result, context), audience, context.localize);
}

function refusalSentence(result, { card = null, counters = {}, localize, generic }) {
  if (result?.secret === true) {
    return journalRefusalMessage({ reason: 'operation-failed' }, localize, generic);
  }
  const bought = result?.boughtDice > 0;
  let sentence;
  if (result?.additionalDiceRefusal) {
    sentence = journalCommandRefusal(result, localize, generic);
  } else if (clean(result?.message)) {
    sentence = clean(result.message);
  } else {
    const line = lineFor(result, { card, counters, localize });
    sentence = line
      ? [line, bought ? '' : clean(localize(K.unspent))].filter(Boolean).join(' ')
      : journalRefusalMessage(result, localize, generic);
  }
  if (!bought) return sentence;
  return [withoutUnspent(sentence, localize), spentDiceNotice(result, localize)]
    .filter(Boolean)
    .join(' ');
}
