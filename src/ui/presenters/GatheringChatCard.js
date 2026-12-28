/**
 * Pure presentation helper for the gathering result chat card.
 *
 * `buildGatheringChatContent` takes an already-resolved, plain data model (no
 * Foundry documents, no globals) and returns the HTML string posted via
 * `ChatMessage.create`. Keeping it pure makes the card markup trivially
 * unit-testable without stubbing `game`/`ChatMessage`, mirroring the engine's
 * "resolve to plain models, then render" split. All image/name resolution
 * happens in the caller (`systems/gatheringChatModel.js`); this module only formats.
 *
 * The fired-complications block and the result pill come from
 * {@link module:src/ui/presenters/CraftingChatCard}. A complication row is the
 * same row on all four cards, so a local copy here would be a fourth spelling of one
 * `<li>` — the duplication the crafting card's exported atoms exist to prevent. Both
 * shared renderers are parameterised by BEM block, so they emit this card's own
 * `fabricate-gather-chat` classes, which share the crafting card's rules.
 *
 * The run's own facts (the reason, the Routed outcome, the steps awarded, what was used up and
 * "nothing brought back") are drawn only from `model.facts`, which the model leaves null wherever
 * the place keeps them from the player.
 */

import { DEFAULT_GATHERING_EVENT_IMG } from '../../gatheringImageDefaults.js';
import { formatList } from '../svelte/util/foundryLocalize.js';

import { renderComplications, renderResultPill, rolledAmountText } from './CraftingChatCard.js';
import { esc } from './htmlEscape.js';
import { RESULT_KIND_GLYPHS } from './resultKindGlyphs.js';

const COMPONENT_FALLBACK_IMG = 'icons/svg/item-bag.svg';
const EVENT_FALLBACK_IMG = DEFAULT_GATHERING_EVENT_IMG;

const CHAT_KEYS = Object.freeze({
  success: 'FABRICATE.Chat.GatherSuccess',
  failure: 'FABRICATE.Chat.GatherFailure',
  actor: 'FABRICATE.Chat.GatherActor',
  task: 'FABRICATE.Chat.GatherTask',
  components: 'FABRICATE.Chat.GatherComponents',
  nothing: 'FABRICATE.Chat.GatherNothing',
  events: 'FABRICATE.Chat.GatherEvents',
  toolsBroken: 'FABRICATE.Chat.GatherToolsBroken',
  stamina: 'FABRICATE.Chat.GatherStamina',
  nodes: 'FABRICATE.Chat.GatherNodes',
  // Deliberately NOT `Gather`-prefixed: a complication is the same object on every card
  // and reads one shared heading key, on the `FABRICATE.Chat.Roll` precedent.
  complications: 'FABRICATE.Chat.Complications',
  // Crafting's own words for its reason line and the items it used up.
  reason: 'FABRICATE.Chat.FailureReason',
  consumed: 'FABRICATE.Chat.Consumed',
  nothingBack: 'FABRICATE.Chat.GatherNothingBack',
  stepsAwarded: 'FABRICATE.Chat.GatherStepsAwarded',
  stepAwarded: 'FABRICATE.Chat.GatherStepAwarded',
});

/** Each failure cause's sentence. A trigger on a d100 face and a missing name read their own. */
const REASON_KEYS = Object.freeze({
  check: 'FABRICATE.Chat.GatherReason.Check',
  routedOutcome: 'FABRICATE.Chat.GatherReason.RoutedOutcome',
  routedOutside: 'FABRICATE.Chat.GatherReason.RoutedOutside',
  noStep: 'FABRICATE.Chat.GatherReason.NoStep',
  tool: 'FABRICATE.Chat.GatherReason.Tool',
  event: 'FABRICATE.Chat.GatherReason.Event',
  trigger: 'FABRICATE.Chat.GatherReason.Trigger',
  d100Natural1: 'FABRICATE.Chat.GatherReason.D100Natural1',
  d100Below: 'FABRICATE.Chat.GatherReason.D100Below',
});

// FontAwesome glyphs (Foundry bundles FA6) for the footer stat pills.
const STAT_ICONS = Object.freeze({
  stamina: 'fas fa-bolt',
  nodes: 'fas fa-mountain',
});

/**
 * Render one image-backed entry (component, event, or broken tool) as a list
 * item. `quantity` is rendered as a `N×` prefix when present and > 1.
 */
function renderItem({ name, img, quantity }, fallbackImg) {
  const label = Number(quantity) > 1 ? `${Number(quantity)}× ${esc(name)}` : esc(name);
  return [
    '<li class="fabricate-gather-chat__item">',
    `<img class="fabricate-gather-chat__icon" src="${esc(img || fallbackImg)}" alt="" />`,
    `<span class="fabricate-gather-chat__label">${label}</span>`,
    '</li>',
  ].join('');
}

/** One currency credit as a list item: the coin glyph in place of an image, the amount and unit,
 *  and the roll that made it, as the crafting card states a credit. */
function renderCredit({ amount, unit, unitName, rolled }, localize) {
  const parts = [`${amount} ${unitName || unit}`, rolledAmountText(rolled, amount, localize)];
  return [
    '<li class="fabricate-gather-chat__item fabricate-gather-chat__item--reward" data-reward-kind="currency">',
    `<i class="fabricate-gather-chat__icon ${RESULT_KIND_GLYPHS.currency}" aria-hidden="true"></i>`,
    `<span class="fabricate-gather-chat__label">${esc(parts.filter(Boolean).join(' · '))}</span>`,
    '</li>',
  ].join('');
}

/** A reward the player still has to pick in the Journal, drawn as a credit is, with the gift glyph
 *  and the crafting card's words. */
function renderAwardChoice(localize) {
  return [
    '<li class="fabricate-gather-chat__item fabricate-gather-chat__item--reward" data-reward-kind="awardChoice">',
    '<i class="fabricate-gather-chat__icon fa-solid fa-gift" aria-hidden="true"></i>',
    `<span class="fabricate-gather-chat__label">${esc(localize('FABRICATE.Chat.AwardChoicePending'))}</span>`,
    '</li>',
  ].join('');
}

/** One awarded entry: a credit, a pending choice, else an image-backed item. */
function renderAward(entry, fallbackImg, localize) {
  if (entry?.kind === 'currency') return renderCredit(entry, localize);
  if (entry?.kind === 'awardChoice') return renderAwardChoice(localize);
  return renderItem(entry, fallbackImg);
}

/**
 * Render a titled section with an icon grid; returns '' when there are no entries. A modifier is
 * passed as its whole class, written literally, so a selector naming it can find it in source.
 */
function renderSection({ heading, entries, fallbackImg, modifierClass, localize }) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const sectionClass = modifierClass
    ? `fabricate-gather-chat__section ${modifierClass}`
    : 'fabricate-gather-chat__section';
  return [
    `<section class="${sectionClass}">`,
    `<div class="fabricate-gather-chat__heading">${esc(heading)}</div>`,
    '<ul class="fabricate-gather-chat__grid">',
    ...entries.map((entry) => renderAward(entry, fallbackImg, localize)),
    '</ul>',
    '</section>',
  ].join('');
}

/**
 * Render the explicit "you found nothing" section.
 *
 * A successful gather that awards nothing is a legitimate outcome — in d100 mode every
 * drop row can miss its threshold, and the attempt still reports success because status
 * is decided by events, not by drops. Rendering NOTHING for that case produced a card
 * with only a "Gathering Successful" banner, which is indistinguishable from the module
 * being broken: the node and stamina were spent and the player was told nothing. Empty
 * events and broken-tool sections stay omitted, because there "absent" correctly reads
 * as "none happened"; only the results section needs to say so out loud.
 */
function renderEmptyResults(heading, message) {
  return [
    '<section class="fabricate-gather-chat__section fabricate-gather-chat__section--empty">',
    `<div class="fabricate-gather-chat__heading">${esc(heading)}</div>`,
    `<p class="fabricate-gather-chat__empty">${esc(message)}</p>`,
    '</section>',
  ].join('');
}

/**
 * Render a single footer stat as a bordered pill with a leading icon; returns
 * '' when the value is null/undefined.
 */
function renderStat(icon, label, value) {
  if (value === null || value === undefined) return '';
  return [
    '<span class="fabricate-gather-chat__stat">',
    `<i class="fabricate-gather-chat__stat-icon ${esc(icon)}" aria-hidden="true"></i>`,
    `<span class="fabricate-gather-chat__stat-text">${esc(label)}: <span class="fabricate-gather-chat__stat-value">${esc(value)}</span></span>`,
    '</span>',
  ].join('');
}

/** `key`'s sentence with its slots filled. The engine's lookup formats, and drops any slot it is
 *  not given, so the values go with the key; the fill after is for a lookup that leaves them. */
function sentence(loc, key, values) {
  return String(loc(key, values)).replaceAll(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
}

/** Which key a cause reads: a d100 trigger names its face, and a cause missing its name reads the
 *  plain sentence. A `generic` cause names nothing, so the card draws no reason. */
function reasonKey(cause) {
  if (cause.code === 'trigger' && cause.face != null) {
    return 'FABRICATE.Chat.GatherReason.D100Trigger';
  }
  if (cause.code === 'routedOutcome' && !cause.outcome) return REASON_KEYS.check;
  if (cause.code === 'event' && !(cause.events?.length > 0)) {
    return 'FABRICATE.Chat.GatherReason.EventUnnamed';
  }
  return REASON_KEYS[cause.code] ?? null;
}

/** The reason a failed run failed, as crafting's notice states it, or ''. */
function renderReason(cause, loc) {
  const key = cause ? reasonKey(cause) : null;
  if (!key) return '';
  const values = {
    outcome: cause.outcome ?? '',
    event: formatList(cause.events ?? []),
    face: cause.face ?? '',
    below: cause.below ?? '',
  };
  // The cause's code names the rule, never its trigger, so a reader can tell causes apart unworded.
  return (
    `<div class="fabricate-gather-chat__notice" data-gather-chat-reason="${esc(cause.code)}">` +
    `${esc(loc(CHAT_KEYS.reason))}: ${esc(sentence(loc, key, values))}</div>`
  );
}

/** "Awarded {n} of {m} steps", counting Reached and Partial, or ''. The engine keeps no steps on a
 *  failed run, so only a success draws them; its own class keeps them out of the notice's tint. */
function renderSteps(steps, loc) {
  if (!steps) return '';
  const key = steps.total === 1 ? CHAT_KEYS.stepAwarded : CHAT_KEYS.stepsAwarded;
  const values = { n: steps.awarded, m: steps.total };
  return `<div class="fabricate-gather-chat__steps" data-gather-chat-steps>${esc(sentence(loc, key, values))}</div>`;
}

/**
 * The run's own facts as the card's lines, each '' when it has nothing to say, and all of them ''
 * when `facts` is null, as it is wherever the place keeps them from the player.
 */
function renderFacts(model, awarded, loc) {
  const facts = model.facts;
  if (!facts || typeof facts !== 'object') {
    return { outcome: '', head: [], nothingBack: '', consumed: '' };
  }
  const succeeded = model.status === 'succeeded';
  return {
    // The pill's tone follows the verdict, not the outcome: an outcome is named either way.
    outcome: facts.outcome
      ? renderResultPill({ block: 'gather', succeeded, text: facts.outcome })
      : '',
    head: [succeeded ? renderSteps(facts.steps, loc) : renderReason(facts.cause, loc)],
    nothingBack:
      !succeeded && awarded.length === 0 && model.awardPending !== true
        ? renderEmptyResults(loc(CHAT_KEYS.components), loc(CHAT_KEYS.nothingBack))
        : '',
    consumed: renderSection({
      heading: loc(CHAT_KEYS.consumed),
      entries: facts.usedUp,
      fallbackImg: COMPONENT_FALLBACK_IMG,
      modifierClass: 'fabricate-gather-chat__section--consumed',
    }),
  };
}

/**
 * Build the HTML content for a gathering result chat card.
 *
 * @param {object} model
 * @param {'succeeded'|'failed'} model.status
 * @param {string}  model.actorName
 * @param {string}  [model.taskName]
 * @param {Array<{name:string,img:string,quantity:number}>} [model.components]
 * @param {Array<{unit:string,amount:number}>} [model.currency] - The run's currency credits.
 * @param {boolean} [model.withheld] - The run's awards may be withheld, as an opaque blind run's
 *   currency is, so an empty haul draws no "nothing found" line.
 * @param {boolean} [model.awardPending] - The run left a reward for the player to pick in the
 *   Journal, listed last among its awards.
 * @param {Array<{name:string,img:string}>}                 [model.events]
 * @param {Array<{name:string,img:string}>}                 [model.brokenTools]
 * @param {number|null} [model.staminaSpent]
 * @param {number|null} [model.nodesRemaining]
 * @param {object|null} [model.facts] - The run's own facts, null where the place keeps them from
 *   the player: its failure `cause`, its Routed `outcome` name, its `steps` awarded of all, and
 *   the items its start `usedUp`.
 * @param {Array<{name:string,description:string,severity:string,componentName:string}>}
 *   [model.complications] - Fired component complications, already redacted to the
 *   player-visible set by the caller.
 * @param {(key:string, data?:object)=>string} [localize] - Localization lookup, given the values
 *   of a key's slots as Foundry's format takes them; defaults to identity.
 * @returns {string} HTML string suitable for ChatMessage content.
 */
export function buildGatheringChatContent(model = {}, localize = (key) => key) {
  const loc = (key, data = {}) => localize(key, data) ?? key;
  const succeeded = model.status === 'succeeded';
  const awarded = [
    ...(Array.isArray(model.components) ? model.components : []),
    ...(Array.isArray(model.currency)
      ? model.currency.map((c) => ({ ...c, kind: 'currency' }))
      : []),
    ...(model.awardPending === true ? [{ kind: 'awardChoice' }] : []),
  ];
  const awardedNothing =
    succeeded && awarded.length === 0 && model.withheld !== true && model.awardPending !== true;
  // A distinct modifier so a success that awarded nothing can be styled apart from a
  // full success without changing the title — the check DID succeed.
  const emptyOrSuccess = awardedNothing
    ? 'fabricate-gather-chat--empty'
    : 'fabricate-gather-chat--success';
  const stateClass = succeeded ? emptyOrSuccess : 'fabricate-gather-chat--failure';
  const title = loc(succeeded ? CHAT_KEYS.success : CHAT_KEYS.failure);

  const subtitleParts = [`${esc(loc(CHAT_KEYS.actor))}: ${esc(model.actorName)}`];
  if (model.taskName) {
    subtitleParts.push(`${esc(loc(CHAT_KEYS.task))}: ${esc(model.taskName)}`);
  }

  const facts = renderFacts(model, awarded, loc);
  const sections = [
    ...facts.head,
    facts.nothingBack ||
      (awardedNothing
        ? renderEmptyResults(loc(CHAT_KEYS.components), loc(CHAT_KEYS.nothing))
        : renderSection({
            heading: loc(CHAT_KEYS.components),
            entries: awarded,
            fallbackImg: COMPONENT_FALLBACK_IMG,
            localize: loc,
          })),
    facts.consumed,
    renderSection({
      heading: loc(CHAT_KEYS.events),
      entries: model.events,
      fallbackImg: EVENT_FALLBACK_IMG,
      modifierClass: 'fabricate-gather-chat__section--event',
    }),
    renderSection({
      heading: loc(CHAT_KEYS.toolsBroken),
      entries: model.brokenTools,
      fallbackImg: COMPONENT_FALLBACK_IMG,
      modifierClass: 'fabricate-gather-chat__section--tools',
    }),
  ].filter(Boolean);

  const stats = [
    renderStat(STAT_ICONS.stamina, loc(CHAT_KEYS.stamina), model.staminaSpent),
    renderStat(STAT_ICONS.nodes, loc(CHAT_KEYS.nodes), model.nodesRemaining),
  ].filter(Boolean);

  const footer =
    stats.length > 0
      ? `<footer class="fabricate-gather-chat__footer">${stats.join('')}</footer>`
      : '';

  // Above the stat footer and below the sections, matching the crafting and salvage
  // cards' "what the award cost you, then what it did to you" order.
  const complications = renderComplications({
    entries: model.complications,
    heading: loc(CHAT_KEYS.complications),
    card: 'gather',
    localize: loc,
  });

  return [
    `<div class="fabricate-gather-chat ${stateClass}">`,
    '<header class="fabricate-gather-chat__header">',
    `<div class="fabricate-gather-chat__title">${esc(title)}</div>`,
    `<div class="fabricate-gather-chat__subtitle">${subtitleParts.join(' · ')}</div>`,
    '</header>',
    facts.outcome,
    ...sections,
    complications,
    footer,
    '</div>',
  ]
    .filter(Boolean)
    .join('');
}
