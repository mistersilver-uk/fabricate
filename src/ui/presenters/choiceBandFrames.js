/**
 * The Choose one band's frames and the Craft reason, formatted from a band choice's report: each
 * option's parts with `{ have, need, claimedAbove, satisfied }` and the option's `satisfied`
 * verdict. It derives no state of its own, so a frame reads short exactly when the craft refuses.
 */
import { localize } from '../svelte/util/foundryLocalize.js';

import { allOfSpokenName } from './allOfLabel.js';

const toCount = (value) => Math.max(0, Number(value) || 0);

/** A part's stock as the band reads it: what is spare after every claim above, over the need. */
export function partStock(part) {
  const have = toCount(part?.have);
  const claimedAbove = Math.min(have, toCount(part?.claimedAbove));
  return { spare: have - claimedAbove, need: toCount(part?.need), claimedAbove, have };
}

const partsOf = (option) => (Array.isArray(option?.parts) ? option.parts : []);

/** Whether a part reads short: its own verdict, else its spare stock against its need. */
const isShortPart = (part) =>
  typeof part?.satisfied === 'boolean'
    ? !part.satisfied
    : partStock(part).spare < partStock(part).need;

/** The first part, in authored order, that reads short, or null. */
export function firstShortPart(option) {
  return partsOf(option).find(isShortPart) ?? null;
}

const unitWords = (part) => ({
  unit: String(part?.unitLabel ?? ''),
  name: String(part?.name ?? ''),
});

/** How many more of a short part the option needs; 0 when no count shows it short. */
const shortCount = (part) => (part ? Math.max(0, partStock(part).need - partStock(part).spare) : 0);

/** How many of a part the rows above took: a coin part counts in its unit. */
const usedAbove = (part, count) =>
  part?.isCurrency
    ? localize('FABRICATE.App.Crafting.Band.UsedAboveCurrency', {
        count,
        unit: unitWords(part).unit,
      })
    : localize('FABRICATE.App.Crafting.Band.UsedAbove', { count });

function shortFoot(option) {
  if (option?.stale === true) return { foot: localize('FABRICATE.App.Crafting.Band.Stale') };
  const part = firstShortPart(option);
  const count = shortCount(part);
  if (count === 0) return { foot: localize('FABRICATE.App.Crafting.Band.Short') };
  const { have, need, claimedAbove } = partStock(part);
  const foot = part?.isCurrency
    ? localize('FABRICATE.App.Crafting.Band.NeedMoreCurrency', { count, ...unitWords(part) })
    : localize('FABRICATE.App.Crafting.Band.NeedMore', { count, name: String(part?.name ?? '') });
  const causedAbove = claimedAbove > 0 && have >= need;
  return {
    foot,
    footDetail: causedAbove ? usedAbove(part, claimedAbove) : '',
  };
}

/** A locked frame reads chosen or not used; a chosen short one keeps its shortage in its detail. */
function footOf(option, { chosen, locked }) {
  const short = option?.satisfied !== true;
  if (locked) {
    const foot = localize(
      chosen ? 'FABRICATE.App.Crafting.Band.Chosen' : 'FABRICATE.App.Crafting.Band.NotUsed'
    );
    return { foot, footDetail: chosen && short ? shortFoot(option).foot : '' };
  }
  if (short) return shortFoot(option);
  return {
    foot: localize(
      chosen ? 'FABRICATE.App.Crafting.Band.Chosen' : 'FABRICATE.App.Crafting.Band.Ready'
    ),
  };
}

function partReading(part) {
  const need = partStock(part).need;
  return part?.isCurrency
    ? localize('FABRICATE.App.Crafting.Band.PartCurrency', { need, ...unitWords(part) })
    : localize('FABRICATE.App.Crafting.Band.Part', { need, name: String(part?.name ?? '') });
}

function tileOf(part, index, artOf) {
  const { spare, need } = partStock(part);
  return {
    key: `${index}:${part?.componentId ?? part?.name ?? ''}`,
    name: String(part?.name ?? ''),
    ...artOf(part),
    pip: `${spare}/${need}`,
    short: isShortPart(part),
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
      label: localize('FABRICATE.App.Crafting.Band.Frame', {
        n: index + 1,
        parts: allOfSpokenName(parts.map(partReading)),
        state: locked && footDetail ? footDetail : foot,
      }),
      tiles: parts.map((part, partIndex) => tileOf(part, partIndex, artOf)),
    };
  });
  const groupName = String(choice?.groupName ?? '');
  return {
    groupId: choice?.groupId ?? null,
    groupName,
    title: groupName
      ? localize('FABRICATE.App.Crafting.Band.TitleNamed', { group: groupName })
      : localize('FABRICATE.App.Crafting.Band.Title'),
    chosenId,
    frames,
  };
}

/** The live-region sentence for choosing frame `frameId` of `choice`. */
export function bandChoiceAnnouncement(choice, frameId) {
  const options = Array.isArray(choice?.options) ? choice.options : [];
  const index = options.findIndex((option, at) => String(option?.optionIndex ?? at) === frameId);
  const group = String(choice?.groupName ?? '');
  return group
    ? localize('FABRICATE.App.Crafting.Band.Announce', { n: index + 1, group })
    : localize('FABRICATE.App.Crafting.Band.AnnounceUnnamed', { n: index + 1 });
}

/** The band choices in a craftability's `ingredientChoices`, in authored order. */
export function bandChoices(craftability) {
  const choices = Array.isArray(craftability?.ingredientChoices)
    ? craftability.ingredientChoices
    : [];
  return choices.filter((choice) => choice?.kind === 'option' && choice.band === true);
}

/** The reason's lang key by what is short, for a band with a name and for one without. */
const REASON_KEYS = Object.freeze({
  part: ['FABRICATE.App.Crafting.Band.Reason', 'FABRICATE.App.Crafting.Band.ReasonUnnamed'],
  currency: [
    'FABRICATE.App.Crafting.Band.ReasonCurrency',
    'FABRICATE.App.Crafting.Band.ReasonCurrencyUnnamed',
  ],
  uncounted: [
    'FABRICATE.App.Crafting.Band.ReasonShort',
    'FABRICATE.App.Crafting.Band.ReasonShortUnnamed',
  ],
});

/** The Craft reason a chosen short frame adds, naming the first blocked band's first short part
 * with that part's own spare and need; `''` while every chosen frame is ready. */
export function choiceBandReason(craftability) {
  for (const choice of bandChoices(craftability)) {
    const chosen = (choice.options ?? []).find(
      (option) => option?.optionIndex === choice.selectedOptionIndex
    );
    if (!chosen || chosen.satisfied === true) continue;
    const group = String(choice.groupName ?? '');
    const reason = (short) => REASON_KEYS[short][group ? 0 : 1];
    const part = firstShortPart(chosen);
    if (shortCount(part) === 0) return localize(reason('uncounted'), { group });
    const { spare, need } = partStock(part);
    const words = { group, need, have: spare, ...unitWords(part) };
    return localize(reason(part?.isCurrency ? 'currency' : 'part'), words);
  }
  return '';
}
