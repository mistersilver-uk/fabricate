/**
 * The stored `rules` values the gathering rules normalizer golden is recorded over: every shape
 * the slot can hold, every value of every field against junk, each limit against each selection
 * mode, and each event key against its legacy `hazard*` key.
 */

const JUNK = ['x', '', 0, null, 7, { value: 1 }, 'ALLDROPS', ' allDrops ', true];
const LIMITS = ['3', 2.7, 0, -1, NaN, Infinity, null, undefined, 1, 4];
const SELECTION = ['highestRankedDrop', 'allDrops', 'limitedDrops', ...JUNK];

const FIELDS = {
  rewardSelectionMode: SELECTION,
  eventSelectionMode: SELECTION,
  eventPolicy: [
    'successWithEvent',
    'failureWithEvent',
    'successWithHazard',
    'failureWithHazard',
    ...JUNK,
  ],
  toolBreakagePolicy: ['failureOnBreak', 'successDespiteBreak', ...JUNK],
  biomeModifierAggregation: ['cumulative', 'strongestOfEach', 'dominant', ...JUNK],
  blindCandidateGate: ['attemptableOnly', 'allMatching', ...JUNK],
  revealPolicy: ['never', 'onSuccess', 'onAttempt', ...JUNK],
  revealScope: ['actor', 'user', 'party', 'global', ...JUNK],
  eventVisibility: ['dangerLevelOnly', 'encounterChance', 'full', ...JUNK],
  dropModifierMode: ['additive', 'multiplicative', ...JUNK],
  characterModifierMode: ['additive', 'multiplicative', ...JUNK],
  rewardLimit: LIMITS,
  eventLimit: LIMITS,
};

/** Each event key against its legacy key, both ways round. */
const LEGACY_PAIRS = [
  ['eventSelectionMode', 'hazardSelectionMode', SELECTION],
  ['eventPolicy', 'hazardPolicy', ['failureWithEvent', 'successWithHazard', 'failureWithHazard']],
  ['eventVisibility', 'hazardVisibility', ['full', 'dangerLevelOnly', 'junk']],
  ['eventLimit', 'hazardLimit', [2, '5', 0, null]],
];

const label = (value) => (typeof value === 'number' ? `n:${value}` : JSON.stringify(value));

function* inputs() {
  yield ['shape: missing', undefined];
  yield ['shape: null', null];
  yield ['shape: string', 'rules'];
  yield ['shape: array', ['allDrops']];
  yield ['shape: number', 3];
  yield ['shape: empty object', {}];
  for (const [field, values] of Object.entries(FIELDS)) {
    for (const value of values) yield [`${field}=${label(value)}`, { [field]: value }];
  }
  for (const [mode, limitField] of [
    ['rewardSelectionMode', 'rewardLimit'],
    ['eventSelectionMode', 'eventLimit'],
  ]) {
    for (const value of SELECTION.slice(0, 3)) {
      for (const limit of LIMITS) {
        yield [
          `${mode}=${value} ${limitField}=${label(limit)}`,
          { [mode]: value, [limitField]: limit },
        ];
      }
    }
  }
  for (const value of FIELDS.dropModifierMode) {
    for (const legacy of ['additive', 'multiplicative']) {
      yield [
        `dropModifierMode=${label(value)} characterModifierMode=${legacy}`,
        { dropModifierMode: value, characterModifierMode: legacy },
      ];
    }
  }
  for (const [current, legacy, values] of LEGACY_PAIRS) {
    for (const value of values) {
      yield [`${legacy}=${label(value)} alone`, { [legacy]: value }];
      yield [`${current}=junk ${legacy}=${label(value)}`, { [current]: 'junk', [legacy]: value }];
      yield [`${current}=null ${legacy}=${label(value)}`, { [current]: null, [legacy]: value }];
    }
  }
  yield [
    'every field, unknown keys and reversed key order',
    {
      unknownKey: 'dropped',
      dropModifierMode: 'multiplicative',
      eventVisibility: 'full',
      revealScope: 'global',
      revealPolicy: 'onAttempt',
      blindCandidateGate: 'allMatching',
      biomeModifierAggregation: 'dominant',
      toolBreakagePolicy: 'successDespiteBreak',
      eventPolicy: 'failureWithEvent',
      eventLimit: 3,
      eventSelectionMode: 'limitedDrops',
      rewardLimit: 2,
      rewardSelectionMode: 'limitedDrops',
      nested: { rewardSelectionMode: 'allDrops' },
    },
  ];
}

/** `[label, input]` pairs, each label unique. */
export const RULES_INPUTS = [...inputs()];
