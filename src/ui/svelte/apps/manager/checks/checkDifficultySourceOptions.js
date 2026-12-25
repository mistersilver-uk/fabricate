/**
 * The difficulty card's target-source options. With a tier table, the fixed number is set here and
 * per tier that each record picks; without one, the fixed number is the system's and a record
 * overrides it.
 */
export const SOURCE_OPTIONS = [
  {
    value: 'fixed',
    icon: 'fas fa-hashtag',
    labelKey: 'FABRICATE.Admin.Manager.Checks.Evaluation.SourceFixed',
    fallback: 'Fixed difficulty',
    descKey: 'FABRICATE.Admin.Manager.Checks.Evaluation.SourceFixedDesc',
    descFallback:
      'The same number for every character, set here and per tier; each {owner} picks a tier.',
  },
  {
    value: 'attribute',
    icon: 'fas fa-user',
    labelKey: 'FABRICATE.Admin.Manager.Checks.Evaluation.SourceAttribute',
    fallback: 'Character value',
    descKey: 'FABRICATE.Admin.Manager.Checks.Evaluation.SourceAttributeDesc',
    descFallback:
      'Read from the crafting character. Difficulty adjusts it rather than replacing it.',
  },
];
// Without a tier table the fixed number is the system's, and a record overrides it.
export const UNTIERED_SOURCE_OPTIONS = SOURCE_OPTIONS.map((option) =>
  option.value === 'fixed'
    ? {
        ...option,
        descKey: 'FABRICATE.Admin.Manager.Checks.Evaluation.SourceFixedDescOverride',
        descFallback: 'The same number for every character, set here and overridable per {record}.',
      }
    : option
);
// Under one DC for every attempt no record overrides the number.
export const SYSTEM_SOURCE_OPTIONS = SOURCE_OPTIONS.map((option) =>
  option.value === 'fixed'
    ? {
        ...option,
        descKey: 'FABRICATE.Admin.Manager.Checks.Evaluation.SourceFixedDescSystem',
        descFallback: 'The same number for every character and every {record}, set here.',
      }
    : option
);
