// What the recipe details header says about a shortfall, and how long ago a new recipe was learned,
// as localization keys and data. The figures come from the live craftability the pane draws, so the
// notice never states one the requirement tiles contradict; an unknown figure leaves its line out.

import { isNewlyLearned } from '../../../../systems/learnedWorldTime.js';
import { craftingShortfallLabel } from '../../util/craftingRecipeStatus.js';

// How the engine describes a requirement that has no name of its own, such as "3x metal".
const DESCRIBED = /^\d+x\s+/;

/**
 * A short requirement's `{ name, tagged }`. A choice group is named by its authored name, never by
 * one option, since any would do; an unnamed one has no name to give. A tag is named without the
 * quantity its description leads with, which the notice states itself.
 */
function entryName(state, choices) {
  if (state.hasChoice) {
    const choice = choices.find(
      (entry) => entry.kind === 'option' && entry.groupId === state.groupId
    );
    const name = String(choice?.groupName ?? '');
    return { name: DESCRIBED.test(name) ? '' : name, tagged: false };
  }
  const name = String(state.name ?? '');
  const tagged = !state.componentId && DESCRIBED.test(name);
  return { name: tagged ? name.replace(DESCRIBED, '') : name, tagged };
}

/** The live reading's short requirements, or `null` when it cannot name every one of them. */
function shortEntries(craftability) {
  if (!craftability) return null;
  const essences = (craftability.essenceStates ?? []).filter((state) => !state.satisfied);
  const short = (craftability.ingredientStates ?? []).filter((state) => !state.satisfied);
  const choices = craftability.ingredientChoices ?? [];
  const entries = short.map((state) => ({
    ...entryName(state, choices),
    have: Number(state.have ?? 0),
    need: Number(state.need ?? 0),
  }));
  const countable = entries.every(({ name }) => name) && short.every((state) => !state.isCurrency);
  return essences.length === 0 && countable ? entries : null;
}

const missingTools = (craftability) =>
  (craftability?.toolStates ?? []).filter((tool) => tool.available !== true);

function itemText({ name, have, need, tagged }, localize) {
  const count = Math.max(need - have, 0);
  if (!tagged) return localize('FABRICATE.App.Crafting.Shortfall.Item', { count, name });
  return count === 1
    ? localize('FABRICATE.App.Crafting.Shortfall.TaggedItem', { count, name })
    : localize('FABRICATE.App.Crafting.Shortfall.TaggedItems', { count, name });
}

function itemList(entries, localize) {
  return entries.map((entry) => itemText(entry, localize)).join(', ');
}

function nearNotice(gap, entries, craftability) {
  const [entry] = entries ?? [];
  const single = entries?.length === 1 && missingTools(craftability).length === 0;
  const title = single
    ? {
        key: 'FABRICATE.App.Crafting.Shortfall.Component',
        data: { quantity: entry.need - entry.have, name: entry.name },
      }
    : craftingShortfallLabel(gap);
  const detail = single
    ? {
        key: 'FABRICATE.App.Crafting.Shortfall.HaveOf',
        data: { have: entry.have, need: entry.need },
      }
    : null;
  return { title, detail, offersAdd: true };
}

// Whether the live reading has any component or essence short, named or not.
const componentsShort = (craftability) =>
  [...(craftability?.ingredientStates ?? []), ...(craftability?.essenceStates ?? [])].some(
    (state) => !state.satisfied
  );

function toolNotice(gap, entries, craftability, localize) {
  const title = craftingShortfallLabel(gap);
  if (!entries) return { title, detail: null, offersAdd: componentsShort(craftability) };
  if (entries.length === 0)
    return {
      title,
      detail: { key: 'FABRICATE.App.Crafting.Shortfall.AskForTool' },
      offersAdd: false,
    };
  return {
    title,
    detail: {
      key: 'FABRICATE.App.Crafting.Shortfall.AlsoShort',
      data: { items: itemList(entries, localize) },
    },
    offersAdd: true,
  };
}

function shortNotice(gap, entries, localize) {
  const named = entries?.length > 1;
  return {
    title: named
      ? { key: 'FABRICATE.App.Crafting.Shortfall.Components', data: { count: entries.length } }
      : craftingShortfallLabel(gap),
    detail: named
      ? {
          key: 'FABRICATE.App.Crafting.Shortfall.List',
          data: { items: itemList(entries, localize) },
        }
      : null,
    offersAdd: true,
  };
}

/**
 * The shortfall notice for a row `kind` from `craftingRowStatus`: `near`, `tool` or `short`.
 * `gap` is the listing's requirement gap, or `null` when only the live reading found the shortfall.
 * Returns `{ title, detail, offersAdd }`, where a `null` title keeps the generic reason.
 */
export function shortfallNotice({ kind, gap, craftability, localize }) {
  const entries = shortEntries(craftability);
  if (kind === 'tool') return toolNotice(gap, entries, craftability, localize);
  // The live reading may find more short than the listing did, and then it is the one to state.
  if (kind === 'near' && !(entries?.length > 1)) return nearNotice(gap, entries, craftability);
  return shortNotice(gap, entries, localize);
}

/** "Learned N days ago" for a recipe still new by the world clock, else `null`. */
export function learnedAgo({ learnedAtWorld, now, secondsPerDay }) {
  if (!isNewlyLearned({ learnedAtWorld, now, secondsPerDay })) return null;
  const perDay = Number.isFinite(secondsPerDay) && secondsPerDay > 0 ? secondsPerDay : 86_400;
  const seconds = Math.max(now - learnedAtWorld, 0);
  const days = Math.floor(seconds / perDay);
  const hours = Math.floor(seconds / (perDay / 24));
  if (days >= 1) {
    return days === 1
      ? { key: 'FABRICATE.App.Crafting.Detail.LearnedDayAgo' }
      : { key: 'FABRICATE.App.Crafting.Detail.LearnedDaysAgo', data: { count: days } };
  }
  if (hours >= 1) {
    return hours === 1
      ? { key: 'FABRICATE.App.Crafting.Detail.LearnedHourAgo' }
      : { key: 'FABRICATE.App.Crafting.Detail.LearnedHoursAgo', data: { count: hours } };
  }
  return { key: 'FABRICATE.App.Crafting.Detail.LearnedJustNow' };
}
