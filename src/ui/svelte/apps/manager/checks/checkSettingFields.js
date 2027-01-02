/**
 * Every setting a Checks Studio slot can save, by the GM's name for it, the section it is set on
 * and how its value reads (#3847). A setting held back because it was changed elsewhere is named
 * by these, never by its stored key; `tests/check-setting-fields.test.js` fails for any key a slot
 * can save that has no entry here.
 *
 * `format` says how a value is shown beside the other side's: `formula` and `text` as written,
 * `dc` as a difficulty, `number` plainly, `toggle` as on or off, `count` as how many entries a
 * list holds, with `noun` naming them. A setting with no format is named without its values.
 */
import { WHOLE_VALUE } from '../../../../../utils/stagedChanges.js';

/** The sections a setting is set on, by the section ids the editor's tab strip uses. */
export const CHECK_SETTING_TABS = Object.freeze({
  roll: ['FABRICATE.Admin.Manager.Checks.Sections.Roll', 'The roll'],
  outcomes: ['FABRICATE.Admin.Manager.Checks.Sections.Outcomes', 'Outcomes'],
  triggers: ['FABRICATE.Admin.Manager.Checks.Sections.Triggers', 'Triggers'],
  modifiers: ['FABRICATE.Admin.Manager.Checks.Sections.Modifiers', 'Modifiers'],
  'on-failure': ['FABRICATE.Admin.Manager.Checks.Sections.OnFailure', 'On failure'],
  // The rail's Active card, beside every section.
  active: ['FABRICATE.Admin.Manager.Checks.Clash.Tabs.Active', 'Active card'],
});

const NOUNS = Object.freeze({
  triggers: [
    'FABRICATE.Admin.Manager.Checks.Clash.Count.TriggersOne',
    '1 trigger',
    'FABRICATE.Admin.Manager.Checks.Clash.Count.Triggers',
    '{count} triggers',
  ],
  outcomes: [
    'FABRICATE.Admin.Manager.Checks.Clash.Count.OutcomesOne',
    '1 outcome',
    'FABRICATE.Admin.Manager.Checks.Clash.Count.Outcomes',
    '{count} outcomes',
  ],
  tiers: [
    'FABRICATE.Admin.Manager.Checks.Clash.Count.TiersOne',
    '1 tier',
    'FABRICATE.Admin.Manager.Checks.Clash.Count.Tiers',
    '{count} tiers',
  ],
});

const field = (labelKey, fallback, tab, format = null, noun = null) =>
  Object.freeze({ labelKey, fallback, tab, format, ...(noun && { noun: NOUNS[noun] }) });

/** The settings of a check slot, by stored key; the same key means the same setting in each. */
const CHECK_KEYS = Object.freeze({
  name: field('FABRICATE.Admin.Manager.Checks.Clash.Fields.Name', 'Check name', 'roll', 'text'),
  rollFormula: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.RollFormula',
    'Formula',
    'roll',
    'formula'
  ),
  dc: field('FABRICATE.Admin.Manager.Checks.Clash.Fields.Dc', 'Difficulty', 'roll', 'dc'),
  dcMode: field('FABRICATE.Admin.Manager.Checks.Clash.Fields.DcMode', 'Difficulty source', 'roll'),
  dcScope: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.DcScope',
    'One difficulty for every task',
    'roll'
  ),
  macroUuid: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.MacroUuid',
    'Difficulty macro',
    'roll'
  ),
  thresholdMode: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.ThresholdMode',
    'Meet or beat',
    'roll'
  ),
  evaluation: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.Evaluation',
    'What the roll produces',
    'roll'
  ),
  advantage: field('FABRICATE.Admin.Manager.Checks.Clash.Fields.Advantage', 'Advantage', 'roll'),
  offerSituationalBonus: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.SituationalBonus',
    'Situational bonus',
    'roll',
    'toggle'
  ),
  tiers: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.Tiers',
    'Difficulty tiers',
    'roll',
    'count',
    'tiers'
  ),
  failureRule: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.FailureRule',
    'Failing faces',
    'roll'
  ),
  failureBelow: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.FailureBelow',
    'Fails below',
    'roll',
    'number'
  ),
  type: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.OutcomeType',
    'Outcome type',
    'outcomes'
  ),
  relativeOutcomes: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.Outcomes',
    'Outcomes',
    'outcomes',
    'count',
    'outcomes'
  ),
  fixedOutcomes: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.Outcomes',
    'Outcomes',
    'outcomes',
    'count',
    'outcomes'
  ),
  awardMode: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.AwardMode',
    'How results are awarded',
    'outcomes'
  ),
  awardStages: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.AwardStages',
    'Steps awarded',
    'outcomes'
  ),
  preview: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.Preview',
    'Preview difficulties',
    'outcomes'
  ),
  checkBreakage: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.Triggers',
    'Triggers',
    'triggers',
    'count',
    'triggers'
  ),
  failureStamina: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.FailureStamina',
    'Stamina on a failure',
    'on-failure'
  ),
  failureDepletesNode: field(
    'FABRICATE.Admin.Manager.Checks.Clash.Fields.FailureNode',
    'Node on a failure',
    'on-failure',
    'toggle'
  ),
});

/** The slots that hold one setting, not a record of them, and the iterative check's two. */
const SLOT_FIELDS = Object.freeze({
  iterativeCheck: {
    enabled: field(
      'FABRICATE.Admin.Manager.Checks.Clash.Fields.Active',
      'Check on',
      'active',
      'toggle'
    ),
    landingOutcomeId: field(
      'FABRICATE.Admin.Manager.Checks.Clash.Fields.LandingOutcome',
      'Landing outcome',
      'active'
    ),
  },
  alchemyCheckMode: {
    [WHOLE_VALUE]: field(
      'FABRICATE.Admin.Manager.Checks.Clash.Fields.AlchemyCheckMode',
      'Alchemy check',
      'active'
    ),
  },
  craftingCheckActive: {
    [WHOLE_VALUE]: field(
      'FABRICATE.Admin.Manager.Checks.Clash.Fields.Active',
      'Check on',
      'active',
      'toggle'
    ),
  },
  salvageCheckActive: {
    [WHOLE_VALUE]: field(
      'FABRICATE.Admin.Manager.Checks.Clash.Fields.Active',
      'Check on',
      'active',
      'toggle'
    ),
  },
  gatheringCheckActive: {
    [WHOLE_VALUE]: field(
      'FABRICATE.Admin.Manager.Checks.Clash.Fields.Active',
      'Check on',
      'active',
      'toggle'
    ),
  },
  gatheringDropModifierMode: {
    [WHOLE_VALUE]: field(
      'FABRICATE.Admin.Manager.Checks.Clash.Fields.ModifierMode',
      'Modifier mode',
      'modifiers'
    ),
  },
});

/** The setting `key` of slot `slot` names, or null when none is known. */
export function checkSettingField(slot, key) {
  const own = SLOT_FIELDS[slot];
  if (own) return own[key] ?? null;
  return CHECK_KEYS[key] ?? null;
}

/** How many entries a list setting holds: a trigger block counts its triggers. */
export function settingCount(value) {
  if (Array.isArray(value)) return value.length;
  return Array.isArray(value?.triggers) ? value.triggers.length : 0;
}
