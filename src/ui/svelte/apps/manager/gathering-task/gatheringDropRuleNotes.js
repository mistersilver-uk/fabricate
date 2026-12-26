/**
 * What a d100 task's Drops tab says above its rules: the intro for the system's Rewards rule, the
 * three rules that decide what a hit gives (Rewards, Modifier mode, Biome modifiers) as each reads
 * now, and the rarity bands `util/dropRateTier.js` paints the chance sliders with. `text(key,
 * fallback)` is the editor's localizer.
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
    'Every rule is read against the attempt’s one d100, and every rule that hits is granted, so their order changes nothing.',
  ],
  ranked: [
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.IntroRanked',
    'Every rule is read against the attempt’s one d100. Hits are kept from the top, so put rarer rules first, or a commoner rule above them takes their place.',
  ],
  rarest: [
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.IntroRarest',
    'Every rule is read against the attempt’s one d100. The rarest hits are kept, and order breaks ties between equal chances.',
  ],
});

/** Highest band first, as `dropRateTierClass` bands a chance: its ramp key, range, key and name. */
const BANDS = Object.freeze([
  [
    'guaranteed',
    '100%',
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.Band.Guaranteed',
    'Guaranteed',
  ],
  [
    'common',
    '70–99%',
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.Band.Common',
    'Common',
  ],
  [
    'uncommon',
    '35–69%',
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.Band.Uncommon',
    'Uncommon',
  ],
  ['rare', '15–34%', 'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.Band.Rare', 'Rare'],
  [
    'very-rare',
    '5–14%',
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.Band.VeryRare',
    'Very rare',
  ],
  [
    'legendary',
    '1–4%',
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.Band.Legendary',
    'Legendary',
  ],
  ['none', '0%', 'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.Band.None', 'None'],
]);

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

/** The intro, the notes and the bands for `rules`, the system's gathering rules. */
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
      noteOf(ruleOf('dropModifierMode'), normalized.dropModifierMode, text),
      noteOf(ruleOf('biomeModifierAggregation'), normalized.biomeModifierAggregation, text),
    ],
    bands: BANDS.map(([id, range, key, name]) => ({
      id,
      label: `${range} · ${text(key, name)}`,
    })),
  };
}
