/**
 * Pure presentation helper for the crafting result chat card.
 *
 * `buildCraftingChatContent` takes an already-resolved, plain data model — no Foundry documents and
 * no globals, so every name and image is resolved by the caller — and returns the HTML posted as a
 * `ChatMessage` content. {@link buildResultCard} is the rendering core, parameterised by a
 * label-key map, and salvage renders through it verbatim so a salvage card IS this card.
 *
 * The markup ATOMS — {@link esc}, {@link renderItem}, {@link renderSection},
 * {@link renderCheckTotal}, {@link tierStepText} and {@link renderComplications} — are exported
 * because the bulk salvage and gathering cards compose rows this core cannot express, and a second
 * spelling of one `<li>` would drift from the stylesheet the moment either side is edited.
 * {@link renderComplications} is parameterised by the BEM block token its caller's card uses.
 *
 * Two contracts hold across every builder. This module is the escaping boundary: a complication
 * contributes GM-authored prose and Fabricate imports third-party systems, so every authored string
 * routes through {@link esc} and every attribute it writes is double-quoted, because `esc`
 * deliberately does not escape `'`. And an absent optional block renders '' rather than an empty
 * wrapper, so a card that has none is byte-identical — asserted, not assumed.
 */

import { checkDiceLine } from './checkDiceLine.js';
import { isPublicCheckDisplay } from './checkDisplay.js';
import { checkEvidenceRows, pathBreakSegments } from './checkEvidenceRows.js';
import { renderDiceTilesHtml } from './countDiceTiles.js';
import {
  countBotched,
  countEvidenceRows,
  countSummaryText,
  statesCountEvidence,
} from './countEvidenceRows.js';
import { esc } from './htmlEscape.js';
import { RESULT_KIND_GLYPHS } from './resultKindGlyphs.js';

const ITEM_FALLBACK_IMG = 'icons/svg/item-bag.svg';

/**
 * The ONE heading key every complications block reads, whichever card draws it.
 *
 * Shared across the four builders on the `FABRICATE.Chat.Roll` precedent — the crafting,
 * salvage and bulk cards already read one key for a label that means the same thing in
 * all of them — rather than authored four times with four family prefixes. A complication
 * is the same object on every card, so four keys would be four chances for a locale to
 * disagree with itself about what to call it.
 *
 * It is a FLAT leaf in the `Chat` namespace, matching every other card key; see
 * `BulkSalvageChatCard.js`'s key-map docblock for why a container object beneath that
 * namespace must never be authored, and why neither the namespace nor a container path is
 * spelled out as a dotted literal in prose anywhere under `src`.
 */
const COMPLICATIONS_HEADING_KEY = 'FABRICATE.Chat.Complications';

/**
 * The key that names which stage occurrence a complication row belongs to.
 *
 * Deliberately the salvage panel's own vocabulary — `FABRICATE.App.Complications.ResultEyebrow`
 * reads `Result {position} · {name} · DC {difficulty}` — reduced to the part a chat row needs.
 * The number MUST mean on this card exactly what it means on that panel: the 1-based place of
 * the entry in the list the player is looking at, counting every stage, gaps included. A number
 * that meant anything else would be worse than no number at all, because the player would look
 * for it in a list where it names a different row.
 *
 * A FLAT leaf in the `Chat` namespace, on the same rule as the heading key above.
 */
const COMPLICATION_POSITION_KEY = 'FABRICATE.Chat.ComplicationResult';

/** The pill a failed count check that netted below zero reads. */
const COUNT_BOTCH_KEY = 'FABRICATE.Check.CountEvidence.Botch';

/**
 * The two keys a rolled result amount reads, on the `FABRICATE.Chat.Roll` precedent
 * the heading key above records: one sentence for an amount that produced something, one for an
 * empty award, whose total was zero or less and so created no item at all. Both carry `{formula}`
 * and `{total}`, following the journal's own `{formula} = {total}` rolled-total wording.
 */
const ROLLED_AMOUNT_KEYS = Object.freeze({
  produced: 'FABRICATE.Chat.RolledAmount',
  empty: 'FABRICATE.Chat.RolledAmountEmpty',
});

/**
 * The card BEM blocks a complications block can be rendered into, by token.
 *
 * A token rather than a free-text prefix, and resolved through `Object.hasOwn` for the
 * reason `BulkSalvageChatCard.js`'s `STATUS_MODIFIERS` lookup already records: a bare
 * index reaches the prototype, and this value is interpolated into a `class` attribute.
 * Making the vocabulary closed means no caller-supplied string can ever reach a class
 * name, which is a stronger guarantee than escaping one would be.
 */
const COMPLICATION_BLOCKS = Object.freeze({
  craft: 'fabricate-craft-chat',
  gather: 'fabricate-gather-chat',
});

/**
 * The crafting label-key map for {@link buildResultCard}: the subject is the
 * recipe, and the state titles read "Crafting Successful/Failed".
 */
export const CRAFTING_CHAT_KEYS = Object.freeze({
  success: 'FABRICATE.Chat.CraftSuccess',
  failure: 'FABRICATE.Chat.CraftFailure',
  actor: 'FABRICATE.Chat.Actor',
  subject: 'FABRICATE.Chat.Recipe',
  results: 'FABRICATE.Chat.Results',
  consumed: 'FABRICATE.Chat.Consumed',
  tools: 'FABRICATE.Chat.Tools',
  roll: 'FABRICATE.Chat.Roll',
  tierStepUp: 'FABRICATE.Chat.TierStepUp',
  tierStepDown: 'FABRICATE.Chat.TierStepDown',
  tierStepTarget: 'FABRICATE.Chat.TierStepTarget',
  failureReason: 'FABRICATE.Chat.FailureReason',
  consumedOnFailure: 'FABRICATE.Chat.ConsumedOnFailure',
  producedOnFailure: 'FABRICATE.Chat.ProducedOnFailure',
  complications: COMPLICATIONS_HEADING_KEY,
  checkSuccess: 'FABRICATE.Check.Evidence.Success',
  checkFailure: 'FABRICATE.Check.Evidence.Failure',
});

export { esc } from './htmlEscape.js';

/**
 * The localized sentence for an entry whose amount was ROLLED, or '' when it was fixed.
 *
 * Substituted here for the reason {@link tierStepText} gives: every card module takes `localize`
 * as a key-only `(key) => string`. A zero or negative award reads the empty-award key, because the
 * player is owed the roll that produced nothing rather than a silently missing row.
 *
 * @param {{formula?: string, total?: number}|null|undefined} rolled The award's recorded roll.
 * @param {number} quantity The integer actually awarded; 0 is the empty award.
 * @param {(key: string) => string} localize Key-only lookup.
 * @returns {string}
 */
export function rolledAmountText(rolled, quantity, localize = (key) => key) {
  const formula = typeof rolled?.formula === 'string' ? rolled.formula.trim() : '';
  const total = Number(rolled?.total);
  if (formula === '' || !Number.isFinite(total)) return '';
  const key = Number(quantity) > 0 ? ROLLED_AMOUNT_KEYS.produced : ROLLED_AMOUNT_KEYS.empty;
  // The values go with the key, as Foundry's format fills them; the fill after is for a lookup that
  // leaves them.
  return String(localize(key, { formula, total }))
    .replace('{formula}', formula)
    .replace('{total}', String(total));
}

/** The sentence a knowledge grant reads, by its recorded outcome. */
const KNOWLEDGE_GRANT_KEYS = Object.freeze({
  granted: 'FABRICATE.Chat.RecipeLearned',
  alreadyKnown: 'FABRICATE.Chat.RecipeAlreadyKnown',
});

/**
 * One currency credit or knowledge grant as a full-width result row: the kind's glyph
 * in place of an image, then a stack of the credit's label and amount or the grant's sentence, the
 * roll, and the reason it was given, so a recipe name is never ellipsized away at chat width.
 */
function renderReward(entry, localize) {
  const currency = entry.kind === 'currency';
  const amount = `${entry.amount} ${entry.unitName || entry.unit}`;
  const text = currency
    ? [entry.label, amount].filter(Boolean).join(' — ')
    : String(localize(KNOWLEDGE_GRANT_KEYS[entry.outcome] ?? KNOWLEDGE_GRANT_KEYS.granted)).replace(
        '{recipe}',
        entry.recipeName || entry.recipeId
      );
  const note = currency ? rolledAmountText(entry.rolled, entry.amount, localize) : '';
  return [
    `<li class="fabricate-craft-chat__item fabricate-craft-chat__item--reward" data-reward-kind="${currency ? 'currency' : 'knowledge'}">`,
    `<i class="fabricate-craft-chat__icon ${RESULT_KIND_GLYPHS[entry.kind]}" aria-hidden="true"></i>`,
    `<span class="fabricate-craft-chat__label"><span>${esc(text)}</span>`,
    note
      ? `<span class="fabricate-craft-chat__roll fabricate-craft-chat__item-roll">${esc(note)}</span>`
      : '',
    entry.reason
      ? `<span class="fabricate-craft-chat__reward-reason">${esc(entry.reason)}</span>`
      : '',
    '</span></li>',
  ].join('');
}

/** A reward the player still has to pick in the Journal, as a full-width row. */
function renderAwardChoice(localize) {
  return [
    '<li class="fabricate-craft-chat__item fabricate-craft-chat__item--reward" data-reward-kind="awardChoice">',
    '<i class="fabricate-craft-chat__icon fa-solid fa-gift" aria-hidden="true"></i>',
    `<span class="fabricate-craft-chat__label"><span>${esc(localize('FABRICATE.Chat.AwardChoicePending'))}</span></span>`,
    '</li>',
  ].join('');
}

/**
 * Render one image-backed entry (created result, consumed ingredient, or tool)
 * as a list item. `quantity` is rendered as a `N×` prefix when present and > 1.
 *
 * A `rolled` amount adds a second run to the row in the card's own `__roll` treatment, which is
 * what {@link renderRollTotal} states a check total in and is the one run here that must not be
 * ellipsed away at chat width; `__item-roll` names the per-row instance so a rule may reach it
 * without reaching the card-level total row. An entry without one renders byte-identically.
 */
export function renderItem(entry, localize = (key) => key) {
  if (entry?.kind === 'awardChoice') return renderAwardChoice(localize);
  if (Object.hasOwn(RESULT_KIND_GLYPHS, entry?.kind)) return renderReward(entry, localize);
  const { name, img, quantity, rolled } = entry;
  const label = Number(quantity) > 1 ? `${Number(quantity)}× ${esc(name)}` : esc(name);
  const note = rolledAmountText(rolled, quantity, localize);
  return [
    '<li class="fabricate-craft-chat__item">',
    `<img class="fabricate-craft-chat__icon" src="${esc(img || ITEM_FALLBACK_IMG)}" alt="" />`,
    `<span class="fabricate-craft-chat__label">${label}</span>`,
    note
      ? '<span class="fabricate-craft-chat__roll fabricate-craft-chat__item-roll">' +
        `${esc(note)}</span>`
      : '',
    '</li>',
  ].join('');
}

/**
 * Render the rolled check total as a header row, or '' when no check ran (a
 * non-finite value). A guaranteed no-check craft/salvage rolls nothing, so — like
 * the salvage summary's "with a roll of" phrase — the row is omitted rather than
 * printing "0"/"null". The number is set apart from its label so it reads as the
 * roll result, not more subtitle metadata.
 */
function renderRollTotal(value, label) {
  if (!Number.isFinite(value)) return '';
  return [
    '<div class="fabricate-craft-chat__roll">',
    `<span class="fabricate-craft-chat__roll-label">${esc(label)}</span>`,
    `<span class="fabricate-craft-chat__roll-value">${esc(value)}</span>`,
    '</div>',
  ].join('');
}

/** {@link renderRollTotal} for a public, non-secret check only, or ''. */
export function renderCheckTotal(check, value, label) {
  return isPublicCheckDisplay(check) ? renderRollTotal(value, label) : '';
}

/**
 * Escaped text in which no `[[`, `@` or game-system enricher shape (`&Name[…]`, `@Name[…]`) survives,
 * so neither Foundry's own enrichment pass nor a system-registered one (e.g. dnd5e's `&Reference[…]`)
 * can match inside it: a word joiner (U+2060) follows every `@`, every `[` that opens a second, and
 * every escaped `&` immediately followed by a word and `[`.
 */
export function inertText(value) {
  return esc(value)
    .replaceAll(/\[(?=\[)/g, '[\u{2060}')
    .replaceAll(/&amp;(?=\w+\[)/g, '&amp;\u{2060}')
    .replaceAll('@', '@\u{2060}');
}

/** Evidence text with a zero-width space after each inner `@path` dot, its only break points. */
function withPathBreaks(text) {
  return pathBreakSegments(text).join('\u{200B}');
}

/** Evidence rows as the card's definition list; a `danger` row gains its modifier. */
function renderEvidenceList(rows) {
  if (rows.length === 0) return '';
  return [
    '<dl class="fabricate-craft-chat__evidence">',
    ...rows.map(({ id, label, text, tone }) => {
      const danger = tone === 'danger' ? ' fabricate-craft-chat__evidence-row--danger' : '';
      return (
        `<div class="fabricate-craft-chat__evidence-row${danger}" data-check-evidence="${id}">` +
        `<dt class="fabricate-craft-chat__evidence-label">${inertText(label)}</dt>` +
        `<dd class="fabricate-craft-chat__evidence-value">${inertText(withPathBreaks(text))}</dd></div>`
      );
    }),
    '</dl>',
  ].join('');
}

/**
 * The executed check's evidence, or '' for a check that is not public and non-secret,
 * a sum/over/fixed check or no check: Target, Pre-rolled and Margin rows, or for a count check its
 * die tiles and count rows. Text only: never a Roll or a flag.
 */
export function renderCheckEvidenceRows(check, localize = (key) => key) {
  if (!isPublicCheckDisplay(check)) return '';
  if (statesCountEvidence(check)) {
    const tiles = renderDiceTilesHtml(check.count.tiles, localize);
    return `${tiles}${renderEvidenceList(countEvidenceRows(check, localize))}`;
  }
  return renderEvidenceList(checkEvidenceRows(check, localize));
}

/**
 * A public count check's summary line, stated in place of the numeric roll row, or ''
 * for any other check.
 */
export function renderCountSummary(check, localize = (key) => key) {
  if (!isPublicCheckDisplay(check) || !statesCountEvidence(check)) return '';
  return (
    '<div class="fabricate-craft-chat__dice" data-check-count-summary>' +
    `${inertText(countSummaryText(check, localize))}</div>`
  );
}

/**
 * A result pill in `block`'s card (`craft` or `gather`): the success or failure tone and its icon,
 * then `text`, escaped. The gathering card states its Routed outcome in it.
 */
export function renderResultPill({ block = 'craft', succeeded, text, icon = null }) {
  const glyph = icon ?? (succeeded ? 'fa-circle-check' : 'fa-circle-xmark');
  const classes = RESULT_PILL_CLASSES[block][succeeded ? 'success' : 'failure'];
  return `<div class="${classes}"><i class="fa-solid ${glyph}" aria-hidden="true"></i>${esc(text)}</div>`;
}

// Each class written whole, so a selector naming one finds it in source.
const RESULT_PILL_CLASSES = Object.freeze({
  craft: {
    success: 'fabricate-craft-chat__result fabricate-craft-chat__result--success',
    failure: 'fabricate-craft-chat__result fabricate-craft-chat__result--failure',
  },
  gather: {
    success: 'fabricate-gather-chat__result fabricate-gather-chat__result--success',
    failure: 'fabricate-gather-chat__result fabricate-gather-chat__result--failure',
  },
});

/** The Success or Failure pill, or Botch for a public failed count that netted below zero. */
function renderCheckPill(model, keys, loc) {
  const succeeded = model.status === 'succeeded';
  const botched = !succeeded && isPublicCheckDisplay(model.check) && countBotched(model.check);
  const text = loc(botched ? COUNT_BOTCH_KEY : keys[succeeded ? 'checkSuccess' : 'checkFailure']);
  return renderResultPill({ succeeded, text, icon: botched ? 'fa-skull' : null });
}

/**
 * The rolled check's head: a key map naming `checkSuccess` adds the
 * Success or Failure pill, and a public check's dice line replaces the bare total. A public count
 * check states its summary line instead, even for a pool that rolled nothing.
 * A check that is not public states its pill alone, with no total.
 */
function renderCheckHead(model, keys, loc) {
  const countSummary = renderCountSummary(model.check, loc);
  if (countSummary) {
    return keys.checkSuccess ? `${renderCheckPill(model, keys, loc)}${countSummary}` : countSummary;
  }
  const total = renderCheckTotal(model.check, model.rollValue, loc(keys.roll));
  const rolled = Number.isFinite(model.rollValue) || model.check?.evidence?.total === null;
  if (!rolled || !keys.checkSuccess) return total;
  const pill = renderCheckPill(model, keys, loc);
  const diceLine = isPublicCheckDisplay(model.check) ? checkDiceLine(model.check, loc) : '';
  const compared =
    model.check?.evaluation?.direction === 'under' ? ' data-check-compared-as-rolled' : '';
  return diceLine
    ? `${pill}<div class="fabricate-craft-chat__dice"${compared}>${inertText(withPathBreaks(diceLine))}</div>`
    : `${pill}${total}`;
}

/**
 * The localized tier-step sentence for a realized tier change, as a
 * three-way dispatch on the resolved net `mode`. A `target` step is directionless
 * and countless — "you were placed on Masterwork" has no magnitude — so it reads its
 * own key; a relative `up`/`down` step renders the realized magnitude.
 *
 * The `{steps}` placeholder is substituted HERE rather than by the caller: every card
 * module takes `localize` as a key-only `(key) => string` (its default is identity),
 * so it cannot format, and widening that signature would ripple through the modules,
 * their wrappers and their tests for one string.
 *
 * ## `null` means "no note at all", and is NOT the same as an empty sentence
 *
 * The two are distinguished so {@link renderTierStep} stays byte-identical to the
 * pre-extraction version under ANY `localize`: a `target` step renders its wrapper
 * even when the lookup yields nothing, whereas a malformed relative step renders no
 * wrapper. Collapsing both onto `''` would silently drop the first case.
 *
 * @param {{mode?:'target'|'up'|'down', steps?:number}|null|undefined} tierStep
 * @param {object} keys Label-key map (e.g. {@link CRAFTING_CHAT_KEYS}).
 * @param {(key:string)=>string} [localize] Key-only lookup; defaults to identity.
 * @returns {string|null} The sentence, or `null` when there is no note to render.
 */
export function tierStepText(tierStep, keys, localize = (key) => key) {
  const mode = tierStep?.mode;
  if (mode === 'target') return localize(keys.tierStepTarget);
  if (mode !== 'up' && mode !== 'down') return null;
  // Evidence is present only on a REALIZED move, so a relative step always carries a
  // positive magnitude; anything else is malformed and reads as no note at all rather
  // than a broken "stepped up  tiers" sentence.
  const steps = Number(tierStep.steps);
  if (!Number.isFinite(steps) || steps <= 0) return null;
  const key = mode === 'up' ? keys.tierStepUp : keys.tierStepDown;
  return String(localize(key)).replace('{steps}', String(steps));
}

/** Render {@link tierStepText} as the card's block-level tier-step notice. */
function renderTierStep(tierStep, keys, localize) {
  const text = tierStepText(tierStep, keys, localize);
  if (text === null) return '';
  return `<div class="fabricate-craft-chat__notice fabricate-craft-chat__tier-step">${esc(text)}</div>`;
}

/** Render a titled section with an icon grid; returns '' when there are no entries. */
export function renderSection({ heading, entries, modifier, localize = (key) => key }) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const sectionClass = modifier
    ? `fabricate-craft-chat__section fabricate-craft-chat__section--${modifier}`
    : 'fabricate-craft-chat__section';
  return [
    `<section class="${sectionClass}">`,
    `<div class="fabricate-craft-chat__heading">${esc(heading)}</div>`,
    '<ul class="fabricate-craft-chat__grid">',
    ...entries.map((entry) => renderItem(entry, localize)),
    '</ul>',
    '</section>',
  ].join('');
}

/**
 * Render one fired complication as a list item in the shared grid.
 *
 * Three authored strings reach it and all three are hostile-by-assumption: `name` and
 * `description` are GM prose, and `severity` is a vocabulary token that the persisted
 * shape deliberately PRESERVES when malformed, so it is not safe to treat as one of the
 * three known words. Every one of them goes through {@link esc}.
 *
 * `severity` is carried as a double-quoted `data-` attribute rather than interpolated
 * into a class name: it is the block's only attribute that carries authored text, so it
 * is where the double-quoting rule is actually load-bearing (`esc` does not escape `'`,
 * by design and by the shipped contract every other card already relies on). It renders
 * no visible text, so it needs no localization and adds no key.
 *
 * `componentName` is the STAGE OCCURRENCE's component, resolved by the engine. It is on
 * the row because a player reading "you missed the iron ingot" against a card that also
 * GRANTED an iron ingot cannot otherwise reconcile the two.
 *
 * `positionText` is the already-localized "Result N" sentence, or `''`. It sits between the
 * component and the prose because it QUALIFIES the component — it says which of that
 * component's occupancies of the list this row is about — so the identity half of the row
 * reads as one phrase and the authored prose still ends it.
 *
 * @param {{name?: string, description?: string, severity?: string, componentName?: string}} entry
 * @param {string} block The resolved BEM block, from {@link COMPLICATION_BLOCKS}.
 * @param {string} [positionText] The localized stage-position sentence, or '' for none.
 * @returns {string}
 */
function renderComplication(entry, block, positionText = '') {
  const parts = [`<span class="${block}__complication-name">${esc(entry?.name)}</span>`];
  if (entry?.componentName) {
    parts.push(`<span class="${block}__complication-source">${esc(entry.componentName)}</span>`);
  }
  if (positionText) {
    parts.push(`<span class="${block}__complication-position">${esc(positionText)}</span>`);
  }
  if (entry?.description) {
    parts.push(`<span class="${block}__complication-description">${esc(entry.description)}</span>`);
  }
  return [
    `<li class="${block}__item ${block}__item--complication" data-fabricate-complication-severity="${esc(entry?.severity)}">`,
    `<span class="${block}__label">${parts.join(' — ')}</span>`,
    '</li>',
  ].join('');
}

/**
 * The RENDERED identity of one complication row: every string the row actually emits.
 *
 * Two entries sharing this produce byte-identical markup, whatever differs underneath —
 * which is the only definition of "indistinguishable" that answers the reader's question.
 * Keyed on what is drawn rather than on `(componentId, complicationId)` deliberately: two
 * DIFFERENT complications that a GM happened to name and word identically on one component
 * are just as unreadable as one complication fired twice, and want the same treatment.
 *
 * `severity` is in the key even though it draws no visible text, because it is emitted as a
 * `data-` attribute and drives the row's styling — two rows differing in it already differ.
 *
 * @param {object} entry
 * @returns {string}
 */
function complicationSignature(entry) {
  return JSON.stringify([
    String(entry?.name ?? ''),
    String(entry?.description ?? ''),
    String(entry?.severity ?? ''),
    String(entry?.componentName ?? ''),
  ]);
}

/**
 * The signatures that occur more than once in ONE rendered list.
 *
 * @param {Array<object>} entries
 * @returns {Set<string>}
 */
function repeatedComplicationSignatures(entries) {
  const seen = new Set();
  const repeated = new Set();
  for (const entry of entries) {
    const signature = complicationSignature(entry);
    if (seen.has(signature)) repeated.add(signature);
    else seen.add(signature);
  }
  return repeated;
}

/**
 * The localized "Result N" sentence for one row, or '' when this row cannot state a
 * position.
 *
 * A non-integer or non-positive `position` degrades to no sentence rather than to
 * "Result null": the field is absent on a firing minted before it existed, and a card is a
 * permanent world document, so the safe failure is silence.
 *
 * @param {object} entry
 * @param {(key: string, data?: object) => string} localize Lookup, given the position to fill.
 * @returns {string}
 */
function complicationPositionText(entry, localize) {
  const position = entry?.position;
  if (!Number.isInteger(position) || position < 1) return '';
  return String(localize(COMPLICATION_POSITION_KEY, { position })).replace(
    '{position}',
    String(position)
  );
}

/**
 * Render the fired-complications section, or '' when nothing fired.
 *
 * The ONE renderer all four card builders use. It emits only classes the shipped
 * `fabricate-craft-chat` / `fabricate-gather-chat` rules already define, plus a
 * `--complication` element modifier and a `--complications` section modifier for which
 * there is deliberately no rule yet — the same "unstyled modifier lands on the base
 * treatment" move `BulkSalvageChatCard.js`'s `--mixed` makes, so this needs no new CSS
 * and cannot regress a card that has none.
 *
 * ## The caller has already redacted
 *
 * This renders whatever it is given, so the audience filter is NOT here: every caller
 * feeds it the output of `publicComplications`, which is the only projection that may
 * reach a player. Putting a filter here as well would put the disclosure guarantee in two
 * places and make it ambiguous which one is authoritative.
 *
 * ## The stage position appears only where it disambiguates
 *
 * A complication fires once per result entry, so a component staged twice that went wrong
 * twice legitimately contributes two rows carrying the same authored strings. Those rows
 * must not be merged — `openspec/specs/resolution-modes/spec.md` forbids de-duplicating
 * them, because each is an independently rolled consequence — so they are told apart
 * instead, by naming the entry's place in the list the player is looking at.
 *
 * The rule is: a row states its position when, and only when, ANOTHER row in the SAME
 * rendered list would draw identically. That is the whole test, and it is deliberately
 * narrower than "every row states its position": a complication that fired once is already
 * unambiguous, and a number appended to it is noise a reader has to check against the panel
 * before learning nothing. The decision therefore belongs HERE and nowhere upstream — this
 * is the one place that sees the FINAL row set, which for the aggregate bulk card is
 * assembled from many separate resolutions that no single engine call can see.
 *
 * Rows from different components never collide, because the component name is part of the
 * identity; a bulk card listing two components each at their own position 1 stays silent.
 *
 * @param {object} options
 * @param {Array<object>} [options.entries] Already-redacted complication rows.
 * @param {string} [options.heading] The already-localized section heading.
 * @param {'craft'|'gather'} [options.card] Which card's BEM block to emit.
 * @param {(key: string) => string} [options.localize] Key-only lookup for the position
 *   sentence. Defaults to identity, matching every other builder in this module.
 * @returns {string} HTML, or '' when there is nothing to render.
 */
export function renderComplications({
  entries,
  heading,
  card = 'craft',
  localize = (key) => key,
} = {}) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const block = Object.hasOwn(COMPLICATION_BLOCKS, card)
    ? COMPLICATION_BLOCKS[card]
    : COMPLICATION_BLOCKS.craft;
  const repeated = repeatedComplicationSignatures(entries);
  return [
    `<section class="${block}__section ${block}__section--complications">`,
    `<div class="${block}__heading">${esc(heading)}</div>`,
    `<ul class="${block}__grid">`,
    ...entries.map((entry) =>
      renderComplication(
        entry,
        block,
        repeated.has(complicationSignature(entry)) ? complicationPositionText(entry, localize) : ''
      )
    ),
    '</ul>',
    '</section>',
  ].join('');
}

/**
 * Build the HTML content for a result chat card (crafting or salvage), keyed by a
 * label-key map so the SAME markup and `fabricate-craft-chat` styles back both.
 *
 * On success the card lists the created/recovered results, the consumed source,
 * and tools as separate sections. On failure it shows the failure reason as a
 * notice and merges any consumed + tools into a single "Consumed on Failure"
 * section (mirroring the prior plain-text card's failure branch).
 *
 * @param {object} model
 * @param {'succeeded'|'failed'} model.status
 * @param {string}  model.actorName
 * @param {string}  [model.subjectName] - The recipe (crafting) or source component (salvage).
 * @param {Array<{name:string,img:string,quantity:number,rolled?:{formula:string,total:number}}>}
 *   [model.results] - A `rolled` entry states its roll; `quantity` 0 is an empty award.
 *   An entry whose `kind` is `currency` or `knowledge` is a credit or grant record.
 * @param {Array<{name:string,img:string,quantity:number}>} [model.consumed]
 * @param {Array<{name:string,img:string}>}                 [model.tools]
 * @param {number}  [model.rollValue] - The rolled check total; rendered only when finite
 *   (a no-check "Guaranteed" craft/salvage omits it) and `model.check` is public.
 * @param {{mode:'target'|'up'|'down',steps:number}} [model.tierStep] - Realized routed
 *   tier-step evidence (`data.tierStepApplied`), present only on an actual tier change.
 * @param {object|null} [model.check] - The executed check's display projection, whose evidence
 *   rows render only for a public, non-secret check.
 * @param {string}  [model.failureReason]
 * @param {Array<{name:string,description:string,severity:string,componentName:string}>}
 *   [model.complications] - Component complications this resolution FIRED, already
 *   redacted to the player-visible set by the caller. Absent or empty
 *   renders nothing at all, so a system authoring none is byte-identical.
 * @param {object}  keys - The label-key map (e.g. {@link CRAFTING_CHAT_KEYS}).
 * @param {(key:string)=>string} [localize] - Localization lookup; defaults to identity.
 * @returns {string} HTML string suitable for ChatMessage content.
 */
export function buildResultCard(model = {}, keys, localize = (key) => key) {
  const loc = (key) => localize(key) ?? key;
  const succeeded = model.status === 'succeeded';
  const stateClass = succeeded ? 'fabricate-craft-chat--success' : 'fabricate-craft-chat--failure';
  const title = loc(succeeded ? keys.success : keys.failure);

  const subtitleParts = [`${esc(loc(keys.actor))}: ${esc(model.actorName)}`];
  if (model.subjectName) {
    subtitleParts.push(`${esc(loc(keys.subject))}: ${esc(model.subjectName)}`);
  }

  const rollTotal = renderCheckHead(model, keys, loc);
  const tierStep = renderTierStep(model.tierStep, keys, loc);
  const evidence = renderCheckEvidenceRows(model.check, loc);

  // `iterativeFailure` is a stable code, so it is localized and never printed.
  const reason =
    model.failureReason === 'iterativeFailure'
      ? loc('FABRICATE.Chat.IterativeFailure')
      : model.failureReason;
  const notice =
    !succeeded && reason
      ? `<div class="fabricate-craft-chat__notice">${esc(loc(keys.failureReason))}: ${esc(reason)}</div>`
      : '';

  let sections;
  if (succeeded) {
    sections = [
      renderSection({
        heading: loc(keys.results),
        entries: model.results,
        modifier: 'results',
        // Only a RESULT amount can be rolled, so only the two result sections localize a row.
        localize: loc,
      }),
      renderSection({
        heading: loc(keys.consumed),
        entries: model.consumed,
        modifier: 'consumed',
      }),
      renderSection({ heading: loc(keys.tools), entries: model.tools, modifier: 'tools' }),
    ].filter(Boolean);
  } else {
    // Failure: consumed source + tools were forfeited together — one section.
    const forfeited = [...(model.consumed || []), ...(model.tools || [])];
    sections = [
      // What a failure produced. This branch reads `model.results`, so an award threaded to the
      // card renders as a row. It is first, mirroring the success branch's what-you-got-then-
      // what-it-cost order, and `renderSection` returns '' for an empty list, so a failure card
      // that awards nothing has no such section. Crafting's simple and alchemy failure cards share this branch.
      renderSection({
        heading: loc(keys.producedOnFailure),
        entries: model.results,
        modifier: 'results',
        localize: loc,
      }),
      renderSection({
        heading: loc(keys.consumedOnFailure),
        entries: forfeited,
        modifier: 'consumed',
      }),
    ].filter(Boolean);
  }

  // LAST, after what the resolution produced and what it cost: a complication is a
  // consequence OF the award, so it reads as one only once the award has been stated.
  const complications = renderComplications({
    entries: model.complications,
    heading: loc(keys.complications),
    card: 'craft',
    localize: loc,
  });

  return [
    `<div class="fabricate-craft-chat ${stateClass}">`,
    '<header class="fabricate-craft-chat__header">',
    `<div class="fabricate-craft-chat__title">${esc(title)}</div>`,
    `<div class="fabricate-craft-chat__subtitle">${subtitleParts.join(' · ')}</div>`,
    '</header>',
    rollTotal,
    evidence,
    tierStep,
    notice,
    ...sections,
    complications,
    '</div>',
  ]
    .filter(Boolean)
    .join('');
}

/**
 * Build the HTML content for a crafting result chat card.
 *
 * A thin wrapper over {@link buildResultCard} that maps the crafting model
 * (`recipeName` → subject) onto the shared renderer with {@link CRAFTING_CHAT_KEYS}.
 *
 * @param {object} model - See {@link buildResultCard}; the subject is `recipeName`.
 * @param {(key:string)=>string} [localize] - Localization lookup; defaults to identity.
 * @returns {string} HTML string suitable for ChatMessage content.
 */
export function buildCraftingChatContent(model = {}, localize = (key) => key) {
  return buildResultCard(
    {
      status: model.status,
      actorName: model.actorName,
      subjectName: model.recipeName,
      results: model.results,
      consumed: model.consumed,
      tools: model.tools,
      rollValue: model.rollValue,
      tierStep: model.tierStep,
      check: model.check,
      failureReason: model.failureReason,
      complications: model.complications,
    },
    CRAFTING_CHAT_KEYS,
    localize
  );
}
