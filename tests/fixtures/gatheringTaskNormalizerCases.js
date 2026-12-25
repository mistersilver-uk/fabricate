/** Raw gathering-task inputs the three task whitelist rebuilds are pinned against. */

const DROP_ROW = {
  id: 'row-1',
  name: 'Iron ore',
  componentId: 'comp-1',
  itemUuid: 'Item.abc',
  quantity: 3,
  dropRate: 42,
  conditionModifiers: {
    timeOfDay: [{ id: 'm1', conditionId: 'night', operator: '-', value: 5 }],
    weather: [{ conditionId: 'rain', value: -3 }],
    biome: [],
  },
  characterModifiers: [
    { id: 'cm-1', modifierId: 'str', operator: '-', min: 1, max: 9, expressionOverride: '@str' },
  ],
  enabled: false,
};

export const FULL_TASK = {
  id: 'task-full',
  name: 'Mine',
  description: 'Dig for ore',
  img: 'icons/pick.svg',
  enabled: false,
  biomes: ['Forest', 'hills'],
  weather: ['Rain', 'clear'],
  timeOfDay: ['Night'],
  itemSelectionMode: 'allDrops',
  resolutionMode: 'd100',
  resultGroups: [],
  dropRows: [DROP_ROW],
  staminaCost: 2.5,
  staminaCostModifiers: [{ id: 'sc-1', modifierId: 'con', operator: '+', min: null, max: 4 }],
  gatheringModifier: { provider: 'formula', value: 2, formula: '1d4', macroUuid: 'Macro.x' },
  timeRequirement: { value: 2, unit: 'hours' },
  toolIds: [' pick ', '', null, 'axe'],
  defaultEnvironmentId: '  env-1 ',
  nodes: {
    enabled: true,
    max: 4,
    current: 2,
    depletionTiming: 'onSuccess',
    showCountsToPlayers: true,
  },
  checkModifierIds: ['med'],
  failureOutcome: { mode: 'text', text: 'Nothing', macroUuid: 'Macro.y' },
  dcOverride: '15.7',
  adjustmentOverride: 0.5,
  successesOverride: 3,
  checkTierId: 'tier-hard',
};

/** The full fixture re-aimed at each of the four task modes. */
export const MODE_CASES = ['straight', 'd100', 'routed', 'progressive'].map((resolutionMode) => ({
  label: `full task, ${resolutionMode}`,
  task: { ...FULL_TASK, id: `task-${resolutionMode}`, resolutionMode },
}));

export const SPARSE_CASES = [
  { label: 'bare id and name', task: { id: 't', name: 'T' } },
  {
    label: 'itemDrops legacy alias',
    task: { id: 't', itemDrops: [{ id: 'r', name: 'X', systemItemId: 'sys-9' }] },
  },
  {
    label: 'dropRows wins over itemDrops',
    task: { id: 't', dropRows: [{ id: 'a' }], itemDrops: [{ id: 'b' }] },
  },
  { label: 'legacy modifier alias', task: { id: 't', modifier: { provider: 'flat', value: '4' } } },
  {
    label: 'gatheringModifier beats modifier',
    task: { id: 't', gatheringModifier: { provider: 'a' }, modifier: { provider: 'b' } },
  },
  {
    label: 'modifier with extra keys',
    task: { id: 't', gatheringModifier: { provider: 'a', value: 'x', extra: 1 } },
  },
  { label: 'unknown resolution mode', task: { id: 't', resolutionMode: 'bogus' } },
  { label: 'null dcOverride', task: { id: 't', dcOverride: null } },
  { label: 'empty-string dcOverride', task: { id: 't', dcOverride: '' } },
  { label: 'zero dcOverride', task: { id: 't', dcOverride: 0 } },
  { label: 'NaN dcOverride', task: { id: 't', dcOverride: 'abc' } },
  { label: 'padded checkTierId', task: { id: 't', checkTierId: ' tier-easy ' } },
  { label: 'blank checkTierId', task: { id: 't', checkTierId: '  ' } },
  { label: 'non-string checkTierId', task: { id: 't', checkTierId: 7 } },
  { label: 'missing nodes', task: { id: 't', nodes: undefined } },
  { label: 'disabled nodes', task: { id: 't', nodes: { enabled: false } } },
  { label: 'empty checkModifierIds', task: { id: 't', checkModifierIds: [] } },
  { label: 'junk checkModifierIds', task: { id: 't', checkModifierIds: [1, '', null] } },
  { label: 'malformed checkModifierIds', task: { id: 't', checkModifierIds: 'nope' } },
  { label: 'legacy selection mode', task: { id: 't', itemSelectionMode: 'randomDrop' } },
  { label: 'malformed failureOutcome', task: { id: 't', failureOutcome: 'x' } },
  { label: 'negative stamina cost', task: { id: 't', staminaCost: -3 } },
  {
    label: 'non-array toolIds and tags',
    task: { id: 't', toolIds: 'a', biomes: 'Forest', weather: 'Rain' },
  },
  { label: 'non-object timeRequirement', task: { id: 't', timeRequirement: [1] } },
  { label: 'blank defaultEnvironmentId', task: { id: 't', defaultEnvironmentId: ' '.repeat(3) } },
  { label: 'blank name and img', task: { id: 't', name: '  ', img: '' } },
  { label: 'enabled only false disables', task: { id: 't', enabled: 0 } },
  { label: 'dropRows with sparse row', task: { id: 't', dropRows: [{}] } },
  { label: 'no id (name derives library id)', task: { name: 'Fish Pond' }, fallbackId: true },
  {
    label: 'switched-off marker forces the task off',
    task: { id: 't', enabled: true, modeSwitchOff: { mode: 'straight', reason: 'otherMode' } },
  },
  { label: 'empty switched-off marker', task: { id: 't', modeSwitchOff: {} } },
  {
    label: 'switched-off marker missing its reason',
    task: { id: 't', modeSwitchOff: { mode: 'straight', reason: ' ' } },
  },
  {
    label: 'switched-off marker with a non-string mode',
    task: { id: 't', modeSwitchOff: { mode: 7, reason: 'otherMode' } },
  },
  { label: 'malformed switched-off marker', task: { id: 't', modeSwitchOff: 'off' } },
];

export const ALL_CASES = [...MODE_CASES, ...SPARSE_CASES];
