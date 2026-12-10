/**
 * What the page header says on the iterative library routes, and on Recipes, Crafting Settings and
 * Checks › Crafting in an iterative system: its title, its lede and the name of its action group,
 * where Crafting Settings and Checks › Crafting answer their lede alone and Sessions, which has no
 * header actions, no group name. `null` for any other route, so the header model asks this first.
 * Every key is a literal, because `lang-keys-no-orphans` cannot see a built one.
 */
import { interpolate } from '../checks/checksCopy.js';

/** The Crafting Action editor's lede, in the wording for how many effects and whether it rolls. */
function editorLede(text, system, heading) {
  const count = heading?.effectCount ?? 0;
  const one = count === 1;
  let sentence;
  if (heading?.rollsCheck) {
    sentence = one
      ? text(
          'FABRICATE.Admin.Manager.Iterative.ActionSubtitleRollsOne',
          'Action in {system} · rolls the crafting check · 1 effect'
        )
      : text(
          'FABRICATE.Admin.Manager.Iterative.ActionSubtitleRolls',
          'Action in {system} · rolls the crafting check · {count} effects'
        );
  } else {
    sentence = one
      ? text(
          'FABRICATE.Admin.Manager.Iterative.ActionSubtitleNoCheckOne',
          'Action in {system} · no check · 1 effect'
        )
      : text(
          'FABRICATE.Admin.Manager.Iterative.ActionSubtitleNoCheck',
          'Action in {system} · no check · {count} effects'
        );
  }
  return interpolate(sentence, { system, count });
}

/** The Recipes library's copy in an iterative system, whose lede names the mode. */
function recipesCopy(text, system) {
  return {
    title: text('FABRICATE.Admin.Manager.Recipe.Title', 'Recipes'),
    subtitle: interpolate(
      text(
        'FABRICATE.Admin.Manager.Iterative.RecipesSubtitle',
        'Every recipe in {system} resolves as Iterative: each step is worked over sessions.'
      ),
      { system }
    ),
    actionsLabel: text('FABRICATE.Admin.Manager.Recipe.Actions', 'Recipe actions'),
  };
}

/** Crafting Settings' lede in an iterative system; its title and action group stay the shipped ones. */
const craftingSettingsCopy = (text, system) => ({
  subtitle: interpolate(
    text(
      'FABRICATE.Admin.Manager.Iterative.CraftingSettingsSubtitle',
      'How crafting resolves in {system}, who can see recipes, how salvage works, and which features it uses.'
    ),
    { system }
  ),
});

/** Checks › Crafting's lede in an iterative system, whose check is rolled per session. */
const checksCraftingCopy = (text, system) => ({
  subtitle: interpolate(
    text(
      'FABRICATE.Admin.Manager.Checks.Iterative.Subtitle',
      'Configure how crafting sessions are checked in {system}.'
    ),
    { system }
  ),
});

/** The Sessions lede's clauses, which its one localized pattern places in rank order. */
const sessionsClauses = (text) => ({
  supply: text(
    'FABRICATE.Admin.Manager.Iterative.Sessions.ClauseSupply',
    'where sessions come from'
  ),
  circumstances: text(
    'FABRICATE.Admin.Manager.Iterative.Sessions.ClauseCircumstances',
    'the circumstance each is worked in'
  ),
  everySession: text(
    'FABRICATE.Admin.Manager.Iterative.Sessions.ClauseEverySession',
    'effects after every session'
  ),
  statuses: text(
    'FABRICATE.Admin.Manager.Iterative.Sessions.ClauseStatusesAdjustments',
    'statuses and adjustments that actions share'
  ),
});

const SYSTEM_ROUTE_COPY = Object.freeze({
  recipes: recipesCopy,
  'crafting-settings': craftingSettingsCopy,
});

/** @returns {{ title?: string, subtitle: string, actionsLabel?: string } | null} */
export function iterativeHeaderCopy({
  currentView,
  selectedSystem,
  text,
  iterativeRoute,
  isChecksRoute,
  checksActiveTab,
}) {
  const system = selectedSystem?.name || '';
  if (isChecksRoute) {
    const iterative = selectedSystem?.resolutionMode === 'iterative';
    return iterative && checksActiveTab === 'crafting' ? checksCraftingCopy(text, system) : null;
  }
  if (Object.hasOwn(SYSTEM_ROUTE_COPY, currentView)) {
    return selectedSystem?.resolutionMode === 'iterative'
      ? SYSTEM_ROUTE_COPY[currentView](text, system)
      : null;
  }
  const actionsLabel = () =>
    text('FABRICATE.Admin.Manager.Iterative.HeaderActions', 'Counter and action actions');
  if (currentView === 'iterative-counters') {
    return {
      title: text('FABRICATE.Admin.Manager.Iterative.CountersTitle', 'Counters'),
      subtitle: interpolate(
        text(
          'FABRICATE.Admin.Manager.Iterative.CountersSubtitle',
          'The numbers every {system} workpiece can track. Recipes choose which ones they use.'
        ),
        { system }
      ),
      actionsLabel: actionsLabel(),
    };
  }
  if (currentView === 'iterative-actions') {
    return {
      title: text('FABRICATE.Admin.Manager.Iterative.ActionsTitle', 'Actions'),
      subtitle: interpolate(
        text(
          'FABRICATE.Admin.Manager.Iterative.ActionsSubtitle',
          'The choices players make at the workbench. Every action is offered in every {system} session, subject to its prerequisites.'
        ),
        { system }
      ),
      actionsLabel: actionsLabel(),
    };
  }
  if (currentView === 'iterative-sessions') {
    return {
      title: text('FABRICATE.Admin.Manager.Iterative.Sessions.Title', 'Sessions'),
      subtitle: interpolate(
        text(
          'FABRICATE.Admin.Manager.Iterative.Sessions.Subtitle',
          'What changes between sessions in {system}: {supply}, {circumstances}, {everySession}, and {statuses}.'
        ),
        { system, ...sessionsClauses(text) }
      ),
    };
  }
  if (currentView === 'iterative-validation')
    return { title: text('FABRICATE.Admin.Manager.Nav.Validation', 'Validation'), subtitle: '' };
  if (currentView !== 'iterative-action-edit') return null;
  return {
    title: text('FABRICATE.Admin.Manager.Iterative.ActionEditTitle', 'Edit action'),
    subtitle: editorLede(text, system, iterativeRoute?.actionHeading),
    actionsLabel: actionsLabel(),
  };
}

/** The identity heading the page header draws on the Crafting Action editor once it holds an action, else `null`. */
export function iterativeHeadingVariant({ currentView, iterativeRoute }) {
  return currentView === 'iterative-action-edit' && iterativeRoute?.actionHeading
    ? 'iterative-action-edit'
    : null;
}
