/**
 * The Checks studio's modifier-selection copy: each sentence's lang key beside the English
 * fallback `CraftingModifierCatalogueCard.svelte` renders when the key is missing.
 * `tests/crafting-modifier-config.test.js` holds every pair here to `lang/en.json`.
 */

/** The `bySubject` rule's label, description, cap hint and card lead, per activity. */
export const SUBJECT_COPY = Object.freeze({
  crafting: {
    labelKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyBySubjectCrafting',
    label: 'By recipe',
    descKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyBySubjectCraftingDesc',
    desc: 'Each recipe takes up to a number you set from the modifiers you mark selectable.',
    capKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierMaxPicksBySubjectCrafting',
    cap: 'The most modifiers a recipe author may pick for one recipe. Leave it empty for no limit. Lowering it below what a recipe already picked keeps the recipe intact but rolls only the first modifiers it picked, up to this many.',
    leadKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityIntroBySubjectCrafting',
    lead: 'Mark which of the system’s modifiers the recipe may choose from.',
  },
  salvage: {
    labelKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyBySubjectSalvage',
    label: 'By component',
    descKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyBySubjectSalvageDesc',
    desc: 'Each component takes up to a number you set from the modifiers you mark selectable.',
    capKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierMaxPicksBySubjectSalvage',
    cap: 'The most modifiers a component may pick for one salvage. Leave it empty for no limit. Lowering it below what a component already picked keeps the component intact but rolls only the first modifiers it picked, up to this many.',
    leadKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityIntroBySubjectSalvage',
    lead: 'Mark which of the system’s modifiers the component may choose from.',
  },
  gathering: {
    labelKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyBySubjectGathering',
    label: 'By gathering task',
    descKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyBySubjectGatheringDesc',
    desc: 'Each gathering task takes up to a number you set from the modifiers you mark selectable.',
    capKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierMaxPicksBySubjectGathering',
    cap: 'The most modifiers a gathering task may pick. Leave it empty for no limit. Lowering it below what a task already picked keeps the task intact but rolls only the first modifiers it picked, up to this many.',
    leadKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityIntroBySubjectGathering',
    lead: 'Mark which of the system’s modifiers the gathering task may choose from.',
  },
});

/**
 * The four rules in `MODIFIER_POLICIES` order. Each glyph is one Foundry renders without a premium
 * icon font; `bySubject` takes its label and description from `SUBJECT_COPY`.
 */
export const POLICY_OPTIONS = Object.freeze([
  {
    value: 'addAll',
    icon: 'fas fa-layer-group',
    labelKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyAddAll',
    fallback: 'Apply all',
    descKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyAddAllDesc',
    descFallback: 'Every modifier marked applied reaches the check.',
  },
  {
    value: 'highest',
    icon: 'fas fa-arrow-up-wide-short',
    labelKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyHighest',
    fallback: 'Highest',
    descKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyHighestDesc',
    descFallback: 'Only the largest considered modifier applies.',
  },
  { value: 'bySubject', icon: 'fas fa-scroll' },
  {
    value: 'playerPicks',
    icon: 'fas fa-hand-pointer',
    labelKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyPlayerPicks',
    fallback: 'Player picks',
    descKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyPlayerPicksDesc',
    descFallback:
      'The player takes up to a number you set from the modifiers you mark selectable, at roll time.',
  },
]);

/** Player picks on gathering, where a blind roll's prompt offers no choice and takes the best picks. */
export const PLAYER_PICKS_GATHERING_COPY = Object.freeze({
  descKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyPlayerPicksDescGathering',
  descFallback:
    'The player takes up to a number you set from the modifiers you mark selectable, at roll time. A blind roll takes the best picks.',
});

/** `POLICY_OPTIONS` with the wording that depends on the activity filled in. */
export function policyOptionsFor(activity) {
  const { labelKey, label, descKey, desc } = SUBJECT_COPY[activity] || SUBJECT_COPY.crafting;
  return POLICY_OPTIONS.map((option) => {
    if (option.value === 'bySubject') {
      return { ...option, labelKey, fallback: label, descKey, descFallback: desc };
    }
    return option.value === 'playerPicks' && activity === 'gathering'
      ? { ...option, ...PLAYER_PICKS_GATHERING_COPY }
      : option;
  });
}

/** `highest`'s rule description and card lead once its count is 2 or more, filled with `{n}`. */
export const HIGHEST_MANY_COPY = Object.freeze({
  descKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierPolicyHighestDescMany',
  desc: 'Only up to {n} of the largest considered modifiers apply.',
  leadKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityIntroHighestMany',
  lead: 'Mark which of the system’s modifiers are compared — only up to {n} of the largest apply.',
});

/** The "How many apply" row shown under `highest`. */
export const HIGHEST_COUNT_COPY = Object.freeze({
  labelKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierHighestCount',
  label: 'How many apply',
  hintKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierHighestCountHint',
  hint: 'Only up to this many of the largest considered modifiers apply; the rest are ignored.',
});

/** The eligibility words, one per kind of rule: `bySubject` shares `playerPicks`'s. */
export const ELIGIBILITY_COPY = Object.freeze({
  addAll: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityApplied',
    label: 'Applied',
    leadKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityIntroAddAll',
    lead: 'Mark which of the system’s modifiers this check applies.',
  },
  highest: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityConsidered',
    label: 'Considered',
    leadKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityIntroHighest',
    lead: 'Mark which of the system’s modifiers are compared — only the largest of them applies.',
  },
  playerPicks: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilitySelectable',
    label: 'Selectable',
    leadKey: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityIntroPlayerPicks',
    lead: 'Mark which of the system’s modifiers the player may choose from.',
  },
  bySubject: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilitySelectable',
    label: 'Selectable',
    leadKey: '',
    lead: '',
  },
});

/** The not-selected word per rule: each negates one on word and no other. */
export const NOT_ELIGIBLE_COPY = Object.freeze({
  addAll: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityOff',
    label: 'Not applied',
  },
  highest: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityOffHighest',
    label: 'Not considered',
  },
  playerPicks: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityOffPlayerPicks',
    label: 'Not selectable',
  },
  bySubject: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierEligibilityOffPlayerPicks',
    label: 'Not selectable',
  },
});

/** Why the catalogue reaches no roll: each cause has its own remedy. */
export const INERT_COPY = Object.freeze({
  noCheck: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierInertNoCheck',
    fallback:
      'This resolution mode rolls no check, so nothing here is applied. Change the resolution mode to one that rolls a check.',
  },
  noFormula: {
    key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierInertNoFormula',
    fallback:
      'The check for this resolution mode has no roll formula yet, so nothing here is rolled. Author one on The roll section and these modifiers apply to it automatically.',
  },
});

/** The pick cap's hint under `playerPicks`; `bySubject` reads `SUBJECT_COPY.cap`. */
export const PLAYER_PICKS_CAP_COPY = Object.freeze({
  key: 'FABRICATE.Admin.Manager.Checks.Crafting.ModifierMaxPicksPlayerPicks',
  fallback:
    'The most modifiers a player may pick at roll time. Leave it empty for no limit. A limit of 1 is the single-pick behaviour: the player chooses one modifier from the default set.',
});
