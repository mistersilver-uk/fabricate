/**
 * What a d100 task's Drops tab says above its rules: the intro for the system's Rewards rule, the
 * three rules that decide what a hit gives (Rewards, Modifier mode, Biome modifiers) as each reads
 * now, the Modifier line also saying where modifiers come from. `text(key, fallback)` is the
 * editor's localizer. The banner above already says one d100 is rolled, so the intros do not.
 */
import {
  isRankedSelection,
  keepsEveryHit,
  normalizeGatheringRules,
} from '../../../../../systems/gatheringRules.js';
import { REWARDS_RULE, SHARED_RULES } from '../gathering-settings/gatheringRuleDefs.js';

const INTROS = Object.freeze({
  all: [
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.IntroAll',
    'Every rule that hits is granted, so order changes nothing.',
  ],
  ranked: [
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.IntroRanked',
    'Put rarer rules first: a commoner rule above them takes their place.',
  ],
  rarest: [
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.IntroRarest',
    'Order breaks ties between equal chances.',
  ],
});

const MODIFIER_SOURCES = [
  'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.ModifierSources',
  'Modifiers come from the biome, weather and time of day, and from the character.',
];

const ruleOf = (field) => SHARED_RULES.find((rule) => rule.field === field);

/** One rule's note: its icon, the chosen option's words and what that option does. */
function noteOf(rule, value, text) {
  const option = rule.options.find(([id]) => id === value) ?? rule.options[0];
  return {
    id: rule.field,
    icon: rule.icon,
    label: text(option[1], option[2]),
    effective: text(...(rule.effective[option[0]] ?? [])),
  };
}

/** The Modifier note, followed by where its modifiers come from. */
const withSources = (note, text) => ({
  ...note,
  effective: `${note.effective} ${text(...MODIFIER_SOURCES)}`,
});

/** The intro and the notes for `rules`, the system's gathering rules. */
export function dropRuleNotes(rules, text) {
  const normalized = normalizeGatheringRules(rules);
  const mode = normalized.rewardSelectionMode;
  const intro = keepsEveryHit(mode)
    ? INTROS.all
    : isRankedSelection(mode)
      ? INTROS.ranked
      : INTROS.rarest;
  return {
    intro: text(...intro),
    notes: [
      noteOf(REWARDS_RULE, mode, text),
      withSources(noteOf(ruleOf('dropModifierMode'), normalized.dropModifierMode, text), text),
      noteOf(ruleOf('biomeModifierAggregation'), normalized.biomeModifierAggregation, text),
    ],
  };
}
