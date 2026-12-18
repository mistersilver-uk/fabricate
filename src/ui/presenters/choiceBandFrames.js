/**
 * The Choose one band's frames and the Craft reason, formatted from a band choice's report: each
 * option's parts with `{ have, need, claimedAbove }` and the option's `satisfied` verdict. It
 * derives no state of its own, so a frame reads short exactly when the craft would refuse it.
 */
import { localize } from '../svelte/util/foundryLocalize.js';

import { allOfSpokenName } from './allOfLabel.js';

const BAND = 'FABRICATE.App.Crafting.Band';

const toCount = (value) => Math.max(0, Number(value) || 0);

/** A part's stock as the band reads it: what is spare after every claim above, over the need. */
export function partStock(part) {
  const have = toCount(part?.have);
  const claimedAbove = Math.min(have, toCount(part?.claimedAbove));
  return { spare: have - claimedAbove, need: toCount(part?.need), claimedAbove, have };
}

const partsOf = (option) => (Array.isArray(option?.parts) ? option.parts : []);

/** The first part, in authored order, whose spare stock falls short of its need. */
export function firstShortPart(option) {
  const parts = partsOf(option);
  return parts.find((part) => partStock(part).spare < partStock(part).need) ?? parts[0] ?? null;
}

const unitWords = (part) => ({
  unit: String(part?.unitLabel ?? ''),
  name: String(part?.name ?? ''),
});

function shortFoot(part) {
  const { spare, need, have, claimedAbove } = partStock(part);
  const count = need - spare;
  const foot = part?.isCurrency
    ? localize(`${BAND}.NeedMoreCurrency`, { count, ...unitWords(part) })
    : localize(`${BAND}.NeedMore`, { count, name: String(part?.name ?? '') });
  const causedAbove = claimedAbove > 0 && have >= need;
  return {
    foot,
    footDetail: causedAbove ? localize(`${BAND}.UsedAbove`, { count: claimedAbove }) : '',
  };
}

function footOf(option, { chosen, locked }) {
  if (locked) return { foot: localize(chosen ? `${BAND}.Chosen` : `${BAND}.NotUsed`) };
  if (option?.satisfied !== true) return shortFoot(firstShortPart(option));
  return { foot: localize(chosen ? `${BAND}.Chosen` : `${BAND}.Ready`) };
}

function partReading(part) {
  const need = partStock(part).need;
  return part?.isCurrency
    ? localize(`${BAND}.PartCurrency`, { need, ...unitWords(part) })
    : localize(`${BAND}.Part`, { need, name: String(part?.name ?? '') });
}

function tileOf(part, index, artOf) {
  const { spare, need } = partStock(part);
  return {
    key: `${index}:${part?.componentId ?? part?.name ?? ''}`,
    name: String(part?.name ?? ''),
    ...artOf(part),
    pip: `${spare}/${need}`,
    short: spare < need,
  };
}

/**
 * The band for one `kind: 'option'` choice: `{ groupId, chosenId, frames }`. `artOf(part)`
 * answers a tile's `{ art, icon, tint }`; `locked` reads the frames as a record.
 */
export function choiceBandFrames(choice, { artOf = () => ({}), locked = false } = {}) {
  const options = Array.isArray(choice?.options) ? choice.options : [];
  const chosenId = String(choice?.selectedOptionIndex ?? '');
  const frames = options.map((option, index) => {
    const id = String(option?.optionIndex ?? index);
    const chosen = id === chosenId;
    const { foot, footDetail = '' } = footOf(option, { chosen, locked });
    const parts = partsOf(option);
    return {
      id,
      optionIndex: Number(option?.optionIndex ?? index),
      short: option?.satisfied !== true,
      foot,
      footDetail,
      label: localize(`${BAND}.Frame`, {
        n: index + 1,
        parts: allOfSpokenName(parts.map(partReading)),
        state: foot,
      }),
      tiles: parts.map((part, partIndex) => tileOf(part, partIndex, artOf)),
    };
  });
  return {
    groupId: choice?.groupId ?? null,
    groupName: String(choice?.groupName ?? ''),
    chosenId,
    frames,
  };
}

/** The live-region sentence for choosing frame `frameId` of `choice`. */
export function bandChoiceAnnouncement(choice, frameId) {
  const options = Array.isArray(choice?.options) ? choice.options : [];
  const index = options.findIndex((option, at) => String(option?.optionIndex ?? at) === frameId);
  return localize(`${BAND}.Announce`, {
    n: index + 1,
    group: String(choice?.groupName ?? ''),
  });
}

/** The band choices in a craftability's `ingredientChoices`, in authored order. */
export function bandChoices(craftability) {
  const choices = Array.isArray(craftability?.ingredientChoices)
    ? craftability.ingredientChoices
    : [];
  return choices.filter((choice) => choice?.kind === 'option' && choice.band === true);
}

/** The Craft reason a chosen short frame adds, naming the first blocked band's first short part
 * with that part's own spare and need; `''` while every chosen frame is ready. */
export function choiceBandReason(craftability) {
  for (const choice of bandChoices(craftability)) {
    const chosen = (choice.options ?? []).find(
      (option) => option?.optionIndex === choice.selectedOptionIndex
    );
    if (!chosen || chosen.satisfied === true) continue;
    const part = firstShortPart(chosen);
    const { spare, need } = partStock(part);
    const words = { group: String(choice.groupName ?? ''), need, have: spare, ...unitWords(part) };
    return localize(part?.isCurrency ? `${BAND}.ReasonCurrency` : `${BAND}.Reason`, words);
  }
  return '';
}
