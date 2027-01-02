/**
 * The system validation report as `EditorValidationSurface` groups. `evaluateSystemValidation`'s
 * issues fall under the `overviewIssueGroup` kinds in `KIND_ORDER`; a kind the system can raise
 * but has no issue under is a passing group, so a GM sees what was checked. Pure: every word comes
 * through the injected `text(key, fallback)`.
 */
import { plural } from '../../../presenters/iterative/iterativeRest.js';

import { labelled } from './iterative/counterRuleSources.js';
import { everySessionName } from './iterative/everySessionName.js';
import { iterativeIssueSentence } from './iterative/iterativeFaultCopy.js';
import { issueLinkKey, overviewIssueGroup } from './systemOverviewDeepLinks.js';

/** The Validation page's group order: system blockers, the library, then per-entity gaps. */
export const KIND_ORDER = Object.freeze([
  'system',
  'counter',
  'action',
  'sessions',
  'statusesAndAdjustments',
  'recipe',
  'environment',
  'task',
  'event',
  'salvage',
]);

// The kinds an iterative system answers for, drawn as passing groups when clean.
const ITERATIVE_KINDS = new Set([
  'system',
  'counter',
  'action',
  'sessions',
  'statusesAndAdjustments',
  'recipe',
]);

const KIND_ICONS = {
  system: 'fas fa-gear',
  counter: 'fas fa-gauge-simple-high',
  action: 'fas fa-hand-back-fist',
  sessions: 'fas fa-hourglass-half',
  statusesAndAdjustments: 'fas fa-sliders',
  recipe: 'fas fa-scroll',
  environment: 'fas fa-tree',
  task: 'fas fa-person-hiking',
  event: 'fas fa-bolt',
  salvage: 'fas fa-recycle',
  other: 'fas fa-circle-question',
};

const KIND_LABELS = {
  system: ['GroupSystem', 'System blockers'],
  counter: ['GroupCounter', 'Counters'],
  action: ['GroupAction', 'Actions'],
  sessions: ['GroupSessions', 'Sessions'],
  statusesAndAdjustments: ['GroupStatusesAndAdjustments', 'Statuses and adjustments'],
  recipe: ['GroupRecipe', 'Recipes'],
  environment: ['GroupEnvironment', 'Gathering environments'],
  task: ['GroupTask', 'Gathering tasks'],
  event: ['GroupEvent', 'Gathering events'],
  salvage: ['GroupSalvage', 'Component salvage'],
  other: ['GroupOther', 'Other'],
};

// Per-kind deep-link verbs, as full keys and their English. The `system` kind is the overview itself, so it has none.
const KIND_LINK_LABELS = {
  counter: ['FABRICATE.Admin.Manager.SystemOverview.LinkCounter', 'Open counter'],
  action: ['FABRICATE.Admin.Manager.SystemOverview.LinkAction', 'Open action'],
  sessions: ['FABRICATE.Admin.Manager.SystemOverview.LinkSessions', 'Open sessions'],
  statusesAndAdjustments: ['FABRICATE.Admin.Manager.SystemOverview.LinkSessions', 'Open sessions'],
  recipe: ['FABRICATE.Admin.Manager.SystemOverview.LinkRecipe', 'Open recipe'],
  environment: ['FABRICATE.Admin.Manager.SystemOverview.LinkEnvironment', 'Open environment'],
  task: ['FABRICATE.Admin.Manager.SystemOverview.LinkTask', 'Open gathering task'],
  event: ['FABRICATE.Admin.Manager.SystemOverview.LinkEvent', 'Open gathering event'],
  salvage: ['FABRICATE.Admin.Manager.SystemOverview.LinkSalvage', 'Open component'],
  gatheringTask: ['FABRICATE.Admin.Manager.SystemOverview.LinkTask', 'Open gathering task'],
  gatheringCheck: [
    'FABRICATE.Admin.Manager.SystemOverview.LinkGatheringCheck',
    'Open gathering check',
  ],
  gatheringLibrary: [
    'FABRICATE.Admin.Manager.SystemOverview.LinkGatheringTasks',
    'Open gathering tasks',
  ],
  gatheringRules: [
    'FABRICATE.Admin.Manager.SystemOverview.LinkGatheringRules',
    'Open gathering rules',
  ],
};

// Per-issue-code message. The aggregator carries a stable default string for
// headless callers; the UI layer maps the code to localized copy here. The
// `…Task` / `…Event` split is kept distinct (no combined "task or event" copy).
const ISSUE_LABELS = {
  noName: ['IssueNoName', 'The recipe needs a name.'],
  noIngredientSet: ['IssueNoIngredientSet', 'A step has no ingredient set.'],
  noResultGroup: ['IssueNoResultGroup', 'A step has no result set.'],
  duplicateAlternative: ['IssueDuplicateAlternative', 'An OR group repeats the same match.'],
  duplicateRequirement: [
    'IssueDuplicateRequirement',
    'A set repeats the same ingredient requirement.',
  ],
  requirementOverlap: [
    'IssueRequirementOverlap',
    'Two requirements in a set can be satisfied by the same component.',
  ],
  unroutedResultGroup: [
    'IssueUnroutedResultGroup',
    'A result set is not assigned to any check outcome.',
  ],
  unproducedOutcomeTier: ['IssueUnproducedOutcomeTier', 'A check outcome produces no result set.'],
  unreachableResultGroup: [
    'IssueUnreachableResultGroup',
    'A result set is not reached by any ingredient set.',
  ],
  missingTaughtRecipe: [
    'IssueMissingTaughtRecipe',
    'A result teaches a recipe that is no longer in this system.',
  ],
  RECIPE_ALL_OF_MODE: [
    'IssueAllOfMode',
    'An “Any one of” group offers an “All of” option, which this mode cannot use.',
  ],
  RECIPE_ALL_OF_ESSENCE_PART: [
    'IssueAllOfEssencePart',
    'An “All of” option holds an essence part.',
  ],
  RECIPE_ALL_OF_NESTED_PART: [
    'IssueAllOfNestedPart',
    'An “All of” option holds a part that nests other options.',
  ],
  allOfPartEmpty: [
    'IssueAllOfPartEmpty',
    'An “All of” option has a requirement with nothing chosen.',
  ],
  allOfPartRepeated: ['IssueAllOfPartRepeated', 'An “All of” option lists one requirement twice.'],
  resultAllOfPartEmpty: [
    'IssueResultAllOfPartEmpty',
    'A choice of rewards has an “All of” option with nothing chosen in a row.',
  ],
  resultAllOfTooFew: [
    'IssueResultAllOfTooFew',
    'A choice of rewards has an “All of” option of fewer than two results.',
  ],
  allOfTooLong: ['IssueAllOfTooLong', 'An “All of” option holds more than four requirements.'],
  allOfTooFew: ['IssueAllOfTooFew', 'An “All of” option holds fewer than two requirements.'],
  resultAllOfPartRepeated: [
    'IssueResultAllOfPartRepeated',
    'A choice of rewards has an “All of” option that lists one result twice.',
  ],
  resultAllOfTooLong: [
    'IssueResultAllOfTooLong',
    'A choice of rewards has an “All of” option of more than four results.',
  ],
  RECIPE_RESULT_ALL_OF_MODE: [
    'IssueResultAllOfMode',
    'A choice of rewards offers an “All of” option, which this mode cannot use.',
  ],
  choiceGroupInProgressive: [
    'IssueChoiceGroupInProgressive',
    'A result set holds a choice of rewards, which a progressive system cannot award.',
  ],
  choiceGroupTooFew: [
    'IssueChoiceGroupTooFew',
    'A choice of rewards holds fewer than two alternatives.',
  ],
  choiceGroupSettings: [
    'IssueChoiceGroupSettings',
    'A choice of rewards names a chooser or an award rule Fabricate does not recognise.',
  ],
  choiceGroupSelection: [
    'IssueChoiceGroupSelection',
    'A rolled choice of rewards has no selection roll that can be rolled.',
  ],
  choiceGroupRanges: [
    'IssueChoiceGroupRanges',
    'A rolled choice of rewards has a missing, backwards, fractional or overlapping range.',
  ],
  choiceGroupCount: [
    'IssueChoiceGroupCount',
    'An up-to choice of rewards does not say how many it awards.',
  ],
  resultDuplicate: [
    'IssueResultDuplicate',
    'A recipe or step lists the same result entry twice, so it cannot be saved.',
  ],
  alchemyResultSelection: [
    'IssueAlchemyResultSelection',
    'An alchemy recipe does not resolve to exactly one result set.',
  ],
  signatureCollision: [
    'IssueSignatureCollision',
    'The recipe shares its ingredient signature with another recipe.',
  ],
  disabledIncomplete: [
    'IssueDisabledIncomplete',
    'The recipe is disabled and cannot be enabled until its gaps are fixed.',
  ],
  noAvailableTasks: [
    'IssueNoAvailableTasks',
    'The environment composes no available gathering tasks.',
  ],
  activeNoComposition: [
    'IssueActiveNoComposition',
    'The environment is on but composes no available tasks.',
  ],
  staleIncluded: [
    'IssueStaleIncluded',
    'The environment includes a record that does not match it, and composes it anyway.',
  ],
  noScene: ['IssueNoScene', 'The environment has no linked scene.'],
  noEventsAtDanger: [
    'IssueNoEventsAtDanger',
    'The environment carries danger but composes no events.',
  ],
  taskNoDescription: ['IssueTaskNoDescription', 'A gathering task has no description.'],
  locallyExcluded: ['IssueLocallyExcluded', 'Some records are excluded for this environment.'],
  invalidSalvage: [
    'IssueInvalidSalvage',
    'The component salvage is invalid for the current salvage mode.',
  ],
  routedCheckNoFormula: [
    'IssueRoutedCheckNoFormula',
    'This routed system has no crafting check roll formula; recipes that route by the check provider will not resolve until one is configured.',
  ],
  salvageRoutedNoFormula: [
    'IssueSalvageRoutedNoFormula',
    'Routed salvage has no roll formula; salvage will not resolve until one is configured.',
  ],
  salvageRoutedNoTiers: [
    'IssueSalvageRoutedNoTiers',
    'Routed salvage has no outcome tiers; configure salvage outcome tiers so salvage can be routed.',
  ],
  progressiveNoCheck: [
    'IssueProgressiveNoCheck',
    'Progressive mode requires a configured progressive crafting check.',
  ],
  progressiveNoDifficulty: [
    'IssueProgressiveNoDifficulty',
    'Progressive mode requires at least one component with a difficulty of 1 or more.',
  ],
  alchemyCheckNoFormula: [
    'IssueAlchemyCheckNoFormula',
    'The alchemy check mode is Simple or Tiered but no crafting check roll formula is configured; no brew can resolve until one is set.',
  ],
  taskSwitchedOff: [
    'IssueTaskSwitchedOff',
    'Switched off when the system moved to one gathering mode. Open it to see why and switch it back on.',
  ],
  taskCurrencyUnpaid: [
    'IssueTaskCurrencyUnpaid',
    'It pays a currency that is off for this system or gone from this world, so no attempt can start. Open it to see which row.',
  ],
  noEnabledGatheringTask: [
    'IssueNoEnabledGatheringTask',
    'No gathering task is enabled, so players have nothing to attempt.',
  ],
  simpleCheckNoFormula: [
    'IssueSimpleCheckNoFormula',
    'The Simple check is on but has no formula, so attempts still award the Success set with no roll. Add a formula in Checks › Gathering, or turn the check off.',
  ],
  groupCheckIneligibleSubject: [
    'IssueGroupCheckIneligibleSubject',
    'Group crafting checks are required, but this recipe has more than one step, so one character makes it alone. Only a single-step recipe can be made as a group.',
  ],
  progressiveEventsOff: [
    'IssueProgressiveEventsOff',
    'Events are off for Progressive tasks: no attempt rolls one, but an event a check trigger forces still fires.',
  ],
  gatheringCheckOff: [
    'IssueGatheringCheckOff',
    'The gathering check is off, but this system’s gathering mode needs it, so no task can be attempted.',
  ],
  alchemySignatureCollision: [
    'IssueAlchemySignatureCollision',
    'Two recipes share an ingredient signature, so alchemy attempts are ambiguous.',
  ],
};

// Group check findings whose sentence names the check they are about, chosen by `activity`.
const ACTIVITY_ISSUE_LABELS = {
  groupCheckUnavailable: {
    crafting: [
      'IssueGroupCheckUnavailableCrafting',
      'Group crafting checks are required, but this system’s crafting check can’t be made as a group, so one character makes every recipe alone. Use the Simple, Routed by ingredients, Routed by check or Progressive mode with a roll formula or Count successes, and in Simple mode turn the crafting check on.',
    ],
    salvage: [
      'IssueGroupCheckUnavailableSalvage',
      'Group salvage checks are required, but this system’s salvage check can’t be made as a group, so one character salvages every component alone. Use the Simple, Routed or Progressive salvage mode with a roll formula or Count successes.',
    ],
  },
  groupDisadvantageUnavailable: {
    crafting: [
      'IssueGroupDisadvantageUnavailableCrafting',
      'Stages roll at disadvantage when one character rolls more than one stage or rolls them all alone, but the crafting check can’t roll at disadvantage, so those stages are rolled normally. Start its formula with a plain die, such as 1d20, with advantage Off or Roll extra, keep one, or choose Bonus die and enter a dice expression, such as 1d6.',
    ],
    salvage: [
      'IssueGroupDisadvantageUnavailableSalvage',
      'Stages roll at disadvantage when one character rolls more than one stage or rolls them all alone, but the salvage check can’t roll at disadvantage, so those stages are rolled normally. Start its formula with a plain die, such as 1d20, with advantage Off or Roll extra, keep one, or choose Bonus die and enter a dice expression, such as 1d6.',
    ],
  },
};

const STATUS_OF_SEVERITY = { critical: 'block', warning: 'warn' };
const SESSIONS_LINK_GROUPS = new Set(['sessions', 'statusesAndAdjustments']);
const SESSIONS_LINK_ENTITIES = new Set(['status', 'everySession', 'actionAdjustment']);
const ENVIRONMENT_KINDS = new Set(['environment', 'task', 'event']);

// An every-session effect has no name of its own, so its row reads its description or change.
function entityName(issue, system, text) {
  if (issue.entityKind !== 'everySession') return issue.entityName;
  const library = system?.iterative;
  const list = Array.isArray(library?.everySession) ? library.everySession : [];
  const entry = list.find((candidate) => candidate?.id === issue.entityId);
  if (!entry) return issue.entityName;
  return everySessionName(entry, labelled(library?.counters), text);
}

/** An issue's localized sentence, by its code and, for a group check, its activity; an iterative fault reads its own. */
export function issueMessage(issue, text) {
  const iterative = iterativeIssueSentence(issue, text);
  if (iterative) return iterative;
  const meta = ACTIVITY_ISSUE_LABELS[issue.code]?.[issue.activity] ||
    ISSUE_LABELS[issue.code] || [issue.code, issue.message || issue.code];
  return text(`FABRICATE.Admin.Manager.SystemOverview.${meta[0]}`, meta[1]);
}

// Environment-derived issues deep-link through the OWNING environment, the others through their
// own entity; Sessions-screen groups link only the entities that screen edits row by row.
function canDeepLink(issue) {
  const group = overviewIssueGroup(issue);
  if (issueLinkKey(issue) !== group) return true;
  if (!KIND_LINK_LABELS[group]) return false;
  if (ENVIRONMENT_KINDS.has(group)) return Boolean(issue.environmentId);
  if (SESSIONS_LINK_GROUPS.has(group) && !SESSIONS_LINK_ENTITIES.has(issue.entityKind)) {
    return false;
  }
  return Boolean(issue.entityId);
}

function issueRow(issue, id, system, text) {
  const group = overviewIssueGroup(issue);
  const name = entityName(issue, system, text);
  const message = issueMessage(issue, text);
  const row = {
    id,
    status: STATUS_OF_SEVERITY[issue.severity] ?? 'warn',
    title: name || message,
    dataAttrs: {
      'data-overview-issue': issue.code,
      'data-overview-kind': issue.kind,
      'data-overview-severity': issue.severity,
    },
  };
  if (name) row.detail = message;
  if (canDeepLink(issue)) {
    row.target = group;
    row.recordId = id;
    row.viewLabel = text(...KIND_LINK_LABELS[issueLinkKey(issue)]);
  }
  return row;
}

function passingRow(kind, text) {
  return {
    id: `${kind}-clear`,
    status: 'pass',
    title: text('FABRICATE.Admin.Manager.SystemOverview.GroupClear', 'No issues detected.'),
    dataAttrs: { 'data-overview-clear': kind },
  };
}

/** The kinds drawn even with no issue: those the system's mode and enabled features can raise. */
function checkedKinds(system) {
  const kinds = new Set(
    system?.resolutionMode === 'iterative' ? ITERATIVE_KINDS : ['system', 'recipe']
  );
  if (system?.features?.gathering === true) for (const kind of ENVIRONMENT_KINDS) kinds.add(kind);
  if (system?.features?.salvage === true) kinds.add('salvage');
  return kinds;
}

/**
 * @param {{ issues?: object[] } | null} report `evaluateSystemValidation`'s report.
 * @param {{ system?: object | null, text: (key: string, fallback: string) => string }} context
 * @returns {{ groups: object[], counts: { passing: number, warnings: number, blocking: number },
 *   issuesByRow: Map<string, object> }} `issuesByRow` answers a row's `recordId` with its issue.
 */
export function systemValidationGroups(report, { system = null, text }) {
  const issues = Array.isArray(report?.issues) ? report.issues : [];
  const checked = checkedKinds(system);
  const counts = { passing: 0, warnings: 0, blocking: 0 };
  const issuesByRow = new Map();
  const groups = [];
  const kindOf = (issue) => {
    const group = overviewIssueGroup(issue);
    return KIND_ORDER.includes(group) ? group : 'other';
  };
  for (const kind of [...KIND_ORDER, 'other']) {
    const own = issues.filter((issue) => kindOf(issue) === kind);
    if (own.length === 0 && !checked.has(kind)) continue;
    const rows = own.map((issue, index) => {
      const id = `${kind}:${issue.code}:${issue.entityId ?? ''}:${index}`;
      issuesByRow.set(id, issue);
      return issueRow(issue, id, system, text);
    });
    if (rows.length === 0) {
      rows.push(passingRow(kind, text));
      counts.passing += 1;
    }
    // A note (`info`) is drawn but never counted, so the tiles agree with the tab and nav badges.
    for (const issue of own) {
      if (issue.severity === 'critical') counts.blocking += 1;
      else if (issue.severity === 'warning') counts.warnings += 1;
    }
    const [key, fallback] = KIND_LABELS[kind];
    groups.push({
      id: kind,
      icon: KIND_ICONS[kind],
      label: text(`FABRICATE.Admin.Manager.SystemOverview.${key}`, fallback),
      dataAttrs: { 'data-system-overview-group': kind },
      rows,
    });
  }
  return { groups, counts, issuesByRow };
}

/** The verdict card: blocking, then warnings, then clear, in the system's own name. */
export function systemValidationSummary(counts, system, text, blocksSystem = false) {
  const name =
    system?.name || text('FABRICATE.Admin.Manager.SystemOverview.ThisSystem', 'This system');
  const fill = (template, count) => template.replace('{system}', name).replace('{count}', count);
  if (counts.blocking > 0) {
    return {
      status: 'block',
      title: fill(
        text(
          ...plural(
            counts.blocking,
            [
              'FABRICATE.Admin.Manager.SystemOverview.VerdictBlockedOne',
              '{system} isn’t ready: {count} blocking issue',
            ],
            [
              'FABRICATE.Admin.Manager.SystemOverview.VerdictBlocked',
              '{system} isn’t ready: {count} blocking issues',
            ]
          )
        ),
        counts.blocking
      ),
      sub: blocksSystem
        ? text(
            'FABRICATE.Admin.Manager.SystemOverview.VerdictBlockedSub',
            'A system with blocking issues still saves. Players can’t use it until every blocking issue is fixed.'
          )
        : text(
            'FABRICATE.Admin.Manager.SystemOverview.VerdictBlockedSoftSub',
            'Fix the blocking issues so players can use what they affect.'
          ),
    };
  }
  if (counts.warnings > 0) {
    return {
      status: 'warn',
      title: fill(
        text(
          ...plural(
            counts.warnings,
            [
              'FABRICATE.Admin.Manager.SystemOverview.VerdictWarningsOne',
              '{system} is ready, with {count} warning',
            ],
            [
              'FABRICATE.Admin.Manager.SystemOverview.VerdictWarnings',
              '{system} is ready, with {count} warnings',
            ]
          )
        ),
        counts.warnings
      ),
      sub: text(
        'FABRICATE.Admin.Manager.SystemOverview.VerdictWarningsSub',
        'Players can use it. Warnings point at authoring that probably isn’t intended.'
      ),
    };
  }
  return {
    status: 'pass',
    title: fill(
      text('FABRICATE.Admin.Manager.SystemOverview.VerdictReady', '{system} is ready to use'),
      0
    ),
    sub: text(
      'FABRICATE.Admin.Manager.SystemOverview.VerdictReadySub',
      'Nothing is blocking players from this system.'
    ),
  };
}
